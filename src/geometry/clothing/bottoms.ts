import * as T from "three";
import { Part, part, Quality } from "../primitives/solids";
import {
  loft,
  slab,
  tube,
  lerp,
  smooth,
  wrapAngle,
  SurfaceFn,
} from "../primitives/surface";
import { BodyFrame, FRONT, PELVIS_EASE } from "../anatomy/body";
/**
 * Trouser leg cut (engine 8, kit phase 6). Legs are elliptical sections, not
 * round tubes: `w` is the half-width (x), `d` the half-depth (y), both in mm
 * before torso-width scaling, and `back` moves the section centre behind the
 * leg axis (calves and hems hang back over the heel). Values are given at
 * five stations: top of the leg (inside the yoke), thigh, knee, calf (just
 * above the hem) and hem.
 *
 * Measured on the reference statuette (scripts/blender/sections.py): its
 * baggy cuffed jeans are ~1.4x deeper than wide-ish round tubes, press
 * together from the turn-up to the crotch and bulge over the cuff. Jeans
 * follow it; the other cuts keep their own silhouettes in the same soft,
 * roomy language. Every hem still covers the shoe collar and a hidden shaft.
 */
type Station = [top: number, thigh: number, knee: number, calf: number, hem: number];
/**
 * `out` is the half-width on the outer side of the leg. Under an untucked
 * top the hips stay inside its hem (the top's rib hugs at ~10.5 mm per side),
 * and the leg widens towards the knee, like the reference (its jeans are
 * 10.6 mm at the hip and 11.8 at the knee per side, scaled).
 */
type LegCut = { w: Station; out: Station; d: Station; back: Station };
export const LEG_CUT = {
  jeans: {
    w: [5.6, 5.85, 6.3, 7.0, 5.1],
    out: [4.7, 5.45, 6.3, 7.0, 5.1],
    d: [5.6, 6.7, 7.5, 7.7, 7.0],
    back: [0, 0, 0.7, 1.3, 0.6],
  },
  // Straight, pressed trousers with a slight break over the shoe (the hem
  // opens a little so a boot's upper stays under the sculpted outseam).
  pants: {
    w: [5.7, 5.7, 5.4, 5.45, 5.9],
    out: [4.7, 5.3, 5.4, 5.45, 5.9],
    d: [5.6, 6.3, 6.1, 6.0, 6.3],
    back: [0, 0, 0.2, 0.5, 0.6],
  },
  cargo: {
    w: [5.8, 5.95, 5.9, 5.9, 5.8],
    out: [4.7, 5.5, 5.9, 5.9, 5.8],
    d: [5.6, 6.9, 6.8, 6.8, 6.6],
    back: [0, 0, 0.4, 0.9, 0.7],
  },
  // Flares from the knee; the two hems just meet between the feet.
  "wide-leg": {
    w: [5.6, 5.4, 5.6, 6.4, 7.0],
    out: [4.7, 5.2, 5.6, 6.4, 7.0],
    d: [5.6, 6.2, 6.4, 6.9, 7.4],
    back: [0, 0, 0.3, 0.6, 0.6],
  },
  // Engine 8 catalog expansion: flowing palazzo trousers, very wide from just
  // under the top's hem down to the floor (the hems meet between the feet).
  palazzo: {
    w: [5.6, 6.0, 7.0, 7.8, 8.2],
    out: [4.7, 5.45, 6.8, 7.8, 8.2],
    d: [5.6, 6.6, 7.2, 7.8, 8.2],
    back: [0, 0, 0.3, 0.6, 0.6],
  },
  // Joggers taper into an elastic ankle cuff (the hem station is at the cuff).
  joggers: {
    w: [5.6, 5.5, 5.0, 4.6, 3.9],
    out: [4.7, 5.2, 5.0, 4.6, 3.9],
    d: [5.6, 6.4, 5.8, 5.2, 4.2],
    back: [0, 0, 0.3, 0.5, 0.3],
  },
} satisfies Record<string, LegCut>;
type LongStyle = keyof typeof LEG_CUT;
const LONG_STYLES = Object.keys(LEG_CUT) as LongStyle[];
/** Superellipse exponent of each cut's inner side (1 = round). */
const INNER_FLAT: Record<LongStyle, number> = {
  jeans: 0.45,
  pants: 0.8,
  cargo: 0.7,
  "wide-leg": 0.8,
  palazzo: 0.45,
  joggers: 0.75,
};
/** Where an untucked skirt starts to flare (mm above the waist). */
export const UNTUCKED_FLARE_START = -1.6;
/** Jeans turn-up: from below the ankle point to its rolled top edge (mm). */
export const JEANS_CUFF = { bottom: -1.1, top: 3.1, over: 0.6 } as const;
/** Smooth (Catmull-Rom) interpolation of station values over heights `zs` (descending). */
function stationValue(zs: number[], vs: readonly number[], z: number) {
  const n = zs.length;
  if (z >= zs[0]) return vs[0];
  if (z <= zs[n - 1]) return vs[n - 1];
  let i = 0;
  while (z < zs[i + 1]) i++;
  const t = (zs[i] - z) / (zs[i] - zs[i + 1]),
    h = zs[i] - zs[i + 1];
  const slope = (k: number) =>
    k <= 0 || k >= n - 1
      ? 0
      : ((vs[k + 1] - vs[k - 1]) / (zs[k - 1] - zs[k + 1])) * h;
  const m0 = slope(i),
    m1 = slope(i + 1);
  const t2 = t * t,
    t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * vs[i] +
    (t3 - 2 * t2 + t) * m0 +
    (-2 * t3 + 3 * t2) * vs[i + 1] +
    (t3 - t2) * m1
  );
}
/** Bottoms that leave the ankle and the whole shoe on show (socks, shoe collars, shafts). */
export const anklesShow = (bottom: string) =>
  ["shorts", "skirt", "denim shorts", "joggers", "leggings", "mini skirt", "bermuda"].includes(bottom);
