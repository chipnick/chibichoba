import * as T from "three";
import { part, Part } from "../primitives/solids";
import { tube, lerp, smooth } from "../primitives/surface";
import { bodyFrame, BodyFrame, FRONT } from "../anatomy/body";
import { BodyParams } from "../body";
/**
 * Body accessories (engine 6): a second accessory slot, independent of the
 * headwear / glasses slot. Everything is laid on the actual garment surface
 * from the shared body frame, so straps and scarves follow every top.
 *  - Scarf: a knitted double wrap above the collar with two front tails.
 *    Over a hoodie the hood is folded away under it (fit rule).
 *  - Backpack: a rounded pack on the back, front pocket, straps over the
 *    shoulders running down the chest to the sides.
 *  - Crossbody bag: a strap from the left shoulder across the chest to a
 *    small flap bag at the right front hip.
 */
const LEATHER = "#7b5a43";
/**
 * Distance (mm) from the torso axis to the outside of the top, along a
 * horizontal direction `polar` (0 = +x, pi/2 = back) at height zr above the
 * waist. The kit export (scripts/export-accessories.ts) passes one that
 * ray-casts the shipped, sculpted top, so straps and tails lie on it.
 */
export type SurfaceProbe = (polar: number, zr: number) => number | undefined;
/** Height of the top's upper surface (shoulders, collar, hood roll) at (x, y), if any. */
export type DownProbe = (x: number, y: number) => number | undefined;
export type CarryParams = BodyParams & { probe?: SurfaceProbe; probeDown?: DownProbe };
/** The recipe's own top surface radius along a polar direction (sampled from topPoint). */
export function recipeRadius(f: BodyFrame, polar: number, zr: number) {
  const cyz = f.core(zr)[2],
    N = 120;
  let prev: { p: number; r: number } | undefined;
  for (let i = 0; i <= N; i++) {
    const q = f.topPoint(-Math.PI + (i / N) * Math.PI * 2, zr, 0);
    const cur = { p: Math.atan2(q.y - cyz, q.x), r: Math.hypot(q.x, q.y - cyz) };
    if (prev && cur.p >= prev.p && polar >= prev.p && polar <= cur.p)
      return lerp(prev.r, cur.r, (polar - prev.p) / Math.max(1e-9, cur.p - prev.p));
    prev = cur;
  }
  return prev!.r;
}
export function generateCarry(p: CarryParams) {
  const extra = p.config.accessories.extra;
  if (extra === "none") return [];
  const f = p.frame ?? bodyFrame(p.config, p.fit);
  const radius = (polar: number, zr: number) =>
    p.probe?.(polar, zr) ?? recipeRadius(f, polar, zr);
  /**
   * Engine 8 (kit phase 7): a strap path is densified and every sample on the
   * torso is set `o` mm outside the actual top surface. Sparse control points
   * on the recipe surface let the curve between them sink into sculpted
   * fronts (pocket-pose lobes, folds) or float over their valleys. Over the
   * shoulders and below the hem the authored path is kept.
   */
  const lie: Lie = (pts, o, closed = false, n = 96, liftOnly = false) => {
    const curve = new T.CatmullRomCurve3(pts, closed, "centripetal");
    const samples = curve.getSpacedPoints(n);
    if (closed) samples.pop();
    // Over the shoulders a strap drapes on what is actually there (shoulder
    // slope, collar, hood roll): samples above the torso's footprint are set
    // o mm over the top's upper surface (needs the kit's downward probe; the
    // authored path, which could float or curl there, is kept otherwise).
    const lift = samples.map((q) => {
      const zr = q.z - f.l.waist;
      if (!p.probeDown || liftOnly || zr < f.H - 5) return 0;
      const cyz = f.core(zr)[2],
        polar = Math.atan2(q.y - cyz, q.x),
        rp = Math.hypot(q.x, q.y - cyz);
      if (rp > radius(polar, f.H - 1.5) - 0.3) return 0;
      // Lift only: the authored path runs just inside the shoulder and is
      // raised onto whatever covers it.
      const hz = p.probeDown(q.x, q.y);
      return hz === undefined ? 0 : smooth(f.H - 5, f.H - 3, zr) * Math.max(0, hz + o - q.z);
    });
    // Radial change per sample: to o mm outside the surface (straps), or only
    // out of it (hanging tails). Kept off the shoulders (hood rolls, collars),
    // and off the hem.
    const delta = samples.map((q) => {
      const zr = q.z - f.l.waist;
      const w = smooth(f.H - 1.2, f.H - 3, zr) * smooth(f.hemZ - 0.2, f.hemZ + 1, zr);
      if (w <= 0) return 0;
      const cyz = f.core(zr)[2],
        rp = Math.hypot(q.x, q.y - cyz),
        target = radius(Math.atan2(q.y - cyz, q.x), zr) + o;
      return w * (liftOnly ? Math.max(0, target - rp) : target - rp);
    });
    // Smoothed along the path, so a strap drapes over zips, welts and pocket
    // edges instead of stepping with them.
    const k = 4,
      m = samples.length;
    const smoothOf = (v: number[]) =>
      v.map((_, i) => {
        let sum = 0,
          cnt = 0;
        for (let j = -k; j <= k; j++) {
          const t = closed ? (i + j + m) % m : i + j;
          if (t < 0 || t >= m) continue;
          sum += v[t];
          cnt++;
        }
        return sum / cnt;
      });
    const smoothed = smoothOf(delta),
      lifted = smoothOf(lift);
    return samples.map((q, i) => {
      if (!smoothed[i] && !lifted[i]) return q;
      const zr = q.z - f.l.waist,
        cyz = f.core(zr)[2],
        polar = Math.atan2(q.y - cyz, q.x),
        r = Math.hypot(q.x, q.y - cyz) + (liftOnly ? Math.max(delta[i], smoothed[i]) : smoothed[i]);
      return new T.Vector3(Math.cos(polar) * r, cyz + Math.sin(polar) * r, q.z + lifted[i]);
    });
  };
  /** A point `o` mm outside the actual top surface, along a polar direction. */
  const onSurface = (polar: number, zr: number, o: number) => {
    const cyz = f.core(zr)[2],
      r = radius(polar, zr) + o;
    return new T.Vector3(Math.cos(polar) * r, cyz + Math.sin(polar) * r, f.l.waist + zr);
  };
  const hi = p.q === "export";
  const knit = (name: string, g: T.BufferGeometry): Part => ({
    ...part(name, "Extras", g, f.c.clothing.secondaryColor),
    materialSlot: "trim",
  });
  const leather = (name: string, g: T.BufferGeometry) =>
    part(name, "Extras", g, LEATHER);
  const cy = (zr: number) => f.core(zr)[2];
  /** A point `o` mm outside the top's base surface. */
  const onTop = (a: number, zr: number, o: number) => f.topPoint(a, zr, o);
  if (extra === "scarf") return scarf(f, hi, knit, cy, onTop, lie);
  if (extra === "backpack") return backpack(f, hi, knit, leather, cy, onTop, lie, onSurface);
  return crossbody(f, hi, leather, onTop, lie, onSurface);
}
type Mat = (name: string, g: T.BufferGeometry) => Part;
type OnTop = (a: number, zr: number, o: number) => T.Vector3;
type Lie = (
  pts: T.Vector3[],
  o: number,
  closed?: boolean,
  n?: number,
  liftOnly?: boolean,
) => T.Vector3[];
function scarf(
  f: BodyFrame,
  hi: boolean,
  knit: Mat,
  cy: (zr: number) => number,
  onTop: OnTop,
  lie: Lie,
) {
  const { l, H } = f;
  const parts: Part[] = [];
  const thick = 1.8;
  // Ring radius clears stand collars and rib necks; lowered until the chin is clear.
  const rx = f.core(H)[0] + 3.4,
    ry = f.core(H)[1] + 3.2;
  let z = l.neck - 0.2;
  const ringAt = (zz: number) =>
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      // Front sags a little lower, like a loosely wound scarf.
      const sag = Math.sin(a) < 0 ? 1.1 * Math.sin(a) ** 2 : 0;
      return new T.Vector3(
        Math.cos(a) * rx,
        cy(H) + Math.sin(a) * ry,
        zz - sag,
      );
    });
  for (
    let k = 0;
    k < 40 &&
    ringAt(z).some(
      (q) => f.head.penetration(q.clone().add(new T.Vector3(0, 0, thick))) > -0.5,
    );
    k++
  )
    z -= 0.2;
  for (const [i, dz] of [
    [0, 0],
    [1, -2.6],
  ] as const) {
    const ring = ringAt(z + dz);
    parts.push(
      knit(
        "Scarf wrap " + i,
        tube(new T.CatmullRomCurve3(ring, true), {
          sides: hi ? 20 : 14,
          steps: hi ? 96 : 56,
          up: new T.Vector3(0, 0, 1),
          aspect: () => 0.85,
          // Knit ribs across the wrap.
          radius: (t) => thick * (1 + 0.06 * Math.cos(t * 140)),
        }),
      ),
    );
  }
  // Two tails hanging down the chest from the knot, the longer one in front.
  for (const [s, len, out] of [
    [-1, 10.5, 2.2],
    [1, 8.5, 3.0],
  ] as const) {
    const a0 = FRONT + s * 0.32;
    const pts = Array.from({ length: 6 }, (_, i) => {
      const zr = lerp(H - 2.2, H - 2.2 - len, i / 5);
      return onTop(a0 + s * 0.04 * i, zr, out);
    });
    // The tail starts inside the front of the wrap (the knot) so it can
    // never float free, whatever the shoulder width or chin clearance.
    pts[0].set(
      Math.cos(a0) * rx,
      cy(H) + Math.sin(a0) * ry,
      z - 1.1 * Math.sin(a0) ** 2 - 0.6,
    );
    parts.push(
      knit(
        "Scarf tail " + s,
        // The knot end stays inside the wrap; the rest hangs on the chest.
        tube([pts[0], ...lie(pts.slice(1), out - 0.9, false, 24, true)], {
          sides: hi ? 18 : 12,
          steps: hi ? 40 : 24,
          up: new T.Vector3(0, -1, 0),
          aspect: () => 0.38,
          // Fringed end: little ridges over the last few millimetres.
          radius: (t, a) =>
            lerp(2.1, 2.3, t) +
            0.25 * smooth(0.82, 0.9, t) * Math.max(0, Math.cos(a * 9)),
          roundStart: 0.1,
          roundEnd: 0.06,
        }),
      ),
    );
  }
  return parts;
}
function backpack(
  f: BodyFrame,
  hi: boolean,
  knit: Mat,
  leather: Mat,
  cy: (zr: number) => number,
  onTop: OnTop,
  lie: Lie,
  onSurface: (polar: number, zr: number, o: number) => T.Vector3,
) {
  const { l, H, sx } = f;
  const parts: Part[] = [];
  const BACK = Math.PI / 2;
  const z0 = l.waist + 1.2,
    z1 = l.waist + H - 3.2;
  const depth = 5.2,
    halfW = 6.4 * sx;
  // Pack sits 0.4 mm into the garment so it fuses with the figure.
  const backY = (zr: number) => onSurface(BACK, zr, -0.4).y;
  const y0 = Math.max(backY(1.2), backY(H * 0.5), backY(H - 3.2)) + depth / 2;
  const square = (a: number, n = 4) =>
    1 / (Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (1 / n);
  parts.push(
    knit(
      "Backpack body",
      tube(
        [new T.Vector3(0, y0, z0), new T.Vector3(0, y0, (z0 + z1) / 2), new T.Vector3(0, y0 - 0.3, z1)],
        {
          sides: hi ? 40 : 28,
          steps: hi ? 28 : 18,
          up: new T.Vector3(0, 1, 0),
          aspect: () => depth / 2 / halfW,
          radius: (t, a) => halfW * square(a) * (1 - 0.05 * smooth(0.6, 1, t)),
          roundStart: 0.16,
          roundEnd: 0.24,
        },
      ),
    ),
  );
  // Front pocket with a zip line, and a top grab handle.
  const pz0 = z0 + 1.2,
    pz1 = z0 + (z1 - z0) * 0.5;
  parts.push(
    knit(
      "Backpack pocket",
      tube([new T.Vector3(0, y0 + depth / 2 - 0.4, pz0), new T.Vector3(0, y0 + depth / 2 - 0.4, pz1)], {
        sides: hi ? 32 : 22,
        steps: 12,
        up: new T.Vector3(0, 1, 0),
        aspect: () => 0.32,
        radius: (t, a) => 4.4 * sx * square(a) * (1 - 0.06 * smooth(0.7, 1, t)),
        roundStart: 0.22,
        roundEnd: 0.3,
      }),
    ),
  );
  parts.push(
    leather(
      "Backpack zip",
      tube(
        [-1, -0.5, 0, 0.5, 1].map(
          (k) =>
            new T.Vector3(k * 3.6 * sx, y0 + depth / 2 + 0.95 - 0.5 * k * k, pz1 - 0.6 - 0.3 * k * k),
        ),
        { sides: 8, steps: 16, radius: () => 0.35, roundStart: 0.1, roundEnd: 0.1 },
      ),
    ),
  );
  parts.push(
    leather(
      "Backpack handle",
      tube(
        [
          new T.Vector3(-1.6, y0, z1 - 0.6),
          new T.Vector3(-1.2, y0, z1 + 1.1),
          new T.Vector3(1.2, y0, z1 + 1.1),
          new T.Vector3(1.6, y0, z1 - 0.6),
        ],
        { sides: 10, steps: 16, radius: () => 0.45 },
      ),
    ),
  );
  // Shoulder straps: up the back, over the shoulder, down the chest to the side.
  for (const s of [-1, 1]) {
    const pts = [
      // From under the pack's top, on the back itself (engine 8: the strap
      // started in the pack's middle, 3 mm off the back, and hooked up).
      new T.Vector3(s * 3.4 * sx, onSurface(BACK, H - 3.6, 0.55).y, z1 - 1),
      // Back and front points in line with the crossing, so the strap runs
      // straight over the shoulder instead of a sideways hairpin.
      onTop(BACK - s * 0.75, H - 2.0, 0.55),
      // Over the shoulder, just inside it: the kit export lifts the strap
      // onto the actual shoulder / collar (engine 8; was 0.9 mm above the
      // shoulder line, where the curve looped up in the air).
      new T.Vector3(s * 6.4 * sx, cy(H), l.waist + H - 1.5),
      onTop(FRONT + s * 0.85, H - 2.2, 0.55),
      onTop(FRONT + s * 0.62, H - 6, 0.55),
      onTop(FRONT + s * 0.95, H * 0.3, 0.55),
      onTop(s > 0 ? 0.15 : Math.PI - 0.15, 2.2, 0.3),
    ];
    parts.push(
      leather(
        "Backpack strap " + s,
        tube(lie(pts, 0.55), {
          sides: 12,
          steps: hi ? 64 : 40,
          up: new T.Vector3(0, 0, 1),
          aspect: () => 0.45,
          radius: () => 1.05,
          roundStart: 0.05,
          roundEnd: 0.05,
        }),
      ),
    );
  }
  return parts;
}
function crossbody(
  f: BodyFrame,
  hi: boolean,
  leather: Mat,
  onTop: OnTop,
  lie: Lie,
  onSurface: (polar: number, zr: number, o: number) => T.Vector3,
) {
  const { l, H, sx } = f;
  const parts: Part[] = [];
  const BACK = Math.PI / 2;
  const lowZr = Math.max(1.2, f.hemZ + 1.2);
  // Strap loop: left shoulder -> across the chest -> right hip -> up the back.
  const loop = [
    // Mid-shoulder, clear of collars and neck ribs.
    new T.Vector3(-6.4 * sx, f.core(H)[2], l.waist + H - 1.6),
    onTop(FRONT - 0.85, H - 2.2, 0.5),
    onTop(FRONT - 0.2, H * 0.68, 0.5),
    onTop(FRONT + 0.35, H * 0.38, 0.5),
    onTop(FRONT + 0.85, lowZr + 1.2, 0.5),
    onTop(0.1, lowZr, 0.5),
    onTop(BACK - 0.7, H * 0.38, 0.5),
    onTop(BACK - 0.1, H * 0.68, 0.5),
    onTop(BACK + 0.75, H - 2.0, 0.5),
  ];
  parts.push(
    leather(
      "Crossbody strap",
      tube(new T.CatmullRomCurve3(lie(loop, 0.5, true, 160), true, "centripetal"), {
        sides: 10,
        steps: hi ? 120 : 72,
        up: new T.Vector3(0, 0, 1),
        aspect: () => 0.5,
        radius: () => 0.75,
      }),
    ),
  );
  // Small flap bag hanging from the strap at the right front hip.
  const a = FRONT + 0.95;
  const anchor = onTop(a, lowZr + 0.6, 0.2);
  const polar = Math.atan2(anchor.y - f.core(lowZr + 0.6)[2], anchor.x);
  const top = onSurface(polar, lowZr + 0.6, 0.2);
  const n = new T.Vector3(Math.cos(a), Math.sin(a), 0);
  const c0 = top.clone().addScaledVector(n, 1.9);
  const bagH = 6.2,
    halfW = 3.6;
  const square = (ang: number) =>
    1 / (Math.abs(Math.cos(ang)) ** 4 + Math.abs(Math.sin(ang)) ** 4) ** 0.25;
  parts.push(
    leather(
      "Crossbody bag",
      tube([c0.clone().add(new T.Vector3(0, 0, 0.4)), c0.clone().add(new T.Vector3(0, 0, -bagH))], {
        sides: hi ? 36 : 24,
        steps: 16,
        up: n,
        aspect: () => 0.48,
        radius: (t, ang) => halfW * square(ang) * (1 - 0.06 * smooth(0.6, 1, t)),
        roundStart: 0.12,
        roundEnd: 0.18,
      }),
    ),
  );
  // Rounded front flap with a press stud.
  const flapC = c0.clone().addScaledVector(n, 0.95);
  parts.push(
    part(
      "Bag flap",
      "Extras",
      tube([flapC.clone().add(new T.Vector3(0, 0, 0.5)), flapC.clone().add(new T.Vector3(0, 0, -3.4))], {
        sides: hi ? 32 : 20,
        steps: 10,
        up: n,
        aspect: () => 0.16,
        radius: (t, ang) => (halfW + 0.15) * square(ang),
        roundEnd: 0.45,
      }),
      "#6a4b37",
    ),
  );
  const stud = flapC.clone().addScaledVector(n, 0.35).add(new T.Vector3(0, 0, -2.6));
  parts.push(
    part(
      "Bag stud",
      "Extras",
      tube([stud, stud.clone().addScaledVector(n, 0.6)], {
        sides: 12,
        steps: 3,
        radius: () => 0.55,
        roundEnd: 0.4,
      }),
      "#c8ad72",
    ),
  );
  return parts;
}
