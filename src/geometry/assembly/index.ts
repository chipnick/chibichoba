import * as T from "three";
import { CharacterConfig, parseConfig } from "../../types/config";
import { generateHead } from "../head";
import { generateFace } from "../face";
import { generateHair } from "../hair";
import {
  generateTorso,
  generateArms,
  generateHands,
  generateLegs,
  generateShoes,
  levels,
} from "../body";
import { generateClothing } from "../clothing";
import { generateBase, nameplateMetrics } from "../base";
import { generateAccessories } from "../accessories";
import { generateCarry } from "../accessories/carry";
import { generateGear, gearErrors } from "../gear";
import { generateCompanion, COMPANION_MIN_DIAMETER } from "../companion";
import { Part, Quality } from "../primitives/solids";
import { assetCompatibilityErrors } from "../../assets/registry";
import { hairAssets } from "../../assets/library";
export const ENGINE_VERSION = "5.0.0";
export function validateCompatibility(c: CharacterConfig) {
  const errors: string[] = [...assetCompatibilityErrors(c), ...gearErrors(c)];
  if (c.face.eyeSpacing / 2 + c.face.eyeSize > c.head.width / 2 - 1)
    errors.push("Eyes exceed the head width. Reduce eye spacing or size.");
  // A keychain has no plinth: nothing below depends on it.
  if (c.keychain.enabled) return errors;
  if (c.base.diameter < c.body.shoulderWidth + 12)
    errors.push("Base is too narrow for this shoulder width.");
  if (c.companion.kind !== "none" && c.base.diameter < COMPANION_MIN_DIAMETER)
    errors.push(
      `A companion needs a base of at least ${COMPANION_MIN_DIAMETER} mm. Choose the companion again to widen it.`,
    );
  if (c.base.text.trim()) {
    const text = nameplateMetrics(c.base);
    if (text.height < 2.6 || text.estimatedStroke < 0.4)
      errors.push(
        "Nameplate lettering is too small. Shorten the name or enlarge the base (2.6 mm letters, estimated 0.4 mm stroke minimum).",
      );
  }
  return errors;
}
export function generateCharacter(
  config: CharacterConfig,
  q: Quality = "preview",
) {
  const c = parseConfig(config),
    z = levels(c).headZ;
  const p = { config: c, q };
  return [
    ...generateHead({
      head: c.head,
      z,
      skin: c.face.skinColor,
      q,
      ears: hairAssets[c.hair.style].tags.includes("ears"),
    }),
    ...generateFace({ ...p, z }),
    ...generateHair({ ...p, z }),
    ...generateTorso(p),
    ...generateArms(p),
    ...generateHands(p),
    ...generateLegs(p),
    ...generateShoes(p),
    ...generateClothing(p),
    ...generateAccessories({ ...p, z }),
    ...generateCarry(p),
    ...generateGear({ config: c, q }),
    ...generateCompanion(c, q),
    // A keychain hangs from its crown loop: no plinth.
    ...(c.keychain.enabled ? [] : generateBase({ base: c.base, q })),
  ];
}
export function getAttachments(c: CharacterConfig) {
  const l = levels(c);
  return {
    HEAD_SOCKET: [0, 0, l.neck],
    NECK_SOCKET: [0, 0, l.neck],
    HAIR_SOCKET: [0, 0, l.headZ],
    WAIST_SOCKET: [0, 0, l.waist],
    BASE_SOCKET: [0, 0, c.base.height],
  };
}
export function bounds(parts: Part[]) {
  const box = new T.Box3();
  for (const p of parts) {
    if (p.operation === "subtract") continue;
    p.geometry.computeBoundingBox();
    box.union(p.geometry.boundingBox!);
  }
  const s = box.getSize(new T.Vector3());
  return { width: s.x, depth: s.y, height: s.z };
}
export function disposeParts(parts: Part[]) {
  parts.forEach((p) => p.geometry.dispose());
}