type Leg = ReturnType<BodyFrame["leg"]>;
export type LegShape = {
  /** Section at height z: centre and half-axes (mm). */
  section: (z: number) => { cx: number; cy: number; w: number; out: number; d: number };
  /** Point at world angle a (0 = +x, pi/2 = back) on the section at z, pushed out by o. */
  point: (a: number, z: number, o?: number) => T.Vector3;
  zTop: number;
  zHem: number;
};
/**
 * One trouser leg of a long cut: a smooth axis through hip, knee and ankle,
 * with the cut's elliptical sections hung on it.
 */
export function legShape(
  g: Leg,
  side: number,
  style: LongStyle,
  endZ: number,
  sx: number,
): LegShape {
  const cut: LegCut = LEG_CUT[style];
  const ankle = g.ankle
    .clone()
    .setZ(endZ)
    // Wide legs fall slightly outward so the two hems never touch.
    .add(new T.Vector3(style === "wide-leg" || style === "palazzo" ? side * 0.9 : 0, 0, 0));
  const zTop = g.hip.z + 2;
  const curve = new T.CatmullRomCurve3(
    [g.hip.clone().setZ(zTop), g.hip, g.knee, ankle],
    false,
    "centripetal",
  );
  // Axis sampled by height (the path is monotone in z).
  const axis = curve.getSpacedPoints(240);
  const axisAt = (z: number) => {
    let i = 0;
    while (i < axis.length - 2 && axis[i + 1].z > z) i++;
    const a = axis[i],
      b = axis[i + 1];
    const t = Math.min(1, Math.max(0, (a.z - z) / Math.max(1e-6, a.z - b.z)));
    return a.clone().lerp(b, t);
  };
  const zs = [zTop, g.hip.z - 5, g.knee.z, g.ankle.z + 7.5, endZ];
  const k = sx ** 0.5;
  const section = (z: number) => {
    const p = axisAt(z);
    return {
      cx: p.x,
      cy: p.y + stationValue(zs, cut.back, z),
      w: stationValue(zs, cut.w, z) * k,
      out: stationValue(zs, cut.out, z) * k,
      d: stationValue(zs, cut.d, z) * k,
    };
  };
  // The inner side is a superellipse: where baggy legs press together their
  // inner faces flatten against each other, so the fronts meet in a shallow
  // crease instead of the deep V two round tubes leave (which also showed
  // the yoke's crotch between them).
  const pIn = INNER_FLAT[style];
  return {
    section,
    point: (a, z, o = 0) => {
      const s = section(z),
        ca = Math.cos(a),
        sa = Math.sin(a);
      // Round again towards the hem, so the section matches its turn-up / hem.
      const flat = smooth(endZ + 1, endZ + 5, z);
      const p = lerp(1, pIn, flat * smooth(0, 0.7, Math.max(0, -ca * side)));
      // Outer half-width on the outer side, blended across the front/back.
      const w = lerp(s.w, s.out, smooth(0, 0.4, ca * side));
      return new T.Vector3(
        s.cx + (w + o) * Math.sign(ca) * Math.abs(ca) ** p,
        s.cy + (s.d + o) * Math.sign(sa) * Math.abs(sa) ** p,
        z,
      );
    },
    zTop,
    zHem: endZ,
  };
}
/**
 * Bottoms: one pelvis solid with sewn details plus posed leg tubes.
 * Jeans, trousers, shorts and the pleated skirt each have their own cut,
 * fold map and hem treatment. Exposed legs are only generated where visible.
 */
const groove = (d: number, w: number, depth: number) =>
  -depth * Math.exp(-((d / w) ** 2));
