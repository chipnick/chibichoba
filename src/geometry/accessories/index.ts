import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, Quality, Part } from "../primitives/solids";
import { slab, tube, lerp, smooth, hash } from "../primitives/surface";
import { headPoint } from "../head";
import { eyeZ, headFrame, placeHead } from "../anatomy/head";
import { Fit, resolveFit, glassesMetrics, fitInHeadSpace } from "../fit";
import { faceLandmarks } from "../face";
/**
 * Accessories fitted to the real head surface (engine 4).
 *  - Glasses: rims sit a fixed clearance in front of the actual eye relief,
 *    temples run along an offset of the head and tuck under the hair.
 *  - Beanie: an offset shell of the head over the hair that the fit context
 *    has compressed, with a ribbed turn-up cuff and a pom-pom.
 *  - Beard: a conformal sheet over the jaw that stays below the mouth.
 */
export function generateAccessories({
  config: c,
  z,
  q,
  fit = resolveFit(c),
}: {
  config: CharacterConfig;
  z: number;
  q: Quality;
  fit?: Fit;
}) {
  // Built in head design space and placed with the rest of the head group.
  return placeHead(accessoriesDesign(c, 0, q, fitInHeadSpace(fit, z)), z);
}
function accessoriesDesign(
  c: CharacterConfig,
  z: number,
  q: Quality,
  fit: Fit,
) {
  const style =
    c.accessories.style === "none" && c.accessories.glasses
      ? "round glasses"
      : c.accessories.style;
  const parts: Part[] = [];
  const hi = q === "export";
  const head = headFrame(c.head, z, 1);
  const marks = faceLandmarks(c);
  if (style === "none") return parts;
  if (style === "hat") {
    const knit = "#bb896f",
      cuffColor = "#c99b80";
    const crown = slab({
      nu: hi ? 160 : 96,
      nv: hi ? 40 : 24,
      wrapU: true,
      pole0: true,
      sample: (s, t) => {
        const th = s * Math.PI * 2 - Math.PI,
          end = fit.brimPhi(th) - 0.12,
          phi = t * end;
        // Knit ribs fade out toward the gathered crown; a soft slouch toward the back.
        const rib = 0.16 * Math.cos(th * 30) * smooth(0.25, 0.6, phi);
        const slouch =
          1.3 *
          Math.exp(-(((phi - 0.35) / 0.35) ** 2)) *
          (0.6 + 0.4 * -Math.cos(th));
        return {
          outer: head.offset(th, phi, fit.capOffset + 1.3 + rib + slouch),
          inner: head.offset(th, phi, fit.capOffset - 0.5),
        };
      },
    });
    parts.push(part("Soft beanie crown", "Accessories", crown, knit));
    const cuff = slab({
      nu: hi ? 192 : 112,
      nv: 10,
      wrapU: true,
      sample: (s, t) => {
        const th = s * Math.PI * 2 - Math.PI,
          b = fit.brimPhi(th),
          phi = lerp(b, b - 0.36, t);
        const rib = 0.17 * Math.cos(th * 40),
          roll = 0.5 * Math.sin(Math.PI * t) ** 0.6;
        return {
          outer: head.offset(th, phi, fit.capOffset + 2.3 + rib + roll),
          inner: head.offset(th, phi, fit.capOffset - 0.3),
        };
      },
    });
    parts.push(part("Turned hat brim", "Accessories", cuff, cuffColor));
    // Pom-pom: a lumpy yarn ball seated into the crown.
    const topP = head.offset(Math.PI, 0.12, fit.capOffset + 2.4);
    const pom = new T.IcosahedronGeometry(3.6, hi ? 5 : 3);
    const a = pom.attributes.position,
      v = new T.Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      const n = v.clone().normalize();
      const lumps =
        0.35 *
          Math.sin(n.x * 9 + 1) *
          Math.sin(n.y * 8) *
          Math.sin(n.z * 10 + 2) +
        0.12 * Math.sin(n.x * 23 + n.z * 19);
      v.copy(n.multiplyScalar(3.6 + lumps));
      a.setXYZ(i, v.x + topP.x, v.y + topP.y, v.z + topP.z + 1.6);
    }
    pom.deleteAttribute("uv");
    pom.computeVertexNormals();
    parts.push(part("Beanie pom-pom", "Accessories", pom, cuffColor));
    return parts;
  }
  if (style === "cap") {
    // Six-panel baseball cap: a smooth crown over the compressed hair with
    // stitched panel seams, a top button and a curved front brim.
    // Engine 8 (kit phase 7): hair under headwear is compressed down to 0.14
    // rad above the brim line and swells back below it. The cap's edge and
    // brim root sit inside the compressed zone (they were in the swelling
    // zone, so hair showed between crown and brim and over the brim), and
    // the crown covers the compressed-hair envelope (capOffset + 1.1) with
    // margin, seams included.
    const capColor = c.clothing.secondaryColor;
    const CAP_EDGE = 0.18;
    const crown = slab({
      nu: hi ? 160 : 96,
      nv: hi ? 36 : 22,
      wrapU: true,
      pole0: true,
      sample: (s, t) => {
        const th = s * Math.PI * 2 - Math.PI,
          end = fit.brimPhi(th) - CAP_EDGE,
          phi = t * end;
        let seam = 0;
        for (let k = 0; k < 6; k++) {
          const d = Math.atan2(
            Math.sin(th - (k * Math.PI) / 3),
            Math.cos(th - (k * Math.PI) / 3),
          );
          seam -= 0.25 * Math.exp(-((d / 0.035) ** 2));
        }
        seam *= smooth(0.08, 0.3, phi);
        // Structured front panels stand a little proud.
        const front = 0.5 * Math.max(0, Math.cos(th)) ** 2 * smooth(0.2, 0.7, phi);
        return {
          outer: head.offset(th, phi, fit.capOffset + 1.5 + seam + front),
          inner: head.offset(th, phi, fit.capOffset - 0.5),
        };
      },
    });
    parts.push({ ...part("Cap crown", "Accessories", crown, capColor), materialSlot: "trim" });
    const btn = new T.SphereGeometry(1.25, hi ? 20 : 12, hi ? 12 : 8);
    btn.scale(1, 1, 0.55);
    const top = head.offset(0, 0.0, fit.capOffset + 1.5);
    btn.translate(top.x, top.y, top.z + 0.25);
    parts.push({ ...part("Cap button", "Accessories", btn, capColor), materialSlot: "trim" });
    // Brim: rooted inside the crown edge, reaching forward and curving down at the sides.
    const span = 1.0;
    const brim = slab({
      nu: hi ? 48 : 28,
      nv: hi ? 16 : 10,
      sample: (s, t) => {
        const th = lerp(-span, span, s),
          b = fit.brimPhi(th) - CAP_EDGE + 0.02;
        const root = head.offset(th, b, fit.capOffset - 0.3);
        const dir = new T.Vector3(root.x, root.y, 0).normalize();
        const len = 1 + 15.5 * Math.max(0, 1 - (th / span) ** 2) ** 0.85;
        const curl = 0.9 * (th / span) ** 2;
        const p = root
          .clone()
          .addScaledVector(dir, len * t)
          .add(new T.Vector3(0, 0, -(1.4 + 2 * curl) * t * t - 1.0 * t));
        const half = 0.7 * (1 - 0.3 * t);
        return {
          outer: p.clone().add(new T.Vector3(0, 0, half)),
          inner: p.clone().add(new T.Vector3(0, 0, -half)),
        };
      },
    });
    parts.push({ ...part("Cap brim", "Accessories", brim, capColor), materialSlot: "trim" });
    return parts;
  }
  if (style === "bucket hat" || style === "beret") {
    // Engine 8 catalog expansion. Like the cap, both end where hair under
    // headwear is still compressed (0.18 rad above the brim line) and cover
    // the compressed-hair envelope (capOffset + 1.1) with margin.
    const color = c.clothing.secondaryColor;
    const EDGE = 0.18;
    const bucket = style === "bucket hat";
    // The beret leans to the character's left and puffs out over its band.
    const lean = (th: number) => Math.max(0, Math.cos(th - Math.PI / 2 - 0.3));
    const crown = slab({
      nu: hi ? 160 : 96,
      nv: hi ? 36 : 22,
      wrapU: true,
      pole0: true,
      sample: (s, t) => {
        const th = s * Math.PI * 2 - Math.PI,
          end = fit.brimPhi(th) - EDGE - (bucket ? 0 : 0.1),
          phi = t * end;
        const puff = bucket
          ? // A flat top over fuller sides, and a stitched band.
            0.8 * smooth(0.25, 0.8, t) - 0.25 * Math.exp(-(((t - 0.72) / 0.03) ** 2))
          : // A soft cushion, deepest towards the lean.
            (2.2 + 1.8 * lean(th)) * Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.7;
        return {
          outer: head.offset(th, phi, fit.capOffset + 1.5 + puff),
          inner: head.offset(th, phi, fit.capOffset - 0.5),
        };
      },
    });
    parts.push({ ...part(bucket ? "Bucket hat crown" : "Beret crown", "Accessories", crown, color), materialSlot: "trim" });
    if (bucket) {
      // A brim all round, sloping down and out over the hair below the edge.
      const brim = slab({
        nu: hi ? 160 : 96,
        nv: hi ? 12 : 8,
        wrapU: true,
        sample: (s, t) => {
          const th = s * Math.PI * 2 - Math.PI,
            b = fit.brimPhi(th) - EDGE + 0.02;
          const root = head.offset(th, b, fit.capOffset - 0.3);
          const dir = new T.Vector3(root.x, root.y, 0).normalize();
          const p = root
            .clone()
            .addScaledVector(dir, (1 + 4.2 * t) * 1)
            .add(new T.Vector3(0, 0, -2.4 * t - 0.6 * t * t));
          const half = 0.6 * (1 - 0.15 * t);
          return {
            outer: p.clone().add(new T.Vector3(0, 0, half)),
            inner: p.clone().add(new T.Vector3(0, 0, -half)),
          };
        },
      });
      parts.push({ ...part("Bucket hat brim", "Accessories", brim, color), materialSlot: "trim" });
    } else {
      // Narrow band at the edge and a little stalk on top.
      const band = slab({
        nu: hi ? 160 : 96,
        nv: 6,
        wrapU: true,
        sample: (s, t) => {
          const th = s * Math.PI * 2 - Math.PI,
            e = fit.brimPhi(th) - EDGE,
            phi = lerp(e - 0.14, e, t);
          return {
            outer: head.offset(th, phi, fit.capOffset + 1.6),
            inner: head.offset(th, phi, fit.capOffset - 0.5),
          };
        },
      });
      parts.push({ ...part("Beret band", "Accessories", band, color), materialSlot: "trim" });
      const top = head.offset(Math.PI / 2 + 0.3, 0.12, fit.capOffset + 1.5 + 2.6);
      const stalk = tube([top.clone().add(new T.Vector3(0, 0, -0.8)), top.clone().add(new T.Vector3(0.3, 0, 1.6))], {
        sides: 12,
        steps: 4,
        radius: () => 0.55,
        roundEnd: 0.4,
      });
      parts.push({ ...part("Beret stalk", "Accessories", stalk, color), materialSlot: "trim" });
    }
    return parts;
  }
  if (style === "beard") {
    const mouthBottom = head.phiAtZ(z + marks.mouth - 2.2);
    const narrowMouth = fit.moustache;
    const top = (th: number) =>
      lerp(mouthBottom, 1.64, smooth(0.32, 1.3, Math.abs(th)));
    const beard = slab({
      nu: hi ? 120 : 64,
      nv: hi ? 26 : 14,
      sample: (s, t) => {
        const th = lerp(-1.95, 1.95, s),
          phi = lerp(top(th), 2.88, t);
        const edge = Math.min(
          smooth(0, 0.22, t),
          smooth(0, 0.06, s),
          smooth(0, 0.06, 1 - s),
        );
        const strands =
          0.22 * Math.cos(th * 46 + phi * 3) * smooth(0.1, 0.4, t);
        const chin =
          0.6 *
          Math.exp(-(((phi - 2.55) / 0.25) ** 2)) *
          Math.exp(-((th / 0.6) ** 2));
        return {
          outer: head.offset(th, phi, (1.35 + strands + chin) * edge - 0.15),
          inner: head.offset(th, phi, -0.7),
        };
      },
    });
    parts.push({
      ...part("Sculpted short beard", "Accessories", beard, c.hair.color),
      materialSlot: "hair",
    });
    if (narrowMouth) {
      const m0 = head.phiAtZ(z + marks.nose - 1.2),
        m1 = head.phiAtZ(z + marks.mouth + 0.9);
      const stache = slab({
        nu: 24,
        nv: 5,
        sample: (s, t) => {
          const th = lerp(-0.34, 0.34, s),
            droop = (0.1 * Math.abs(th)) / 0.34,
            phi = lerp(m0, m1, t) + droop;
          const edge = Math.min(smooth(0, 0.2, s), smooth(0, 0.2, 1 - s));
          return {
            outer: head.offset(th, phi, 1.15 * edge + 0.05),
            inner: head.offset(th, phi, -0.6),
          };
        },
      });
      parts.push({
        ...part("Beard moustache", "Accessories", stache, c.hair.color),
        materialSlot: "hair",
      });
    }
    return parts;
  }
  // ---- Glasses -------------------------------------------------------------------
  const g = glassesMetrics(c),
    sun = style === "sunglasses",
    frameColor = g.round ? "#b39463" : sun ? "#2f2a28" : "#4a403a";
  const ez = eyeZ(c.face);
  // Rim plane: clear the most forward point of face + eye relief under the rim.
  let plane = Infinity;
  for (const s of [-1, 1])
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2,
        x = (s * c.face.eyeSpacing) / 2 + Math.cos(a) * g.rimX,
        zz = ez + Math.sin(a) * g.rimZ;
      plane = Math.min(plane, headPoint(c.head, x, zz, 1));
    }
  // The bridge crosses the centre of the face, which is its most forward point.
  for (const dz of [0, 0.5, 1])
    plane = Math.min(
      plane,
      headPoint(c.head, 0, ez + dz * g.rimZ * 0.6, 1) + 0.4,
    );
  const eyeRelief =
    Math.min(
      ...[-1, 1].map((s) =>
        headPoint(c.head, (s * c.face.eyeSpacing) / 2, ez, 1),
      ),
    ) - 1.9;
  let y = Math.min(plane - 1.3, eyeRelief - 1.0);
  const rimPoint = (s: number, a: number) => {
    const ca = Math.cos(a),
      sa = Math.sin(a),
      p = g.round ? 1 : 0.42;
    const x =
        (s * c.face.eyeSpacing) / 2 +
        Math.sign(ca) * Math.abs(ca) ** p * g.rimX,
      zz =
        ez +
        Math.sign(sa) *
          Math.abs(sa) ** p *
          g.rimZ *
          (sa < 0 && !g.round ? 0.92 : 1);
    // Rims wrap gently with the face.
    return new T.Vector3(
      x,
      y + 0.03 * (x - (s * c.face.eyeSpacing) / 2) ** 2 * 0.25,
      z + zz,
    );
  };
  // Verify against the exact head surface and step the frame forward until
  // every rim point keeps wire + 0.6 mm of air in front of the skin.
  for (let pass = 0; pass < 6; pass++) {
    let worst = -Infinity;
    for (const s of [-1, 1])
      for (let i = 0; i < 48; i++)
        worst = Math.max(
          worst,
          head.penetration(rimPoint(s, (i / 48) * Math.PI * 2)),
        );
    const need = worst + g.wire * 1.35 + 0.6;
    if (need <= 0) break;
    y -= need;
  }
  for (const s of [-1, 1]) {
    const ring = Array.from({ length: 40 }, (_, i) =>
      rimPoint(s, (i / 40) * Math.PI * 2),
    );
    parts.push(
      part(
        "Glasses rim " + s,
        "Accessories",
        tube(new T.CatmullRomCurve3(ring, true), {
          sides: 12,
          steps: hi ? 96 : 56,
          up: new T.Vector3(0, -1, 0),
          radius: () => g.wire,
          aspect: () => (g.round ? 1 : 1.35),
        }),
        frameColor,
      ),
    );
    // Temple: hinge, then along an offset of the head, tucked under the hair.
    const hinge = rimPoint(s, s > 0 ? 0.25 : Math.PI - 0.25);
    const phi = head.phiAtZ(hinge.z + 0.4);
    const thH = Math.atan2(hinge.x, -hinge.y);
    const path = [
      hinge,
      hinge.clone().add(new T.Vector3(s * 1.1, 1.0, 0.2)),
      head.offset(thH + s * 0.32, phi, 1.1),
      head.offset(s * 1.35, phi + 0.02, 0.95),
      head.offset(s * 1.75, phi + 0.08, 0.6),
      head.offset(s * 1.95, phi + 0.22, -0.4),
    ];
    path.forEach((p, i) => {
      if (i > 0) head.clear(p, i === path.length - 1 ? -0.4 : 0.5 + g.wire);
    });
    parts.push(
      part(
        "Glasses temple " + s,
        "Accessories",
        tube(path, {
          sides: 10,
          steps: 36,
          up: new T.Vector3(0, 0, 1),
          radius: () => g.wire * 0.95,
          roundEnd: 0.05,
        }),
        frameColor,
      ),
    );
  }
  if (sun)
    // Tinted lenses filling the rims, in the rims' own plane.
    for (const s of [-1, 1]) {
      const centre = rimPoint(s, 0).lerp(rimPoint(s, Math.PI), 0.5);
      parts.push(
        part(
          "Sunglasses lens " + s,
          "Accessories",
          slab({
            nu: 40,
            nv: 4,
            wrapU: true,
            pole0: true,
            sample: (u, v) => {
              const p = centre.clone().lerp(rimPoint(s, u * Math.PI * 2), v * 0.98);
              return {
                outer: p.clone().add(new T.Vector3(0, -0.35, 0)),
                inner: p.clone().add(new T.Vector3(0, 0.35, 0)),
              };
            },
          }),
          "#2b3036",
        ),
      );
    }
  const inner = (s: number) => rimPoint(s, s > 0 ? Math.PI - 0.5 : 0.5);
  const l = inner(-1),
    r = inner(1);
  parts.push(
    part(
      "Glasses bridge",
      "Accessories",
      tube([l, new T.Vector3(0, y - 0.35, (l.z + r.z) / 2 + 0.9), r], {
        sides: 10,
        steps: 16,
        radius: () => g.wire * 0.95,
      }),
      frameColor,
    ),
  );
  void hash;
  return parts;
}
