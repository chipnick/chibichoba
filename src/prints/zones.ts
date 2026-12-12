import { CharacterConfig } from "../types/config";
import { levels } from "../geometry/body";
import type { PrintZoneId } from "./library";
export type PrintZone = {
  id: PrintZoneId;
  label: string;
  /** Projection direction (the decal is shot along it onto the garment). */
  dir: [number, number, number];
  /** Zone size in mm at a 20 mm torso. */
  size: [number, number];
  /** Centre: x offset (mm), height above the waist (mm). */
  at: [number, number];
  /** The garment needs to cover this zone. */
  note: string;
};
export const printZones: PrintZone[] = [
  { id: "torso-front", label: "Chest, front", dir: [0, 1, 0], size: [15, 14], at: [0, 9.5], note: "Front of the top" },
  { id: "torso-back", label: "Back", dir: [0, -1, 0], size: [15, 14], at: [0, 9.5], note: "Back of the top" },
  { id: "chest-badge", label: "Chest badge", dir: [0, 1, 0], size: [6, 6], at: [-4.2, 13.5], note: "Small badge on the left chest" },
  { id: "lower-back", label: "Lower back", dir: [0, -1, 0], size: [10, 5.5], at: [0, 3.5], note: "Strip above the waist, back" },
];
export const zoneById = new Map(printZones.map((z) => [z.id, z]));
/** Real zone size in mm for this figure (it widens with the torso). */
export function zoneSize(z: PrintZone, c: CharacterConfig): [number, number] {
  const k = c.body.torsoWidth / 20;
  return [+(z.size[0] * k).toFixed(2), z.size[1]];
}
/** Zone centre in model space (mm, Z up, front -Y). */
export function zoneCentre(z: PrintZone, c: CharacterConfig): [number, number] {
  const l = levels(c);
  return [z.at[0] * (c.body.torsoWidth / 20), l.waist + z.at[1]];
}
