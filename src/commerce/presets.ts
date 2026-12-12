import { CharacterConfig, defaults } from "../types/config";
const toddlerBody = { height: 16.5, shoulderWidth: 20, torsoWidth: 16.5, armLength: 16, legLength: 14 };
export function toddlerPreset(): CharacterConfig {
  const c = structuredClone(defaults);
  Object.assign(c.body, toddlerBody);
  c.clothing.style = "t-shirt";
  c.clothing.bottom = "shorts";
  c.hair.style = "short messy";
  return c;
}
/**
 * A "pet" figure: a small figure with the chosen companion on its base. There
 * is no stand-alone animal model, so the animal is the companion piece.
 */
export function petPreset(kind: "cat" | "puppy" | "bunny" | "teddy"): CharacterConfig {
  const c = toddlerPreset();
  c.companion.kind = kind;
  c.hair.style = "buzz cut";
  return c;
}
