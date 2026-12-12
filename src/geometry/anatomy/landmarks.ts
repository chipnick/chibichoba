import * as T from "three";
import { CharacterConfig, defaults } from "../../types/config";
import { levels } from "../body/levels";
import { bodyFrame, BodyFrame, TOP_STYLES, TopBase } from "./body";
import { eyeZ, HEAD_SCALE } from "./head";
/**
 * Sockets and body landmarks of a configuration (engine 8), in mm, Z up,
 * front -Y. The Blender kit's mannequin (`assets/blender/mannequin.blend`)
 * carries the same points as empties; `src/tests/kit.test.ts` keeps the two
 * in step. Arm joints are given for both kit poses: "pocket" (jacket family,
 * hands in pockets) and "free" (every other top).
 */
export type Point = [number, number, number];
const round = (p: T.Vector3 | number[]): Point =>
  (Array.isArray(p) ? p : p.toArray()).map((x) => +x.toFixed(4)) as Point;
const withTop = (c: CharacterConfig, style: CharacterConfig["clothing"]["style"]) => {
  const next = structuredClone(c);
  next.clothing.style = style;
  return next;
};
export function sockets(c: CharacterConfig = defaults): Record<string, Point> {
  const l = levels(c);
  return {
    HEAD_SOCKET: [0, 0, l.neck],
    NECK_SOCKET: [0, 0, l.neck],
    HAIR_SOCKET: [0, 0, round([l.headZ])[0]],
    WAIST_SOCKET: [0, 0, l.waist],
    BASE_SOCKET: [0, 0, c.base.height],
  };
}
export function landmarks(c: CharacterConfig = defaults): Record<string, Point> {
  const l = levels(c),
    h = c.head;
  const pocket = bodyFrame(withTop(c, "jacket")),
    free = bodyFrame(withTop(c, "t-shirt"));
  const arms = (f: BodyFrame, pose: string) =>
    ([-1, 1] as const).flatMap((side) => {
      const a = f.arm(side),
        s = side < 0 ? "R" : "L"; // the figure's right is -X
      return [
        [`${pose}_shoulder_${s}`, round(a.shoulder)],
        [`${pose}_elbow_${s}`, round(a.elbow)],
        [`${pose}_wrist_${s}`, round(a.wrist)],
      ] as [string, Point][];
    });
  const legs = ([-1, 1] as const).flatMap((side) => {
    const g = pocket.leg(side),
      s = side < 0 ? "R" : "L";
    return [
      ["hip_" + s, round(g.hip)],
      ["knee_" + s, round(g.knee)],
      ["ankle_" + s, round(g.ankle)],
    ] as [string, Point][];
  });
  const hems = (["hoodie", "jacket", "sweater", "t-shirt", "shirt"] as TopBase[]).map((base) => {
    const style = (Object.keys(TOP_STYLES) as (keyof typeof TOP_STYLES)[]).find(
      (s) => TOP_STYLES[s].base === base,
    )!;
    return ["hem_" + base, round([0, 0, l.waist + bodyFrame(withTop(c, style)).hemZ])] as [string, Point];
  });
  return Object.fromEntries([
    ["floor", round([0, 0, l.floor])],
    ["waist", round([0, 0, l.waist])],
    ["pants_top", round([0, 0, l.waist + pocket.pantsTop])],
    ["shoulder_line", round([0, 0, l.shoulder])],
    ["neck", round([0, 0, l.neck])],
    ["chin", round([0, 0, l.headZ - (h.height / 2) * HEAD_SCALE])],
    ["eye_line", round([0, 0, l.headZ + eyeZ(c.face) * HEAD_SCALE])],
    ["crown", round([0, 0, l.headZ + (h.height / 2) * HEAD_SCALE])],
    ...hems,
    ...legs,
    ...arms(pocket, "pocket"),
    ...arms(free, "free"),
  ]);
}
