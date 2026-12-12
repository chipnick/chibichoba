import * as T from "three";
import { BodyParams, armCurve } from "../body";
import { bodyFrame, BodyFrame, FRONT } from "../anatomy/body";
import { part, Part, Quality } from "../primitives/solids";
import {
  loft,
  slab,
  tube,
  lerp,
  smooth,
  wrapAngle,
  SurfaceFn,
} from "../primitives/surface";
/**
 * Tops (engine 4). Each garment owns its cut (ease map), fold map, hem and
 * cuff treatment, collar construction and sewn details. Details are laid on
 * the garment's own surface with `on()`, so pockets, plackets, zippers and
 * collars are flush and cannot float or sink.
 */
const groove = (d: number, w: number, depth: number) =>
  -depth * Math.exp(-((d / w) ** 2));
const ridge = (d: number, w: number, h: number) =>
  h * Math.exp(-((d / w) ** 2));
export function generateClothing(p: BodyParams) {
  const f = p.frame ?? bodyFrame(p.config, p.fit);
  return generateTop(f, p.q);
}
function foldMap(f: BodyFrame, a: number, zr: number) {
  const H = f.H,
    style = f.base,
    exact = f.style,
    da = wrapAngle(a - FRONT),
    side = Math.abs(Math.cos(a));
  let d = 0;
  // Side seams.
  d += groove(
    Math.abs(wrapAngle(a)) < Math.PI / 2
      ? wrapAngle(a)
      : wrapAngle(a - Math.PI),
    0.035,
    0.13,
  );
  if (style === "hoodie" || style === "sweater" || style === "jacket") {
    // Fabric gathered above the hem band, and long diagonal drape folds.
    d +=
      0.42 *
      Math.exp(-(((zr - (f.hemZ + 3.6) - 0.35 * Math.sin(5 * a)) / 0.7) ** 2));
    for (const s of [-1, 1]) {
      const line = s * (0.85 + 0.035 * zr);
      d +=
        ridge(da - line, 0.09, 0.32) *
        smooth(f.hemZ + 2, f.hemZ + 5, zr) *
        smooth(H - 3, H - 9, zr);
    }
    // Back drape under the shoulder blades.
    d +=
      ridge(
        wrapAngle(a - Math.PI / 2) - 0.25 * Math.sin(zr * 0.35),
        0.12,
        0.25,
      ) *
      smooth(H - 4, H - 10, zr) *
      smooth(f.hemZ + 2, f.hemZ + 6, zr);
  }
  if (f.fit.pocketPose && (style === "hoodie" || style === "jacket")) {
    // Engine 8 (reference statuette): with the hands in the pockets the
    // front fills out into two soft lobes either side of the closure, from
    // just above the band to below the chest; the cuffs sink into them.
    const lobe = Math.exp(-(((Math.abs(da) - 0.66) / 0.42) ** 2));
    const rise = smooth(f.hemZ + 1.2, f.hemZ + 4.5, zr) * smooth(0.62 * H, 0.32 * H, zr);
    d += 2.2 * lobe * rise;
    // Fabric gathered into the band at the back: soft vertical pleats just
    // above it, fading upwards.
    const back = smooth(0.1, 0.6, Math.sin(a));
    d +=
      0.7 *
      (0.5 + 0.5 * Math.cos(14 * a)) *
      back *
      smooth(f.hemZ + 0.8, f.hemZ + 1.8, zr) *
      smooth(f.hemZ + 5.5, f.hemZ + 2.5, zr);
  }
  if (style === "hoodie" || style === "sweater") {
    // Raglan seams: from under the arm diagonally up to the neckline, front and back.
    const absF = Math.abs(da),
      absB = Math.abs(wrapAngle(a + FRONT));
    const k = smooth(H - 9, H - 0.5, zr);
    const seam = lerp(1.35, 0.55, k);
    const on = smooth(H - 9.5, H - 8.5, zr);
    d += (groove(absF - seam, 0.03, 0.2) + groove(absB - seam, 0.03, 0.2)) * on;
  }
  if (style === "jacket") {
    // Zip channel (not on the buttoned denim jacket) and a front yoke seam.
    if (exact !== "denim jacket" && exact !== "peacoat")
      d += groove(da, 0.035, 0.42) * smooth(f.hemZ, f.hemZ + 0.5, zr);
    // Engine 8: only the denim jacket keeps a front yoke seam (on the
    // smooth jackets it read as a band across the chest).
    if (exact === "denim jacket")
      d += groove(zr - (H - 7.5), 0.18, 0.2) * (side < 0.95 ? 1 : 0);
    // Quilted puffer channels: soft pillows between stitched lines. Engine 8:
    // only the Puffer Vest; the Casual Jacket is the reference statuette's
    // smooth zip jacket (it read as a puffer).
    const quilted = exact === "vest";
    const pitch = 3.1,
      ph = (zr - (f.hemZ + 2.8)) / pitch,
      fr = ph - Math.floor(ph);
    if (quilted) d +=
      (0.28 * Math.sin(Math.PI * fr) ** 0.6 - 0.14) *
      smooth(f.hemZ + 2.6, f.hemZ + 3.2, zr) *
      smooth(H - 7.2, H - 7.8, zr);
  }
  if (style === "t-shirt" || style === "shirt") {
    // Twin-needle hem stitching just above the hem.
    const base = f.hemZ + (style === "t-shirt" ? 1.9 : 0.9);
    d += groove(zr - base, 0.05, 0.1) + groove(zr - base - 0.45, 0.05, 0.1);
  }
  if (style === "shirt") {
    // Back yoke seam across the shoulder blades.
    const back = Math.max(0, Math.sin(a));
    d += groove(zr - (H - 4.2 + 0.6 * back), 0.07, 0.18) * smooth(0.2, 0.5, back);
  }
  if (style === "t-shirt") {
    for (const s of [-1, 1])
      d +=
        ridge(da - s * 1.05, 0.12, 0.28) *
        smooth(f.hemZ + 1, f.hemZ + 6, zr) *
        smooth(H - 6, H - 12, zr);
  }
  if (style === "shirt") {
    // Soft blousing above the belt and princess darts.
    d += 0.3 * Math.sin(7 * a) * Math.exp(-(((zr - 3.8) / 1) ** 2));
    for (const s of [-1, 1])
      d +=
        groove(da - s * 0.62, 0.03, 0.14) *
        smooth(3, 6, zr) *
        smooth(H - 6, H - 10, zr);
  }
  if (style === "sweater") {
    // Two cable columns and a moss-stitch centre panel.
    for (const s of [-1, 1]) {
      const c0 = s * 0.42,
        x = da - c0,
        w = 0.07;
      const strand1 = ridge(x - 0.05 * Math.sin(zr * 0.95), w * 0.55, 0.45),
        strand2 = ridge(x + 0.05 * Math.sin(zr * 0.95), w * 0.55, 0.45);
      const purl = groove(Math.abs(x) - 0.12, 0.025, 0.2);
      d +=
        (Math.max(strand1, strand2) + purl) *
        smooth(f.hemZ + 2.5, f.hemZ + 3.5, zr) *
        smooth(H - 1.5, H - 4, zr);
    }
    d +=
      0.06 *
      Math.sin(da * 90) *
      Math.sin(zr * 6) *
      (Math.abs(da) < 0.28 ? 1 : 0) *
      smooth(f.hemZ + 2.5, f.hemZ + 3.5, zr);
  }
  return d;
}
export function generateTop(f: BodyFrame, q: Quality) {
  const { c, l, H, style, base } = f,
    hi = q === "export",
    parts: Part[] = [];
  const fabric = (name: string, g: T.BufferGeometry): Part => ({
    ...part(name, "Clothing", g, c.clothing.primaryColor),
    materialSlot: "fabric",
  });
  const trim = (name: string, g: T.BufferGeometry): Part => ({
    ...part(name, "Clothing", g, c.clothing.secondaryColor),
    materialSlot: "trim",
  });
  const band = (name: string, g: T.BufferGeometry, contrast: boolean) =>
    contrast ? trim(name, g) : fabric(name, g);
  const cy = (zr: number) => f.core(zr)[2];
  /** Displaced garment surface at angle a and height zr above the waist. */
  const surf = (a: number, zr: number, extra = 0) => {
    const b = f.topPoint(a, zr, extra);
    const n = new T.Vector3(b.x, b.y - cy(zr), 0).normalize();
    return b.addScaledVector(n, foldMap(f, a, zr));
  };
  const normalAt = (a: number, zr: number) => {
    const e = 1e-3;
    const du = surf(a + e, zr).sub(surf(a - e, zr)),
      dv = surf(a, zr + e).sub(surf(a, zr - e));
    const n = du.cross(dv).normalize();
    const radial = surf(a, zr).sub(new T.Vector3(0, cy(zr), l.waist + zr));
    if (n.dot(radial) < 0) n.negate();
    return n;
  };
  /** A point lying `o` mm off the garment surface (positive = outward). */
  const on = (a: number, zr: number, o: number) =>
    surf(a, zr).addScaledVector(normalAt(a, zr), o);
  const patch = (
    nu: number,
    nv: number,
    at: (s: number, t: number) => { a: number; zr: number },
    outer: (s: number, t: number) => number,
    inner = -0.7,
  ) =>
    slab({
      nu,
      nv,
      sample: (s, t) => {
        const { a, zr } = at(s, t);
        return { outer: on(a, zr, outer(s, t)), inner: on(a, zr, inner) };
      },
    });
  // ---- Hem band ------------------------------------------------------------------
  const ribbed = base !== "shirt";
  // Engine 8: the jacket family ends in a narrow rib like the reference (was 2.8).
  const bandH =
    base === "sweater" ? 3.4 : base === "t-shirt" ? 1.3 : base === "jacket" ? 1.8 : 2.8;
  const bodyBottom = base === "shirt" ? f.hemZ : f.hemZ + bandH - 0.5;
  if (ribbed) {
    const tight = base === "t-shirt" ? 0.15 : -0.5;
    const hemSurf: SurfaceFn = (u, v) => {
      const a = u * Math.PI * 2,
        zr = lerp(f.hemZ, f.hemZ + bandH, v);
      // The denim jacket ends in a flat buttoned waistband, not a rib.
      // Ribs fade out at both edges and the lower edge hugs the trousers, so
      // the band ends in a clean line instead of a toothed edge that read as
      // rib "dripping" onto the jeans (engine 8).
      const edge = smooth(0, 0.22, v) * smooth(1, 0.8, v);
      const rib =
        base === "t-shirt" || style === "denim jacket"
          ? 0
          : 0.11 * Math.cos(a * 64) * edge;
      const roll = 0.25 * Math.sin(Math.PI * v) ** 0.5;
      const hug = -0.3 * (1 - smooth(0, 0.3, v));
      return f.topPoint(a, zr, tight + rib + roll + hug);
    };
    parts.push(
      band("Ribbed hem", loft(hemSurf, hi ? 256 : 128, 6), base === "sweater"),
    );
  }
  // ---- Garment body -------------------------------------------------------------
  const top = H + 0.4;
  const bodySurf: SurfaceFn = (u, v) => {
    const a = u * Math.PI * 2,
      zr = lerp(bodyBottom, top, v);
    // Roll the lower edge under so the body overhangs its band like real fabric.
    const tuck = ribbed
      ? -1.1 * (1 - smooth(bodyBottom, bodyBottom + 1.3, zr)) ** 2
      : 0;
    const neck = -1.2 * smooth(H - 0.8, top, zr);
    return surf(a, zr, tuck + neck);
  };
  parts.push(
    fabric(
      "Tailored " + style + " body",
      loft(bodySurf, hi ? 160 : 96, hi ? 72 : 40),
    ),
  );
  // ---- Sleeves, cuffs ------------------------------------------------------------
  // Sleeves: short / long in the garment fabric, none (tank top: a bound
  // armhole over a bare arm) or an inner long-sleeve layer in the trim colour
  // under a sleeveless vest.
  const inner = f.sleeves === "inner";
  const sleeveFabric = inner ? trim : fabric;
  const shirtCut = base === "shirt" || inner;
  for (const side of [-1, 1] as const) {
    const curve = armCurve(f, side),
      arm = f.arm(side);
    if (f.sleeves === "none") {
      const ring = Array.from({ length: 4 }, (_, i) =>
        curve.getPointAt(lerp(0.05, 0.12, i / 3)),
      );
      parts.push(
        fabric(
          "Armhole binding " + side,
          tube(ring, {
            sides: hi ? 32 : 20,
            steps: 6,
            up: new T.Vector3(0, -1, 0),
            radius: (t) => 3.0 + 0.15 * Math.sin(Math.PI * t),
            roundStart: 0.3,
            roundEnd: 0.3,
          }),
        ),
      );
      continue;
    }
    const short = f.sleeves === "short";
    const end = short ? 0.4 : shirtCut ? 0.86 : 0.83;
    const pts = Array.from({ length: 10 }, (_, i) =>
      curve.getPointAt(lerp(0, end, i / 9)),
    );
    const r0 = arm.sleeveR;
    // Sleeves taper from the armhole to the cuff (engine 6): no barrel forearms.
    const taper = {
      hoodie: 0.8,
      sweater: 0.8,
      jacket: 0.82,
      shirt: 0.86,
      "t-shirt": 0.84,
    };
    const profile = (t: number) => {
      const s = t * end;
      // Puff blouse: a gathered balloon from the shoulder into a narrow band.
      if (short && style === "puff blouse")
        return r0 + 1.6 * Math.sin(Math.PI * Math.min(1, s / 0.38)) ** 0.7 * smooth(0, 0.06, s);
      if (short) return lerp(r0, r0 + 0.25, smooth(0.15, 0.4, s));
      const k = inner ? 0.86 : taper[base];
      return (
        lerp(r0 - 0.15, r0 + 0.1, smooth(0, 0.2, s)) -
        r0 * (1 - k) * smooth(0.25, 0.85, s)
      );
    };
    const sleeve = tube(pts, {
      sides: hi ? 40 : 24,
      steps: hi ? 48 : 26,
      up: new T.Vector3(0, -1, 0),
      radius: (t, a) => {
        const s = t * end;
        let r = profile(t);
        // Armhole seam and a few big compression folds around the bent elbow.
        r += groove(s - 0.13, 0.012, 0.18);
        // Twin-needle sleeve hem on the short sleeve; gathers on a puff.
        if (short && style === "puff blouse")
          r += 0.14 * Math.cos(a * 14) * Math.sin(Math.PI * Math.min(1, s / 0.38));
        else if (short) r += groove(s - 0.355, 0.005, 0.1) + groove(s - 0.34, 0.005, 0.1);
        if (!short) {
          const inner = Math.max(0, Math.cos(a - side * 0.6));
          const big = shirtCut ? 0.4 : 0.6;
          for (const [k, amp] of [
            [0.44, 0.45],
            [0.55, 0.55],
            [0.66, 0.45],
            [0.76, 0.3],
          ])
            r +=
              big *
              amp *
              Math.exp(
                -(((s - k - 0.035 * Math.sin(a * 2 + k * 9)) / 0.032) ** 2),
              ) *
              (0.45 + 0.55 * inner);
        }
        return r;
      },
      roundStart: 0.08,
    });
    parts.push(sleeveFabric("Draped sleeve " + side, sleeve));
    // Cuff / sleeve hem.
    const c0 = short ? 0.36 : end - 0.02,
      c1 = short ? 0.42 : arm.pocket ? 0.99 : 0.97;
    const cuffPts = Array.from({ length: 5 }, (_, i) =>
      curve.getPointAt(lerp(c0, c1, i / 4)),
    );
    // Cuffs sit just proud of the tapered sleeve end, never narrower than the wrist.
    const cuffR = short
      ? profile(1) + 0.18
      : Math.max(2.75, profile(1) + (shirtCut ? 0.05 : 0.12));
    const cuff = tube(cuffPts, {
      sides: hi ? 48 : 28,
      steps: 10,
      up: new T.Vector3(0, -1, 0),
      radius: (t, a) =>
        cuffR +
        (shirtCut || short || style === "denim jacket"
          ? 0
          : 0.09 * Math.cos(a * 22)) +
        0.12 * Math.sin(Math.PI * t) ** 0.5,
    });
    parts.push(
      inner
        ? trim("Sleeve cuff " + side, cuff)
        : band("Sleeve cuff " + side, cuff, base === "sweater"),
    );
    if (shirtCut) {
      const k = curve.getPointAt(0.93),
        tg = curve.getTangentAt(0.93);
      const outward = new T.Vector3(0, -1, 0)
        .cross(tg)
        .normalize()
        .multiplyScalar(side);
      const at = k
        .clone()
        .addScaledVector(new T.Vector3(0, -1, 0), cuffR - 0.1)
        .addScaledVector(outward, 0.6);
      parts.push(
        trim(
          "Cuff button " + side,
          tube([at, at.clone().add(new T.Vector3(0, -0.8, 0))], {
            sides: 14,
            steps: 3,
            radius: () => 0.55,
            roundEnd: 0.5,
          }),
        ),
      );
    }
  }
  // ---- Style details ------------------------------------------------------------------
  if (style === "hoodie" || style === "zip hoodie") {
    // Kangaroo pocket with slanted hand openings and rolled edges.
    // The pocket covers the lower belly: from the band to just under half the torso.
    const pTop = 0.47 * H + 0.2,
      pBot = f.hemZ + bandH + 0.2;
    const halfW = (zr: number) =>
      lerp(1.12, 0.62, smooth(pBot + 1.4, pTop, zr));
    if (style === "hoodie") parts.push(
      fabric(
        "Sewn kangaroo pocket",
        patch(
          hi ? 48 : 28,
          hi ? 20 : 12,
          (s, t) => {
            const zr = lerp(pBot, pTop, t);
            return { a: FRONT + (s - 0.5) * 2 * halfW(zr), zr };
          },
          (s, t) => {
            const edge = Math.min(s, 1 - s, t * 0.6, (1 - t) * 0.5);
            return (
              0.75 +
              0.3 * Math.exp(-((edge / 0.03) ** 2)) +
              0.25 * Math.sin(Math.PI * s) * Math.sin(Math.PI * t) +
              // Topstitching inset from the pocket edge.
              groove(edge - 0.075, 0.012, 0.14)
            );
          },
        ),
      ),
    );
    if (style === "hoodie") for (const s of [-1, 1]) {
      const welt = Array.from({ length: 8 }, (_, i) => {
        const zr = lerp(pBot + 1.3, pTop - 0.1, i / 7);
        return on(FRONT + s * halfW(zr), zr, 0.85);
      });
      parts.push(
        fabric(
          "Pocket welt " + s,
          tube(welt, {
            sides: 12,
            steps: 20,
            radius: () => 0.55,
            roundStart: 0.15,
            roundEnd: 0.15,
          }),
        ),
      );
    }
    // Hood: a thick folded volume around the back of the neck, kept clear of the head.
    const nz = l.neck;
    const raw = [
      [-5.6, -4.2, nz - 3.6],
      [-7.6, 0.4, nz - 1.3],
      [-6.3, 6.0, nz - 0.1],
      [0, 8.6, nz + 0.4],
      [6.3, 6.0, nz - 0.1],
      [7.6, 0.4, nz - 1.3],
      [5.6, -4.2, nz - 3.6],
    ].map(([x, y, z]) => new T.Vector3(x * f.sx, y, z));
    const hoodR = (t: number) => lerp(1.4, 2.7, Math.sin(Math.PI * t) ** 0.6);
    // Is a point inside the garment's base surface? (polar angle -> surface
    // parameter by a few fixed-point steps, since the section is a superellipse)
    const insideTop = (p: T.Vector3) => {
      const zr = p.z - l.waist,
        cy = f.core(zr)[2],
        polar = Math.atan2(p.y - cy, p.x);
      let a = polar;
      for (let k = 0; k < 4; k++) {
        const s = f.topPoint(a, zr);
        a += polar - Math.atan2(s.y - cy, s.x);
      }
      const s = f.topPoint(a, zr);
      return Math.hypot(p.x, p.y - cy) <= Math.hypot(s.x, s.y - cy) - 0.25;
    };
    raw.forEach((pt, i) => {
      const r = hoodR(i / (raw.length - 1));
      // Engine 8: seat the hood on the sloping shoulders. Lower each point
      // until the outer-lower quarter of the roll sinks into the garment, so
      // the hood never perches in the air beside the neck.
      const out = new T.Vector3(pt.x, pt.y - f.core(pt.z - l.waist)[2], 0).normalize();
      for (
        let k = 0;
        k < 30 &&
        !insideTop(
          pt
            .clone()
            .addScaledVector(out, r * 0.75)
            .add(new T.Vector3(0, 0, -0.78 * r * 0.6)),
        );
        k++
      )
        pt.z -= 0.2;
      // Both the hood roll and its opening rim (0.8 x, +1.4 z, 0.75 thick) clear the chin.
      const rimTop = () =>
        pt
          .clone()
          .multiply(new T.Vector3(0.8, 0.78, 1))
          .add(new T.Vector3(0, 0, 1.4 + 0.75));
      for (
        let k = 0;
        k < 40 &&
        (f.head.penetration(pt.clone().add(new T.Vector3(0, 0, r))) > -0.6 ||
          f.head.penetration(rimTop()) > -0.4);
        k++
      )
        pt.z -= 0.2;
    });
    // The hood folds away under a scarf (fit rule scarf-covers-hood).
    if (f.fit.hood) parts.push(
      fabric(
        "Folded hood",
        tube(raw, {
          sides: hi ? 32 : 20,
          steps: hi ? 48 : 28,
          up: new T.Vector3(0, 0, 1),
          aspect: () => 0.78,
          radius: (t, a) => hoodR(t) * (1 + 0.06 * Math.sin(a * 2 + t * 8)),
          roundStart: 0.12,
          roundEnd: 0.12,
        }),
      ),
    );
    const rim = raw.map((pt) =>
      pt
        .clone()
        .multiply(new T.Vector3(0.8, 0.78, 1))
        .add(new T.Vector3(0, 0, 1.4)),
    );
    if (f.fit.hood) parts.push(
      trim(
        "Hood opening rim",
        tube(rim, {
          sides: 12,
          steps: 32,
          radius: () => 0.75,
          roundStart: 0.1,
          roundEnd: 0.1,
        }),
      ),
    );
    for (const s of [-1, 1]) {
      const cord = [H - 1.8, H - 4, H - 6.5, H - 8.6].map((zr, i) =>
        on(FRONT + s * (0.28 - i * 0.012), zr, 0.25 + (i === 0 ? 0.3 : 0)),
      );
      parts.push(
        trim(
          "Supported drawstring " + s,
          tube(cord, {
            sides: 10,
            steps: 18,
            radius: () => 0.42,
            roundStart: 0.1,
          }),
        ),
      );
      // Metal eyelet where the cord leaves the hood channel.
      const eyeAt = on(FRONT + s * 0.28, H - 1.8, -0.15),
        eyeN = normalAt(FRONT + s * 0.28, H - 1.8);
      parts.push(
        trim(
          "Drawstring eyelet " + s,
          tube([eyeAt, eyeAt.clone().addScaledVector(eyeN, 0.55)], {
            sides: 16,
            steps: 3,
            radius: () => 0.72,
            roundEnd: 0.25,
          }),
        ),
      );
      const tip = cord[3];
      parts.push(
        trim(
          "Drawstring aglet " + s,
          tube(
            [
              tip.clone().add(new T.Vector3(0, -0.1, 0.4)),
              tip.clone().add(new T.Vector3(0, -0.15, -1.3)),
            ],
            {
              sides: 10,
              steps: 6,
              radius: () => 0.55,
              roundStart: 0.3,
              roundEnd: 0.4,
            },
          ),
        ),
      );
    }
  }
  const zipped =
    style === "jacket" || style === "bomber" || style === "vest" || style === "zip hoodie";
  if (zipped) {
    // Zipper tape with relief teeth, a pull tab and a stand collar
    // (the bomber has a rib collar instead).
    const zTop = H - 0.2;
    parts.push(
      part(
        "Zipper teeth",
        "Clothing",
        patch(
          6,
          hi ? 120 : 60,
          (s, t) => ({
            a: FRONT + (s - 0.5) * 0.055,
            zr: lerp(f.hemZ + 0.2, zTop, t),
          }),
          (s, t) =>
            0.05 +
            0.16 *
              Math.abs(Math.sin(lerp(f.hemZ, zTop, t) * 9)) *
              Math.sin(Math.PI * s) ** 0.5,
        ),
        "#a9a59a",
      ),
    );
    const collarR = (zr: number) => f.core(Math.min(zr, H))[0] + 1.75;
    const collar = slab({
      nu: hi ? 96 : 56,
      nv: 6,
      sample: (s, t) => {
        const a = FRONT + 0.2 + s * (Math.PI * 2 - 0.4);
        const want = l.neck + 3.4 - 0.8 * Math.cos(a - FRONT) ** 2;
        const limit = f.collarLimit(a, collarR(H) + 1, want);
        const z = lerp(l.neck - 1.4, limit, t);
        const r = collarR(H) + 0.5 * t;
        const ring = (k: number) =>
          new T.Vector3(
            Math.cos(a) * (r + k) * f.sx,
            cy(H) + Math.sin(a) * (r + k),
            z,
          );
        return { outer: ring(1.05 - 0.15 * t), inner: ring(-0.2) };
      },
    });
    if (style !== "bomber" && style !== "zip hoodie") parts.push(fabric("Stand collar", collar));
    else collar.dispose();
    const pullTop = on(FRONT, H - 2.4, 0.6);
    parts.push(
      part(
        "Zipper pull",
        "Clothing",
        tube(
          [
            pullTop,
            pullTop.clone().add(new T.Vector3(0, -0.6, -1.6)),
            pullTop.clone().add(new T.Vector3(0, -0.8, -3)),
          ],
          {
            sides: 10,
            steps: 8,
            up: new T.Vector3(0, -1, 0),
            radius: () => 0.42,
            aspect: () => 2.1,
            roundStart: 0.2,
            roundEnd: 0.3,
          },
        ),
        "#a9a59a",
      ),
    );
    // Slash pockets: a welted opening covered by a flap with a stitched rim.
    const pocketTop = Math.min(7.6, 0.42 * H);
    for (const s of [-1, 1]) {
      parts.push(
        fabric(
          "Slash pocket flap " + s,
          patch(
            hi ? 10 : 6,
            hi ? 24 : 16,
            (u, t) => {
              const zr = lerp(f.hemZ + bandH + 0.6, pocketTop, t);
              return {
                a: FRONT + s * (lerp(1.02, 0.7, t) + (u - 0.5) * 0.17),
                zr,
              };
            },
            (u) =>
              0.22 +
              0.38 * smooth(0, 0.25, u) * smooth(1, 0.75, u) +
              0.12 * Math.exp(-(((u - (s > 0 ? 0.15 : 0.85)) / 0.08) ** 2)),
          ),
        ),
      );
    }
  }
  const crew = ["t-shirt", "sweater", "long-sleeve tee", "tank top", "bomber"];
  if (crew.includes(style)) {
    // Ribbed crew neck (a lower scoop on the tank top, a chunky rib on the bomber).
    const thick = style === "sweater" || style === "bomber";
    const scoop = style === "tank top" ? 2.6 : 1.1;
    const ring = Array.from({ length: 33 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2;
      // The rib sits on the garment's own neckline so it can never float free.
      const dip = Math.sin(a) < 0 ? scoop * Math.sin(a) ** 4 : 0;
      const p = surf(a, H - 0.4 - dip);
      const out = new T.Vector3(p.x, p.y - cy(H), 0).normalize();
      return p
        .addScaledVector(out, thick ? 0.35 : 0.1)
        .setZ(l.neck - 0.3 - dip);
    });
    ring.pop();
    const closed = new T.CatmullRomCurve3(ring, true);
    parts.push(
      band(
        "Soft collar",
        tube(closed, {
          sides: thick ? 16 : 12,
          steps: hi ? 96 : 56,
          up: new T.Vector3(0, 0, 1),
          radius: (t, a) =>
            (thick ? 1.15 : 0.7) * (1 + (thick ? 0.08 * Math.cos(t * 160) : 0)),
        }),
        true,
      ),
    );
  }
  const folded = style === "shirt" || style === "polo" || style === "denim jacket";
  if (folded) {
    // Pointed collar over a short stand (shirt, polo knit collar, denim jacket).
    const big = style === "denim jacket" ? 1.15 : style === "polo" ? 0.85 : 1;
    for (const s of [-1, 1]) {
      const tip = { a: FRONT + s * 0.5 * big, zr: H - 5.6 * big };
      parts.push(
        fabric(
          "Folded collar " + s,
          patch(
            hi ? 16 : 10,
            hi ? 12 : 8,
            (u, t) => {
              const edge = {
                a: FRONT + s * lerp(0.12, 1.25, u),
                zr: H - 0.1 - 1.2 * u * u,
              };
              return {
                a: lerp(edge.a, tip.a, t),
                zr: lerp(edge.zr, tip.zr, t * (1 - 0.3 * u)),
              };
            },
            (u, t) => 1.0 - 0.35 * t,
            -0.4,
          ),
        ),
      );
    }
    // Button placket: full length on the shirt and denim jacket, a short
    // two-button placket on the polo.
    const plBot = style === "polo" ? H - 8 : style === "denim jacket" ? f.hemZ + 0.4 : 1.5;
    const nBtn = style === "polo" ? 2 : style === "denim jacket" ? 5 : 4;
    const btnLo = style === "polo" ? H - 7 : style === "denim jacket" ? f.hemZ + 1.6 : 4.2;
    parts.push(
      fabric(
        "Front placket",
        patch(
          6,
          40,
          (s, t) => ({
            a: FRONT + 0.02 + (s - 0.5) * (style === "denim jacket" ? 0.16 : 0.12),
            zr: lerp(plBot, H - 3.4, t),
          }),
          (s) => 0.32 * Math.sin(Math.PI * s) ** 0.3,
        ),
      ),
    );
    for (let i = 0; i < nBtn; i++) {
      const zr = lerp(btnLo, H - 4.4, i / (nBtn - 1)),
        b0 = on(FRONT + 0.02, zr, -0.2),
        b1 = on(FRONT + 0.02, zr, 0.75);
      parts.push(
        trim(
          "Button " + i,
          tube([b0, b1], {
            sides: 16,
            steps: 3,
            radius: () => 0.62,
            roundEnd: 0.35,
          }),
        ),
      );
    }
  }
  if (style === "turtleneck") {
    // A tall knitted neck folded over once: a ribbed tube hugging the neck,
    // kept clear of the chin, with the fold as a thicker roll on top.
    const neckR = f.core(H)[0] + 0.9;
    const tube0 = slab({
      nu: hi ? 112 : 64,
      nv: 8,
      wrapU: true,
      sample: (s, t) => {
        const a = s * Math.PI * 2;
        const want = l.neck + 3.0 - 0.6 * Math.cos(a - FRONT) ** 2;
        const limit = f.collarLimit(a, neckR + 1.2, want);
        const z = lerp(l.neck - 1.6, limit, t);
        const rib = 0.1 * Math.cos(a * 36);
        const ring = (k: number) =>
          new T.Vector3(Math.cos(a) * (neckR + k) * f.sx, cy(H) + Math.sin(a) * (neckR + k), z);
        return { outer: ring(1.1 + rib + 0.35 * Math.sin(Math.PI * t) ** 2), inner: ring(-0.3) };
      },
    });
    parts.push(band("Turtleneck", tube0, true));
  }
  if (style === "peacoat") {
    // Wide notched lapels over a double-breasted front.
    for (const s of [-1, 1]) {
      parts.push(
        fabric(
          "Folded collar " + s,
          patch(
            hi ? 18 : 10,
            hi ? 14 : 8,
            (u, t) => {
              const edge = { a: FRONT + s * lerp(0.1, 1.3, u), zr: H - 0.2 - 1.3 * u * u };
              const tip = { a: FRONT + s * (0.28 + 0.5 * u), zr: H - 10.5 + 3.2 * u };
              return { a: lerp(edge.a, tip.a, t), zr: lerp(edge.zr, tip.zr, t) };
            },
            (u, t) => 0.95 - 0.3 * t + 0.25 * Math.exp(-(((u - 0.55) / 0.06) ** 2)) * t,
            -0.4,
          ),
        ),
      );
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const a = FRONT + s * 0.34,
          zr = lerp(2.2, H - 11.5, i / 2),
          b0 = on(a, zr, -0.2),
          b1 = on(a, zr, 0.8);
        parts.push(
          trim(
            "Button " + (s > 0 ? "r" : "l") + i,
            tube([b0, b1], { sides: 16, steps: 3, radius: () => 0.7, roundEnd: 0.35 }),
          ),
        );
      }
    // Flapped hip pockets.
    for (const s of [-1, 1])
      parts.push(
        fabric(
          "Slash pocket flap " + s,
          patch(
            hi ? 10 : 6,
            hi ? 14 : 8,
            (u, t) => ({ a: FRONT + s * (0.95 + (u - 0.5) * 0.5), zr: lerp(2.0, 3.4, t) }),
            (u) => 0.35 + 0.3 * smooth(0, 0.2, u) * smooth(1, 0.8, u),
          ),
        ),
      );
  }
  if (style === "puff blouse") {
    // Rounded Peter Pan collar and three tiny buttons.
    for (const s of [-1, 1])
      parts.push(
        trim(
          "Folded collar " + s,
          patch(
            hi ? 18 : 10,
            hi ? 10 : 6,
            (u, t) => {
              const a = FRONT + s * lerp(0.08, 1.45, u);
              // A round lobe: deepest at the front, tapering towards the back.
              const depth = 3.2 * Math.sin(Math.PI * Math.min(1, u * 1.2)) ** 0.6 * (1 - 0.6 * u);
              return { a, zr: H - 0.2 - depth * t };
            },
            (u, t) => 0.8 - 0.25 * t,
            -0.4,
          ),
        ),
      );
    for (let i = 0; i < 3; i++) {
      const zr = lerp(H - 4.2, H - 11, i / 2),
        b0 = on(FRONT, zr, -0.2),
        b1 = on(FRONT, zr, 0.65);
      parts.push(
        trim("Button " + i, tube([b0, b1], { sides: 14, steps: 3, radius: () => 0.5, roundEnd: 0.35 })),
      );
    }
  }
  if (style === "shirt") {
    parts.push(
      fabric(
        "Breast pocket",
        patch(
          10,
          10,
          (s, t) => ({
            a: FRONT - 0.55 + (s - 0.5) * 0.38,
            zr: lerp(H - 10.2, H - 6.6, t),
          }),
          (s, t) =>
            0.38 +
            0.15 * Math.exp(-(((1 - t) / 0.08) ** 2)) +
            groove(Math.min(s, 1 - s, t) - 0.12, 0.025, 0.1),
        ),
      ),
    );
    // Pocket flap with a button.
    parts.push(
      fabric(
        "Breast pocket flap",
        patch(
          10,
          6,
          (s, t) => ({
            a: FRONT - 0.55 + (s - 0.5) * 0.4,
            zr: lerp(H - 7.4 + 0.5 * Math.sin(Math.PI * s), H - 6.4, t),
          }),
          () => 0.7,
        ),
      ),
    );
    const fb0 = on(FRONT - 0.55, H - 7.1, 0.3),
      fb1 = on(FRONT - 0.55, H - 7.1, 1.05);
    parts.push(
      trim(
        "Pocket button",
        tube([fb0, fb1], { sides: 14, steps: 3, radius: () => 0.45, roundEnd: 0.35 }),
      ),
    );
  }
  if (style === "t-shirt" || style === "long-sleeve tee") {
    // Small patch chest pocket with a stitched rim.
    parts.push(
      fabric(
        "Chest pocket",
        patch(
          10,
          10,
          (s, t) => ({
            a: FRONT - 0.5 + (s - 0.5) * 0.34,
            zr: lerp(H - 9.4, H - 6.4, t),
          }),
          (s, t) =>
            0.3 +
            0.12 * Math.exp(-(((1 - t) / 0.08) ** 2)) +
            groove(Math.min(s, 1 - s, t) - 0.12, 0.025, 0.08),
        ),
      ),
    );
  }
  if (style === "jacket" || style === "vest") {
    // Zip garage at the collar and a stitched chest logo patch.
    const g0 = on(FRONT, H - 0.9, 0.2);
    parts.push(
      fabric(
        "Zip garage",
        tube([g0.clone().add(new T.Vector3(0, 0, -0.9)), g0.clone().add(new T.Vector3(0, 0, 0.9))], {
          sides: 12,
          steps: 4,
          up: new T.Vector3(0, -1, 0),
          radius: () => 0.55,
          aspect: () => 1.6,
          roundStart: 0.4,
          roundEnd: 0.4,
        }),
      ),
    );
    parts.push(
      trim(
        "Chest logo patch",
        patch(
          8,
          6,
          (s, t) => ({
            a: FRONT - 0.62 + (s - 0.5) * 0.24,
            zr: lerp(H - 9.6, H - 8.4, t),
          }),
          (s, t) => 0.32 * Math.min(1, 6 * Math.min(s, 1 - s, t, 1 - t)) + 0.05,
          -0.5,
        ),
      ),
    );
  }
  // ---- Engine 6 garments -------------------------------------------------------------
  const button = (name: string, a: number, zr: number, r = 0.6, inset = -0.2) => {
    const b0 = on(a, zr, inset),
      b1 = on(a, zr, inset + 0.95);
    return trim(
      name,
      tube([b0, b1], { sides: 16, steps: 3, radius: () => r, roundEnd: 0.35 }),
    );
  };
  if (style === "cardigan") {
    // Open V front showing the tee underneath, a ribbed button band and pockets.
    const vZ = H - 8.5;
    const halfV = (zr: number) => 0.62 * smooth(vZ, H, zr) ** 0.8;
    parts.push(
      trim(
        "Inner tee",
        patch(
          hi ? 16 : 10,
          hi ? 20 : 12,
          (s, t) => {
            const zr = lerp(vZ - 0.3, H - 0.2, t);
            return { a: FRONT + (s - 0.5) * 2 * halfV(zr), zr };
          },
          () => 0.12,
        ),
      ),
    );
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 14 }, (_, i) => {
        const zr = lerp(H - 0.3, f.hemZ + 0.4, i / 13);
        return on(FRONT + s * (zr > vZ ? halfV(zr) : 0.0) + s * 0.07, zr, 0.15);
      });
      parts.push(
        fabric(
          "Button band " + s,
          tube(pts, {
            sides: 10,
            steps: hi ? 60 : 36,
            radius: () => 0.5,
            aspect: () => 0.55,
            roundStart: 0.3,
            roundEnd: 0.3,
          }),
        ),
      );
    }
    for (let i = 0; i < 4; i++)
      parts.push(
        button("Cardigan button " + i, FRONT - 0.07, lerp(f.hemZ + 4, vZ - 0.4, i / 3), 0.5),
      );
    for (const s of [-1, 1])
      parts.push(
        fabric(
          "Cardigan pocket " + s,
          patch(
            10,
            10,
            (u, t) => ({
              a: FRONT + s * (0.62 + (u - 0.5) * 0.42),
              zr: lerp(f.hemZ + bandH + 0.4, f.hemZ + bandH + 3.6, t),
            }),
            (u, t) =>
              0.35 +
              0.15 * Math.exp(-(((1 - t) / 0.1) ** 2)) +
              groove(Math.min(u, 1 - u, t) - 0.1, 0.025, 0.08),
          ),
        ),
      );
  }
  if (style === "denim jacket") {
    // Two flap chest pockets with buttons, side welts and waistband tabs.
    for (const s of [-1, 1]) {
      const cA = FRONT + s * 0.6;
      parts.push(
        fabric(
          "Chest pocket " + s,
          patch(
            10,
            10,
            (u, t) => ({ a: cA + (u - 0.5) * 0.4, zr: lerp(H - 10.4, H - 7.4, t) }),
            (u, t) => 0.3 + groove(Math.min(u, 1 - u, t) - 0.1, 0.025, 0.09),
          ),
        ),
      );
      parts.push(
        fabric(
          "Pocket flap " + s,
          patch(
            10,
            6,
            (u, t) => ({
              a: cA + (u - 0.5) * 0.44,
              zr: lerp(H - 7.9 - 0.7 * Math.sin(Math.PI * u), H - 6.6, t),
            }),
            (u, t) => 0.65 + groove(Math.min(u, 1 - u) - 0.08, 0.02, 0.08),
          ),
        ),
      );
      parts.push(button("Flap button " + s, cA, H - 8.1, 0.48));
      parts.push(button("Waist tab button " + s, FRONT + s * 1.2, f.hemZ + 1.4, 0.5, -1.1));
    }
  }
  if (style === "bomber") {
    // Utility zip pocket on the left upper sleeve.
    const curve = armCurve(f, -1);
    const pPts = [0.2, 0.32].map((t) => {
      const k = curve.getPointAt(t);
      return k.add(new T.Vector3(0, -f.arm(-1).sleeveR + 0.15, 0));
    });
    parts.push(
      fabric(
        "Sleeve pocket",
        tube(pPts, {
          sides: 12,
          steps: 6,
          up: new T.Vector3(0, -1, 0),
          radius: () => 1.1,
          aspect: () => 0.35,
          roundStart: 0.3,
          roundEnd: 0.3,
        }),
      ),
    );
  }
  return parts;
}
