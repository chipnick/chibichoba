import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { levels } from "../body/levels";
import { Fit, resolveFit } from "../fit";
import { headFrame } from "./head";
import { clamp, lerp, smooth } from "../primitives/surface";
/**
 * Shared body frame (engine 4).
 *
 * The torso core, every garment surface, the arm and leg paths and the hem /
 * waistband heights are derived here, once. Sleeves are posed from the actual
 * width of the selected top, hands hang clear of the actual hips, tops
 * overlap the actual waistband, and pocket hands end inside the actual pocket.
 * Coordinates: mm, Z up, front -Y; garment angle a: x = cos a, y = sin a,
 * so the centre front is a = -PI/2.
 */
type Row = number[];
/** Smooth 1-D interpolation through rows [z, ...values]. */
export function rows(data: Row[]) {
  const n = data.length;
  return (z: number) => {
    if (z <= data[0][0]) return data[0].slice(1);
    if (z >= data[n - 1][0]) return data[n - 1].slice(1);
    let i = 0;
    while (i < n - 2 && z > data[i + 1][0]) i++;
    const f = (z - data[i][0]) / (data[i + 1][0] - data[i][0]);
    const p0 = data[Math.max(0, i - 1)],
      p1 = data[i],
      p2 = data[i + 1],
      p3 = data[Math.min(n - 1, i + 2)];
    return p1.slice(1).map((_, k) => {
      const a = p0[k + 1],
        b = p1[k + 1],
        c = p2[k + 1],
        d = p3[k + 1];
      return (
        0.5 *
        (2 * b +
          (-a + c) * f +
          (2 * a - 5 * b + 4 * c - d) * f * f +
          (-a + 3 * b - 3 * c + d) * f * f * f)
      );
    });
  };
}
export const FRONT = -Math.PI / 2;
export type TopStyle = CharacterConfig["clothing"]["style"];
/** The five sculpted garment families; every top style is cut from one of them. */
export type TopBase = "hoodie" | "t-shirt" | "jacket" | "sweater" | "shirt";
/**
 * Top styles (engine 6). New garments reuse a family's cut (ease, hem, sleeve
 * path) and add their own collar, closure, sleeves and details in
 * clothing/index.ts.
 */
export const TOP_STYLES: Record<
  TopStyle,
  { base: TopBase; sleeves: "short" | "long" | "none" | "inner" }
> = {
  hoodie: { base: "hoodie", sleeves: "long" },
  "t-shirt": { base: "t-shirt", sleeves: "short" },
  jacket: { base: "jacket", sleeves: "long" },
  sweater: { base: "sweater", sleeves: "long" },
  shirt: { base: "shirt", sleeves: "long" },
  "long-sleeve tee": { base: "t-shirt", sleeves: "long" },
  polo: { base: "t-shirt", sleeves: "short" },
  "tank top": { base: "t-shirt", sleeves: "none" },
  cardigan: { base: "sweater", sleeves: "long" },
  bomber: { base: "jacket", sleeves: "long" },
  "denim jacket": { base: "jacket", sleeves: "long" },
  vest: { base: "jacket", sleeves: "inner" },
  // Engine 8 catalog expansion.
  turtleneck: { base: "sweater", sleeves: "long" },
  "zip hoodie": { base: "hoodie", sleeves: "long" },
  peacoat: { base: "jacket", sleeves: "long" },
  "puff blouse": { base: "t-shirt", sleeves: "short" },
};
/**
 * Ease budget (engine 6): the base amount of fabric, in mm, a garment may
 * stand off the body core on a ~92 mm figure. Every top is built from this
 * budget plus small, local shaping (blousing over the hem, shoulder room).
 * Earlier engines used 2.5-4.5 mm, which made heavy, "stuffed" figures.
 * Keep `blouse` + `shoulder` well under the base value.
 */