export function generateBottoms(f: BodyFrame, q: Quality) {
  const { c, l, sx } = f,
    style = c.clothing.bottom,
    parts: Part[] = [];
  const hi = q === "export";
  const fabric = (
    name: string,
    g: T.BufferGeometry,
    slot = "bottom",
  ): Part => ({
    ...part(name, "Bottoms", g, c.clothing.bottomColor),
    materialSlot: slot,
  });
  /** Ribbed ankle sock, shared by bare legs and joggers. */
  const sock = (g: Leg, side: number): Part =>
    part(
      "Ribbed sock " + side,
      "Bottoms",
      tube(
        [
          g.ankle.clone().add(new T.Vector3(0, 0, -1)),
          g.ankle.clone().add(new T.Vector3(0, 0, 3.6)),
        ],
        {
          sides: hi ? 32 : 20,
          steps: 10,
          up: new T.Vector3(1, 0, 0),
          radius: (t, a) =>
            2.88 +
            0.12 * smooth(0.75, 0.9, t) -
            0.06 * Math.max(0, Math.cos(a * 10)) * smooth(0.6, 0.75, t),
        },
      ),
      "#f1ece2",
    );
  /**
   * Bellows cargo pocket on the outer thigh with a buttoned flap. Laid on the
   * leg's own radius (straight hip -> knee axis), so it cannot float or sink.
   */
  const cargoPocket = (
    side: number,
    leg: LegShape,
    zOf: (t: number) => number,
  ): Part[] => {
    // th = 0 on the outer side of the leg, positive towards the back.
    const dir = (th: number) => new T.Vector3(side * Math.cos(th), Math.sin(th), 0);
    const at = (th: number, z: number, o: number) =>
      leg.point(side > 0 ? th : Math.PI - th, z, o);
    const zTop = zOf(0.3),
      zBot = zOf(0.47),
      th0 = -0.12,
      half = 0.52;
    const pocket = slab({
      nu: hi ? 16 : 10,
      nv: hi ? 16 : 10,
      sample: (s, t) => {
        const th = th0 + (s - 0.5) * 2 * half,
          z = lerp(zBot, zTop, t);
        const edge = Math.min(s, 1 - s, t, 1 - t);
        const puff =
          0.18 + 0.4 * Math.min(1, edge / 0.14) + groove(edge - 0.08, 0.02, 0.09);
        return { outer: at(th, z, puff), inner: at(th, z, -0.6) };
      },
    });
    const flapBot = zTop - 1.7;
    const flap = slab({
      nu: hi ? 16 : 10,
      nv: 6,
      sample: (s, t) => {
        const th = th0 + (s - 0.5) * 2 * (half + 0.05),
          z = lerp(flapBot, zTop + 0.25, t);
        const edge = Math.min(s, 1 - s, t);
        return {
          outer: at(th, z, 0.75 + 0.2 * Math.min(1, edge / 0.12)),
          inner: at(th, z, -0.3),
        };
      },
    });
    const b = at(th0, flapBot + 0.55, 0.7),
      bn = dir(th0);
    const button = tube([b, b.clone().addScaledVector(bn, 0.7)], {
      sides: 14,
      steps: 3,
      radius: () => 0.48,
      roundEnd: 0.35,
    });
    return [
      fabric("Cargo pocket " + side, pocket),
      fabric("Cargo pocket flap " + side, flap),
      part("Cargo button " + side, "Bottoms", button, "#b99b63"),
    ];
  };
  const top = f.pantsTop;
  const isPants = (LONG_STYLES as string[]).includes(style);
  const denim = style === "jeans" || style === "denim shorts";
  const tailored = style === "pants" || style === "cargo" || style === "wide-leg";
  const elastic = style === "joggers" || style === "leggings";
  // ---- Pelvis / waist block -------------------------------------------------
  const pelvisRows = (zr: number) => {
    const [rx, ry, cy] = f.core(zr);
    // The yoke closes inside the thighs: it must end above the point where the
    // legs separate (~6.6 mm under the waist) or its flat bottom shows between them.
    const crotch = smooth(-3.5, -7.2, zr);
    // Front/back depth retreats earlier, behind the thighs, so the seat never
    // bulges between the legs like a nappy.
    const seat = smooth(-2.5, -7.2, zr);
    return [
      rx + PELVIS_EASE - 2.2 * crotch,
      ry + PELVIS_EASE * 0.85 - 2.6 * seat,
      cy,
    ];
  };
  const pelvisDisp = (a: number, zr: number) => {
    let d = 0;
    // Waistband step.
    d += 0.3 * smooth(0.2, 0.5, zr);
    d += groove(zr - 0.25, 0.14, 0.22);
    {
      // Centre front / back crotch seam so the seat reads as two legs, not a bowl.
      const dF = wrapAngle(a - FRONT),
        dB = wrapAngle(a + FRONT);
      d +=
        (groove(dF, 0.05, 0.3) + groove(dB, 0.05, 0.3)) * smooth(-4.5, -7.5, zr);
    }
    if (denim || style === "shorts" || style === "bermuda") {
      // Back yoke: a V seam dipping to the centre back.
      const dB = wrapAngle(a + FRONT);
      const yokeZ = -2.2 - 1.3 * smooth(1.1, 0, Math.abs(dB));
      d +=
        (groove(zr - yokeZ, 0.07, 0.18) + groove(zr - yokeZ + 0.35, 0.05, 0.08)) *
        smooth(1.9, 1.6, Math.abs(dB));
    }
    if (denim) {
      // Coin pocket inside the right front pocket.
      const dF = wrapAngle(a - FRONT);
      d +=
        groove(dF + 0.86, 0.03, 0.14) * smooth(-2.6, -2.2, zr) * smooth(0, -0.4, zr) +
        groove(zr + 2.4, 0.06, 0.12) * smooth(-1.05, -0.95, dF) * smooth(-0.65, -0.75, dF);
    }
    if (style === "shorts" || style === "bermuda") {
      const da = wrapAngle(a - FRONT);
      for (const s of [-1, 1]) {
        const slant = 0.95 + 0.25 * smooth(0.3, -3.5, zr);
        d +=
          groove(s * da - slant, 0.03, 0.28) *
          smooth(-3.8, -3.2, zr) *
          smooth(0.4, 0.1, zr);
      }
    }
    if (denim) {
      // Fly J-stitch and front pocket openings.
      const da = wrapAngle(a - FRONT);
      d +=
        groove(da - 0.07, 0.025, 0.2) *
        smooth(-6.5, -5.5, zr) *
        smooth(0.4, 0, zr);
      for (const s of [-1, 1]) {
        const curve = 0.5 + 0.72 * smooth(0.3, -3.8, zr);
        d +=
          groove(s * da - curve, 0.035, 0.32) *
          smooth(-4.2, -3.6, zr) *
          smooth(0.5, 0.1, zr);
      }
    }
    if (tailored) {
      const da = wrapAngle(a - FRONT);
      for (const s of [-1, 1]) {
        const slant = 0.95 + 0.25 * smooth(0.3, -3.5, zr);
        d +=
          groove(s * da - slant, 0.03, 0.28) *
          smooth(-3.8, -3.2, zr) *
          smooth(0.4, 0.1, zr);
      }
      // Pressed pleat lines running into the creases.
      if (style !== "cargo")
      for (const s of [-1, 1])
        d +=
          0.14 * Math.exp(-(((s * da - 0.42) / 0.04) ** 2)) * smooth(0, -3, zr);
    }
    if (elastic) {
      // Gathered elastic waistband: fine ribs instead of loops and a button.
      d += 0.07 * Math.cos(a * 70) * smooth(0.3, 0.6, zr) * smooth(2.6, 2.3, zr);
    }
    if (style === "cargo") {
      // Back patch pockets get a simple seam line across the seat.
      const dB = wrapAngle(a + FRONT);
      d += groove(zr + 2.0, 0.06, 0.15) * smooth(1.2, 0.9, Math.abs(Math.abs(dB) - 0.5));
    }
    return d;
  };
  const skirtLike = style === "skirt" || style === "mini skirt";
  const pelvisLow = skirtLike ? -5 : -7.2;
  const pelvisSurf: SurfaceFn = (u, v) => {
    const a = u * Math.PI * 2,
      zr = lerp(pelvisLow, top, v),
      [rx, ry, cy] = pelvisRows(zr),
      p = 0.86,
      ca = Math.cos(a),
      sa = Math.sin(a),
      d = pelvisDisp(a, zr);
    return new T.Vector3(
      Math.sign(ca) * Math.abs(ca) ** p * (rx + d),
      cy + Math.sign(sa) * Math.abs(sa) ** p * (ry + d),
      l.waist + zr,
    );
  };
  if (!skirtLike)
    parts.push(
      fabric(
        "Tailored pelvic yoke",
        loft(pelvisSurf, hi ? 96 : 56, hi ? 40 : 22),
      ),
    );
  // Waistband button / belt.
  const front = pelvisSurf(0.75, (1.5 - pelvisLow) / (top - pelvisLow));
  if (elastic && f.fit.tuckedTop) {
    // A tucked top shows the waist: drawstring cords tied at the centre front.
    for (const s of [-1, 1]) {
      const k = front.clone().add(new T.Vector3(s * 0.7, -0.2, 0.2));
      parts.push(
        fabric(
          "Waist drawstring " + s,
          tube(
            [
              k.clone().add(new T.Vector3(0, 0.5, 0)),
              k,
              k.clone().add(new T.Vector3(s * 0.4, -0.45, -1.6)),
              k.clone().add(new T.Vector3(s * 0.55, -0.5, -3.2)),
            ],
            { sides: 10, steps: 14, radius: () => 0.38, roundEnd: 0.4 },
          ),
          "bottomHem",
        ),
      );
    }
  }
  if ((isPants && !elastic) || style === "shorts" || style === "denim shorts" || style === "bermuda") {
    if (f.fit.tuckedTop) {
      const belt = slab({
        nu: hi ? 120 : 64,
        nv: 3,
        wrapU: true,
        sample: (s, t) => {
          const a = s * Math.PI * 2,
            zr = lerp(0.35, 2.35, t);
          const [rx, ry, cy] = pelvisRows(zr);
          const r = (k: number) =>
            new T.Vector3(
              Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.86 * (rx + k),
              cy +
                Math.sign(Math.sin(a)) *
                  Math.abs(Math.sin(a)) ** 0.86 *
                  (ry + k),
              l.waist + zr,
            );
          return { outer: r(0.95 - 0.2 * Math.abs(t - 0.5) ** 2), inner: r(0) };
        },
      });
      parts.push({
        ...part("Leather belt", "Bottoms", belt, c.clothing.shoeColor),
        materialSlot: "shoes",
      });
      const buckle = new T.TorusGeometry(1.25, 0.38, 8, 4, Math.PI * 2);
      buckle.rotateZ(Math.PI / 4);
      buckle.scale(1.25, 1, 1.05);
      buckle.rotateX(Math.PI / 2);
      buckle.translate(front.x, front.y - 0.8, front.z - 0.1);
      // The buckle is only built when a tucked top leaves it on show.
      if (f.fit.tuckedTop)
        parts.push(part("Belt buckle", "Bottoms", buckle, "#c8ad72"));
      else buckle.dispose();
    } else if (!f.fit.tuckedTop && f.hemZ < 0) {
      // Waistband hardware is hidden under an untucked top: not generated.
    } else {
      const button = tube(
        [
          front.clone().add(new T.Vector3(0, 0.6, 0)),
          front.clone().add(new T.Vector3(0, -0.75, 0)),
        ],
        {
          sides: 18,
          steps: 4,
          radius: () => 0.85,
          roundEnd: 0.5,
        },
      );
      parts.push(part("Waist button", "Bottoms", button, "#b99b63"));
      // Belt loops standing proud of the waistband.
      for (const a of [
        -0.55,
        0.55,
        Math.PI / 2 - 0.9,
        Math.PI / 2 + 0.9,
        Math.PI / 2,
      ]) {
        const ang = a < 0 || a > 0.5 ? FRONT + a : FRONT + a;
        const u =
          (((ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) /
          (2 * Math.PI);
        const p0 = pelvisSurf(u, (0.3 - pelvisLow) / (top - pelvisLow)),
          p1 = pelvisSurf(u, (2.4 - pelvisLow) / (top - pelvisLow));
        const out = p0.clone().setZ(0).normalize().multiplyScalar(0.12);
        parts.push(
          fabric(
            "Belt loop " + a.toFixed(2),
            tube(
              [
                p0.clone().sub(out),
                p0.clone().add(out),
                p1.clone().add(out),
                p1.clone().sub(out),
              ],
              {
                sides: 10,
                steps: 12,
                radius: () => 0.26,
                aspect: () => 2.2,
              },
            ),
          ),
        );
      }
    }
  }
  if (denim) {
    // Patch back pockets with a pointed base.
    for (const s of [-1, 1]) {
      const center = Math.PI / 2 + s * 0.48;
      parts.push(
        fabric(
          "Back pocket " + s,
          slab({
            nu: 14,
            nv: 10,
            sample: (u, v) => {
              const zr = lerp(-5.6, -0.5, v),
                half = 0.3 * (1 - 0.35 * smooth(0.3, 0, v)),
                a = center + (u - 0.5) * 2 * half;
              const point = (o: number) => {
                const base = pelvisSurf(
                  (((a / (Math.PI * 2)) % 1) + 1) % 1,
                  (zr - pelvisLow) / (top - pelvisLow),
                );
                const n = base
                  .clone()
                  .setZ(l.waist + zr)
                  .sub(new T.Vector3(0, 0, l.waist + zr));
                n.z = 0;
                n.normalize();
                return base.addScaledVector(n, o);
              };
              const tip = v < 0.12 ? Math.abs(u - 0.5) * 2 : 0;
              // Edge topstitch and the decorative double arc.
              const edge = Math.min(u, 1 - u, v * 1.4, 1 - v);
              const arc = 0.62 - 0.22 * Math.abs(Math.sin(Math.PI * u * 2));
              const stitch =
                groove(edge - 0.1, 0.02, 0.1) +
                groove(v - arc, 0.02, 0.09) +
                groove(v - arc + 0.1, 0.02, 0.09);
              return {
                outer: point(0.42 - 0.3 * tip + stitch * (edge > 0.04 ? 1 : 0)),
                inner: point(-0.6),
              };
            },
          }),
        ),
      );
    }
  }
  // ---- Legs ------------------------------------------------------------------
  for (const side of [-1, 1] as const) {
    const g = f.leg(side);
    const outerA = side > 0 ? 0 : Math.PI;
    if (isPants) {
      const jeans = style === "jeans",
        jog = style === "joggers";
      // Joggers stop at the elastic cuff above the shoe collar.
      const endZ = g.ankle.z + (jog ? 4.2 : 0);
      const leg = legShape(g, side, style as LongStyle, endZ, sx);
      const zOf = (t: number) => lerp(leg.zTop, endZ, t);
      const legName = {
        jeans: "Tailored jeans leg ",
        pants: "Tailored trouser leg ",
        cargo: "Cargo trouser leg ",
        "wide-leg": "Wide trouser leg ",
        palazzo: "Palazzo trouser leg ",
        joggers: "Jogger leg ",
      }[style as LongStyle];
      // Engine 8 (kit phase 6): the leg is a smooth elliptical loft with sewn
      // seams only. Fabric folds (knee, drag, the break over the hem) are
      // sculpted in the Blender pass (scripts/blender/sculpt_bottom.py); the
      // old stacked rings read as bands, not cloth.
      const legSurf: SurfaceFn = (u, v) => {
        const a = u * Math.PI * 2,
          z = zOf(v);
        const da = wrapAngle(a - outerA),
          fa = wrapAngle(a - FRONT);
        let o = groove(da, 0.05, 0.16);
        // Inseam, and twin topstitching beside the jeans outseam.
        o += groove(wrapAngle(a - outerA - Math.PI), 0.05, 0.12);
        if (jeans) o += groove(da - 0.13, 0.018, 0.07) + groove(da + 0.13, 0.018, 0.07);
        // Pressed front crease.
        if (style === "pants" || style === "wide-leg")
          o += 0.24 * Math.exp(-((fa / 0.08) ** 2)) * smooth(0.05, 0.2, v);
        // A soft rolled hem edge (jeans end inside their turn-up).
        if (!jeans && !jog) o += 0.18 * smooth(0.95, 0.995, v) - 0.3 * smooth(0.997, 1, v);
        return leg.point(a, z, o);
      };
      parts.push(fabric(legName + side, loft(legSurf, hi ? 72 : 40, hi ? 96 : 40)));
      if (jeans) {
        // Wide, crisp turn-up: a flat band hugging the hem section, sitting
        // low on the shoe like the reference, with a rolled top edge.
        const hem = leg.section(endZ);
        const z0 = g.ankle.z + JEANS_CUFF.bottom,
          z1 = g.ankle.z + JEANS_CUFF.top;
        const cuffSurf: SurfaceFn = (u, v) => {
          const a = u * Math.PI * 2,
            t = v;
          const o =
            JEANS_CUFF.over +
            0.12 * smooth(0, 0.15, t) +
            0.25 * Math.exp(-(((t - 0.9) / 0.07) ** 2)) -
            0.15 * smooth(0.96, 1, t) -
            0.2 * smooth(0.04, 0, t);
          return new T.Vector3(
            hem.cx + (hem.w + o) * Math.cos(a),
            hem.cy + (hem.d + o) * Math.sin(a),
            lerp(z0, z1, t),
          );
        };
        parts.push(
          fabric("Rolled cuff " + side, loft(cuffSurf, hi ? 72 : 40, hi ? 24 : 14), "bottomHem"),
        );
      }
      if (style === "cargo") parts.push(...cargoPocket(side, leg, zOf));
      if (jog) {
        // Ribbed elastic ankle cuff with the fabric bloused over it, and a sock below.
        const axis = g.ankle.clone();
        parts.push(
          fabric(
            "Ribbed ankle cuff " + side,
            tube(
              [
                axis.clone().add(new T.Vector3(0, 0, 2.5)),
                axis.clone().add(new T.Vector3(0, 0, endZ - g.ankle.z + 0.6)),
              ],
              {
                sides: hi ? 48 : 28,
                steps: 8,
                up: new T.Vector3(1, 0, 0),
                radius: (t, a) =>
                  (3.55 + 0.1 * Math.max(0, Math.cos(a * 18))) *
                  (1 - 0.04 * Math.sin(Math.PI * t)),
                roundStart: 0.2,
              },
            ),
            "bottomHem",
          ),
        );
        parts.push(sock(g, side));
      }
    } else {
      // Exposed legs with socks for shorts and skirts; leggings are the same
      // anatomy in close-fitting fabric, ending inside the shoe collar.
      const legPts = [
        g.hip.clone().add(new T.Vector3(0, 0, 1)),
        g.hip,
        g.knee,
        g.ankle.clone().add(new T.Vector3(0, 0, -0.5)),
      ];
      const tight = style === "leggings";
      const legGeom = tube(legPts, {
        sides: hi ? 28 : 18,
        steps: hi ? 40 : 24,
        up: new T.Vector3(1, 0, 0),
        radius: (t, a) =>
          lerp(4.0, 2.6, smooth(0.15, 0.95, t)) +
          0.32 * Math.exp(-(((t - 0.68) / 0.12) ** 2)) +
          0.12 * Math.exp(-(((t - 0.47) / 0.04) ** 2)) +
          (tight
            ? // Fabric thickness, outseam and soft folds at the ankle.
              0.3 +
              groove(wrapAngle(a - outerA), 0.06, 0.1) +
              0.12 * Math.sin(a * 2 + t * 30) * smooth(0.82, 0.95, t)
            : 0),
      });
      parts.push(
        tight
          ? fabric("Legging leg " + side, legGeom)
          : {
              ...part("Leg " + side, "Body", legGeom, c.face.skinColor),
              materialSlot: "skin",
            },
      );
      if (!tight) parts.push(sock(g, side));
      if (style === "shorts") {
        const hemZ = l.floor + c.body.legLength * 0.6;
        const pts = [
          g.hip.clone().add(new T.Vector3(0, 0, 2)),
          g.hip,
          new T.Vector3(g.hip.x * 1.08, g.hip.y - 0.3, hemZ),
        ];
        parts.push(
          fabric(
            "Tailored shorts leg " + side,
            tube(pts, {
              sides: hi ? 40 : 24,
              steps: 24,
              up: new T.Vector3(1, 0, 0),
              // Narrower at the hip on the outer side, inside the top's hem.
              radius: (t, a) =>
                (lerp(5.0, 5.35, t) -
                  0.55 * (1 - smooth(0, 0.5, t)) * Math.max(0, Math.cos(a - outerA)) +
                  groove(wrapAngle(a - outerA), 0.05, 0.16) +
                  0.22 *
                    Math.sin(a * 3 + t * 4) *
                    smooth(0.4, 0.75, t) *
                    smooth(1, 0.85, t)) *
                sx ** 0.5,
            }),
          ),
        );
        parts.push(
          fabric(
            "Shorts hem cuff " + side,
            tube(
              [
                new T.Vector3(g.hip.x * 1.08, g.hip.y - 0.3, hemZ - 0.4),
                new T.Vector3(g.hip.x * 1.08, g.hip.y - 0.3, hemZ + 1.9),
              ],
              {
                sides: hi ? 40 : 24,
                steps: 6,
                up: new T.Vector3(1, 0, 0),
                radius: (t) =>
                  5.65 * sx ** 0.5 - 0.12 * Math.exp(-(((t - 0.5) / 0.12) ** 2)),
              },
            ),
            "bottomHem",
          ),
        );
      }
      if (style === "bermuda") {
        // Engine 8 catalog expansion: roomy knee-length shorts with a turned hem.
        const hemZ = l.floor + c.body.legLength * 0.5;
        const end = new T.Vector3(g.hip.x * 1.1, g.hip.y - 0.1, hemZ);
        parts.push(
          fabric(
            "Tailored bermuda leg " + side,
            tube([g.hip.clone().add(new T.Vector3(0, 0, 2)), g.hip, end], {
              sides: hi ? 40 : 24,
              steps: 28,
              up: new T.Vector3(1, 0, 0),
              radius: (t, a) =>
                (lerp(5.0, 5.8, t) -
                  0.55 * (1 - smooth(0, 0.45, t)) * Math.max(0, Math.cos(a - outerA)) +
                  groove(wrapAngle(a - outerA), 0.05, 0.16) +
                  0.25 * Math.sin(a * 3 + t * 5) * smooth(0.35, 0.7, t) * smooth(1, 0.85, t)) *
                sx ** 0.5,
            }),
          ),
        );
        parts.push(
          fabric(
            "Shorts hem cuff " + side,
            tube([end.clone().add(new T.Vector3(0, 0, -0.4)), end.clone().add(new T.Vector3(0, 0, 2.2))], {
              sides: hi ? 40 : 24,
              steps: 6,
              up: new T.Vector3(1, 0, 0),
              radius: (t) => 6.05 * sx ** 0.5 - 0.12 * Math.exp(-(((t - 0.5) / 0.12) ** 2)),
            }),
            "bottomHem",
          ),
        );
      }
      if (style === "denim shorts") {
        // Short cut-offs: jeans details above, a raw frayed hem below.
        const hemZ = l.floor + c.body.legLength * 0.68;
        const pts = [
          g.hip.clone().add(new T.Vector3(0, 0, 2)),
          g.hip,
          new T.Vector3(g.hip.x * 1.06, g.hip.y - 0.2, hemZ),
        ];
        parts.push(
          fabric(
            "Cut-off denim leg " + side,
            tube(pts, {
              sides: hi ? 64 : 40,
              steps: 24,
              up: new T.Vector3(1, 0, 0),
              radius: (t, a) => {
                const da = wrapAngle(a - outerA);
                let r =
                  lerp(5.05, 5.3, t) -
                  0.55 * (1 - smooth(0, 0.5, t)) * Math.max(0, Math.cos(da));
                // Twin-stitched outseam.
                r += groove(da, 0.05, 0.16);
                r += groove(da - 0.13, 0.018, 0.07) + groove(da + 0.13, 0.018, 0.07);
                // Fray: loose threads standing proud along the cut edge.
                const fray =
                  0.16 * Math.max(0, Math.sin(a * 31)) +
                  0.1 * Math.max(0, Math.sin(a * 47 + 1.3));
                r += fray * smooth(0.86, 0.97, t);
                // A whisker crease above the hem.
                r += groove(t - 0.78, 0.03, 0.12) * Math.max(0, Math.cos(da * 0.6));
                return r * sx ** 0.5;
              },
              roundEnd: 0.02,
            }),
          ),
        );
      }
    }
  }
  if (skirtLike) {
    // Knife-pleated A-line: each pleat is a folded ridge with a shadowed underlap.
    // The mini skirt is a short, smooth A-line.
    const mini = style === "mini skirt";
    const bottomZr = -c.body.legLength * (mini ? 0.33 : 0.56);
    const pleats = mini ? 0 : 16;
    // Kit phase 6: untucked, the flare starts just under the highest top hem
    // (T-shirt family, -1.4) for every top, so one baked skirt fits them all.
    // Under the longer hems the flare it gains is < 0.05 mm and hidden.
    const flareStart = f.fit.tuckedTop ? 1 : UNTUCKED_FLARE_START;
    const skirtSurf =
      (o: number): SurfaceFn =>
      (u, v) => {
        const a = u * Math.PI * 2,
          zr = lerp(bottomZr, top, v),
          [rx0, ry0, cy] = f.core(Math.min(zr, 1)),
          flare = smooth(flareStart, bottomZr, zr);
        // Close to the body while under the top, flaring only below its hem.
        const rx = rx0 + PELVIS_EASE + (mini ? 3.4 : 5.1) * flare ** 0.9,
          ry = ry0 + PELVIS_EASE * 0.9 + (mini ? 2.6 : 3.9) * flare ** 0.9;
        const k = (a * pleats) / (Math.PI * 2),
          saw = k - Math.floor(k);
        const pleat = pleats
          ? (0.9 * saw - 0.45 + groove(saw - 1, 0.05, 0.4)) *
            smooth(flareStart - 0.3, flareStart - 3.5, zr)
          : // A soft hem roll on the mini.
            0.25 * Math.exp(-(((zr - bottomZr - 0.5) / 0.4) ** 2));
        const band = 0.3 * smooth(0.2, 0.5, zr);
        const r = 1 + (pleat + band + o) / Math.max(rx, ry);
        return new T.Vector3(
          Math.cos(a) * rx * r,
          cy + Math.sin(a) * ry * r,
          l.waist + zr,
        );
      };
    parts.push(
      fabric(
        mini ? "A-line mini skirt" : "Pleated A-line skirt",
        loft(skirtSurf(0), hi ? 192 : 96, hi ? 30 : 18),
      ),
    );
    // Waistband button at the side front, only when a tucked top shows it.
    if (f.fit.tuckedTop) {
      const [rx, ry, cy] = f.core(1.5);
      const a = FRONT + 0.55,
        r = 1 / Math.hypot(Math.cos(a) / (rx + 1.35), Math.sin(a) / (ry + 1.2));
      const p = new T.Vector3(Math.cos(a) * r, 0.2 + Math.sin(a) * r, l.waist + 1.45);
      const n = p.clone().setZ(0).sub(new T.Vector3(0, 0.2, 0)).normalize();
      parts.push(
        part(
          "Skirt button",
          "Bottoms",
          tube([p.clone().addScaledVector(n, -0.3), p.clone().addScaledVector(n, 0.55)], {
            sides: 14,
            steps: 3,
            radius: () => 0.6,
            roundEnd: 0.35,
          }),
          "#b99b63",
        ),
      );
    }
    parts.push(
      fabric(
        "Skirt waistband",
        tube(
          [
            new T.Vector3(0, 0.2, l.waist + 0.2),
            new T.Vector3(0, 0.2, l.waist + 2.7),
          ],
          {
            sides: hi ? 64 : 40,
            steps: 4,
            up: new T.Vector3(1, 0, 0),
            radius: (t, a) => {
              const [rx, ry] = f.core(1.5);
              const ca = Math.cos(a),
                sa = Math.sin(a);
              return 1 / Math.hypot(ca / (rx + 1.35), sa / (ry + 1.2));
            },
          },
        ),
        "bottomHem",
      ),
    );
  }
  return parts;
}
