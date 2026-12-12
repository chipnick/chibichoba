import { CharacterConfig } from "../../types/config";
import { HEAD_SCALE } from "../anatomy/head";
/**
 * Vertical landmarks shared by every body, garment and attachment socket.
 *
 * Default proportions (engine 5, 92 mm overall with a 4.5 mm plinth):
 * legs (floor -> top hem) ~40 %, torso (hem -> collar) ~27 %, head with
 * hair ~32 % of the standing height, i.e. a figure about 3.2 heads tall.
 * The chin sits just above the neck line so the stand collar hides the neck.
 */
export function levels(c: CharacterConfig) {
  const floor = c.base.height,
    waist = floor + 5 + c.body.legLength,
    shoulder = waist + c.body.height - 4,
    neck = waist + c.body.height;
  return {
    floor,
    waist,
    shoulder,
    neck,
    headZ: neck + (c.head.height / 2) * HEAD_SCALE * 0.96 + 0.6,
  };
}