export const EASE_BUDGET = {
  "t-shirt": { base: 0.8, blouse: 0.3, shoulder: 0.1 },
  shirt: { base: 0.8, blouse: 0.6, shoulder: 0.1 },
  sweater: { base: 1.4, blouse: 0.35, shoulder: 0.15 },
  hoodie: { base: 1.8, blouse: 0.55, shoulder: 0.25 },
  jacket: { base: 2.3, blouse: 0.45, shoulder: 0.2 },
} as const;
/** Sleeve radius at the shoulder per style (mm); sleeves taper towards the cuff. */
export const SLEEVE_RADIUS = {
  "t-shirt": 3.35,
  shirt: 3.2,
  sweater: 3.55,
  hoodie: 3.75,
  jacket: 3.9,
} as const;
/** Ease of the trouser / shorts pelvis over the core. */
export const PELVIS_EASE = 0.9;
/** Ease (extra fabric over the core) per style, as a function of height above the waist. */
function topEase(style: TopBase, zr: number, H: number) {
  const b = EASE_BUDGET[style];
  const shoulder = b.shoulder * Math.exp(-(((zr - (H - 5)) / 2.2) ** 2));
  const neck = 0.35 * smooth(H - 4, H, zr);
  switch (style) {
    case "hoodie":
    case "jacket":
    case "sweater":
      // Fabric blouses a little over the ribbed band, then follows the body.
      return (
        b.base +
        b.blouse * Math.exp(-(((zr - 1.2) / 2.4) ** 2)) +
        shoulder -
        neck
      );
    case "t-shirt":
      return b.base + b.blouse * smooth(4, -2, zr) + shoulder - neck;
    case "shirt":
      // Tucked: a soft blouse above the belt.
      return (
        b.base +
        b.blouse * Math.exp(-(((zr - 4.2) / 1.8) ** 2)) +
        shoulder -
        neck
      );
  }
}
export function bodyFrame(c: CharacterConfig, fit: Fit = resolveFit(c)) {
  const l = levels(c),
    H = c.body.height,
    sx = c.body.torsoWidth / 20,
    sw = c.body.shoulderWidth / 2;
  // Slimmer, shallower core with a readable waist and chest (engine 6).
  // Engine 8 (measured on the reference statuette, scripts/blender/
  // measure_figure.py): narrow, sloping chibi shoulders. The old square
  // shoulder shelf (sw - 0.8 at H - 6) made the upper body ~3 mm wider per
  // side than the reference at 58-60 % of the standing height.
  const core = rows([
    [-8, 8.0 * sx, 5.3, 0.2],
    [-3.5, 9.2 * sx, 5.9, 0.4],
    [1, 8.4 * sx, 5.3, 0.2],
    [H * 0.45, 9.0 * sx, 5.7, 0],
    [H - 5.5, sw - 2.6, 5.4, 0.3],
    [H - 2.6, sw - 4.4, 4.7, 0.6],
    [H, 4.6, 4.0, 0.6],
  ]);
  const style = c.clothing.style,
    base = TOP_STYLES[style].base,
    sleeves = TOP_STYLES[style].sleeves;
  // Engine 8: untucked hems sit 1.4 mm higher, so the jacket hem is at 38 %
  // of the standing height like the reference (was 36.7 %).
  const hemZ = {
    hoodie: -2.2,
    jacket: -2.0,
    sweater: -2.0,
    "t-shirt": -1.4,
    shirt: 0.6,
  }[base];
  const pantsTop = 2.6;
  /** The top's base surface (before style details) at angle a, height zr above the waist. */
  /** Untucked tops must always clear the waistband, its loops and the belt. */
  const ease = (zr: number) => {
    const e = topEase(base, zr, H);
    // Waistband (pelvis ease + its 0.3 mm step) plus a 0.8 mm air gap. The
    // skirt starts its flare below the hem instead of pushing the top out.
    const clear = PELVIS_EASE + 0.3 + 0.8;
    return base === "shirt"
      ? e
      : Math.max(
          e,
          // A long, gentle transition: a short one read as a shelf / ring
          // around the hem on slim tops.
          lerp(e, clear, smooth(pantsTop + 7, pantsTop - 0.5, zr)),
        );
  };
  function topPoint(a: number, zr: number, extra = 0) {
    const [rx, ry, cy] = core(zr),
      e = ease(zr) + extra;
    const p = base === "jacket" || base === "shirt" ? 0.86 : 0.8;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    // Fronts are a little flatter than backs, like real garments.
    const back = sa > 0 ? 1.04 : 0.98;
    return new T.Vector3(
      Math.sign(ca) * Math.abs(ca) ** p * (rx + e),
      cy + Math.sign(sa) * Math.abs(sa) ** p * (ry + e * 0.85) * back,
      l.waist + zr,
    );
  }
  function topHalfWidth(zr: number) {
    const [rx] = core(zr);
    return rx + ease(zr) + 0.6;
  }
  /** Pants solid: half width at a height (for hand clearance). */
  function pantsHalfWidth(zr: number) {
    if (c.clothing.bottom === "skirt")
      return 9.6 * sx + 1.5 + Math.max(0, -zr) * 0.45;
    const pelvis = core(zr)[0] + PELVIS_EASE + 0.3;
    // Below the crotch the two trouser legs are the widest part.
    return zr < -3 ? Math.max(pelvis, legX + 5.9 * Math.sqrt(sx)) : pelvis;
  }
  const head = headFrame(c.head, l.headZ);
  // Arm paths are derived from the garment they must clear.
  function arm(side: -1 | 1) {
    // Engine 8: the joint sits low and in at the end of the sloping shoulder
    // (reference: the arm leaves the body at ~58 % of the standing height),
    // so the sleeve cap continues the slope instead of squaring it off.
    const shoulder = new T.Vector3(side * (sw - 3.6), 0.6, l.shoulder - 2.2);
    const armLen = c.body.armLength;
    const sleeveR =
      sleeves === "inner" ? SLEEVE_RADIUS.shirt - 0.2 : SLEEVE_RADIUS[base];
    if (fit.pocketPose) {
      // Elbows bent a little out and back; forearms run forward into the pockets.
      // Elbows hang close under the shoulder (engine 6): a pushed-back elbow
      // folded the thick sleeve into a ball when seen from the side.
      // Engine 8: jackets keep the elbow higher so the forearm runs down
      // and forward into the pocket, as on the reference statuette.
      const zE = l.shoulder - armLen * (base === "jacket" ? 0.5 : 0.58);
      const elbow = new T.Vector3(
        side * (topHalfWidth(zE - l.waist) + sleeveR * 0.45),
        1.7,
        zE,
      );
      // The wrist ends inside the pocket opening on the garment surface.
      const aP = FRONT + side * 0.86;
      const zP = base === "hoodie" ? 5.6 : 4.2;
      const surf = topPoint(aP, zP);
      const wrist = surf.clone().add(new T.Vector3(-side * 1.6, 1.6, 0));
      const mid = elbow
        .clone()
        .lerp(surf, 0.5)
        .add(new T.Vector3(side * 1.2, 0, 0.2));
      return {
        shoulder,
        elbow,
        wrist,
        mid,
        sleeveR,
        pocket: true,
        cuffAt: surf,
      };
    }
    const zE = l.shoulder - armLen * 0.5,
      zW = l.shoulder - armLen + 2.2;
    const clearW = Math.max(
      topHalfWidth(zW - l.waist),
      pantsHalfWidth(zW - l.waist - 3),
    );
    // Engine 7: a relaxed hang. The upper arm drops almost straight down
    // against the torso (no A-pose), the elbow sits slightly back and the
    // forearm swings a little forward so the hand rests beside the thigh.
    const elbow = new T.Vector3(
      side *
        Math.max(
          topHalfWidth(zE - l.waist) + sleeveR * 0.55,
          Math.abs(shoulder.x) + 1.2,
        ),
      1.9,
      zE,
    );
    const wrist = new T.Vector3(side * (clearW + 1.9), -1.0, zW);
    const mid = elbow
      .clone()
      .lerp(wrist, 0.5)
      .add(new T.Vector3(side * 0.15, -0.35, 0));
    return {
      shoulder,
      elbow,
      wrist,
      mid,
      sleeveR,
      pocket: false,
      cuffAt: wrist,
    };
  }
  const legX = 5.6 * sx;
  function leg(side: -1 | 1) {
    return {
      hip: new T.Vector3(side * legX, 0.2, l.waist - 4),
      knee: new T.Vector3(
        side * (legX - 0.15),
        0.2,
        l.floor + c.body.legLength * 0.5 + 2.5,
      ),
      // Engine 8: a slightly wider stance with the ankle over the back of
      // the foot, as on the reference.
      ankle: new T.Vector3(side * (legX + 0.8), 1.4, l.floor + 4.4),
    };
  }
  /** Highest a collar may rise at a garment angle without touching the chin. */
  function collarLimit(a: number, radius: number, wanted: number) {
    // Probe the whole collar thickness: the broad chibi jaw can hang over the outer edge.
    const probe = (z: number) =>
      Math.max(
        ...[radius - 1.2, radius, radius + 0.6].map((r) =>
          head.penetration(
            new T.Vector3(Math.cos(a) * r * sx, Math.sin(a) * r, z),
          ),
        ),
      );
    let z = wanted;
    for (let i = 0; i < 40 && probe(z) > -0.7; i++) z -= 0.25;
    return z;
  }
  return {
    c,
    l,
    H,
    sx,
    sw,
    fit,
    style,
    base,
    sleeves,
    core,
    hemZ,
    pantsTop,
    topPoint,
    topHalfWidth,
    pantsHalfWidth,
    arm,
    leg,
    legX,
    head,
    collarLimit,
  };
}
export type BodyFrame = ReturnType<typeof bodyFrame>;
export { clamp, lerp, smooth };
