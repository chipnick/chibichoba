import { CharacterConfig } from "../../types/config";
import { levels } from "../body/levels";
import { eyeZ, HEAD_SCALE } from "../anatomy/head";
import { activeFitRules, accessoryStyle, topAssets } from "../../assets/library";
/**
 * Resolved fit context (engine 4).
 *
 * Modular parts never guess where their neighbours are. The declarative fit
 * rules in `assets/library.ts` are evaluated once per character and turned
 * into concrete parameters handed to every generator, so that hair is
 * compressed under a beanie, fringes stop above glasses rims, hands go into
 * pockets, shirts tuck under a belt and boot shafts hide under trousers.
 * Adaptations are automatic variants, never new customer sliders.
 */
export type Fit = {
  hat: boolean;
  /** Hair outer offset (head design mm above the scalp) allowed under the beanie. */
  capOffset: number;
  /** Polar angle of the beanie cuff's lower edge per azimuth. */
  brimPhi: (theta: number) => number;
  glasses: boolean;
  /** Fringe tips must end above this world height (glasses rim + clearance). */
  fringeFloorZ?: number;
  beard: boolean;
  moustache: boolean;
  lowPonytail: boolean;
  /** Buns / twin tails normally tied on the crown move below the beanie cuff. */
  lowTies: boolean;
  pocketPose: boolean;
  tuckedTop: boolean;
  hood: boolean;
  rules: string[];
  notes: string[];
};
export function glassesMetrics(c: CharacterConfig) {
  const round = accessoryStyle(c) === "round glasses";
  const rimX = c.face.eyeSize * (round ? 1.18 : 1.42) + 1.1,
    rimZ = c.face.eyeSize * (round ? 1.18 : 1.08) + 1.1;
  return { round, rimX, rimZ, wire: round ? 0.55 : 0.75 };
}
/** The fit context expressed in head design space (head centre at the origin, unscaled). */
export function fitInHeadSpace(fit: Fit, headZ: number): Fit {
  return {
    ...fit,
    fringeFloorZ:
      fit.fringeFloorZ === undefined
        ? undefined
        : (fit.fringeFloorZ - headZ) / HEAD_SCALE,
  };
}
export function resolveFit(c: CharacterConfig): Fit {
  const rules = activeFitRules(c),
    on = (id: string) => rules.some((r) => r.id === id);
  const style = accessoryStyle(c),
    l = levels(c);
  const glasses = style === "glasses" || style === "round glasses" || style === "sunglasses";
  return {
    hat: on("hat-compresses-hair"),
    capOffset: 1.9,
    brimPhi: (theta) => {
      const a = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)));
      return 1.02 + 0.3 * (1 - Math.cos(a)) + 0.06 * Math.sin(a) ** 2;
    },
    glasses,
    fringeFloorZ: on("glasses-trim-fringe")
      ? l.headZ + HEAD_SCALE * (eyeZ(c.face) + glassesMetrics(c).rimZ + 1.2)
      : undefined,
    beard: style === "beard",
    moustache: style === "beard" && !on("beard-clears-open-mouth"),
    lowPonytail: on("hat-lowers-ponytail"),
    lowTies: on("hat-lowers-high-ties"),
    pocketPose: on("hands-in-pockets"),
    tuckedTop: on("shirt-tucked-and-belted") || c.clothing.style === "shirt",
    hood: topAssets[c.clothing.style].tags.includes("hood") && !on("scarf-covers-hood"),
    rules: rules.map((r) => r.id),
    notes: rules.map((r) => r.note),
  };
}
