/**
 * Export engine bottoms and footwear for the Blender passes (engine 8, kit phase 6).
 *
 *   npx tsx scripts/export-lower.ts [bottoms|shoes] [style ...]
 *
 * One template per variant, at export quality, in the waist socket frame (mm,
 * waist at z = 0, Z up, stored raw like the top templates):
 *   bottoms: <style>-<loose|tucked>       (bottomVariantKey)
 *   shoes:   <style>-<shown|hidden>[-tuck] (shoeVariantKey)
 * Written to assets/blender/{bottoms,shoes}/<id>.glb, plus descriptors
 * scripts/blender/descriptors/{bottom,shoes}-<id>.json.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { defaults, CharacterConfig } from "../src/types/config";
import { levels } from "../src/geometry/body";
import { generateCharacter, disposeParts } from "../src/geometry/assembly";
import { colorSlot, slotColor } from "../src/preview/model";
import {
  bottomAssets,
  shoeAssets,
  bottomVariantKey,
  shoeVariantKey,
} from "../src/assets/library";
import { writeGLB } from "./asset-tools";
type Bottom = CharacterConfig["clothing"]["bottom"];
type Shoes = CharacterConfig["clothing"]["shoes"];
const [kindArg, ...styleArgs] = process.argv.slice(2);
const kinds = kindArg ? [kindArg] : ["bottoms", "shoes"];
const VERSION = process.env.LOWER_VERSION ?? "1.0.0";
const DESC = "scripts/blender/descriptors/";
export const slug = (s: string) => s.replaceAll(" ", "-").replaceAll("|", "-");
const bodyRef = {
  height: defaults.body.height,
  shoulderWidth: defaults.body.shoulderWidth,
  torsoWidth: defaults.body.torsoWidth,
  armLength: defaults.body.armLength,
  legLength: defaults.body.legLength,
};
async function write(
  kind: "bottoms" | "shoes",
  c: CharacterConfig,
  key: string,
  name: string,
) {
  const category = kind === "bottoms" ? "Bottoms" : "Shoes";
  const waist = levels(c).waist;
  const all = generateCharacter(c, "export");
  const parts = all.filter((p) => p.category === category);
  disposeParts(all.filter((p) => p.category !== category));
  const materials = new Map<string, string>();
  for (const p of parts) {
    p.geometry.translate(0, 0, -waist);
    // Keep the engine's slot; a part without one keeps its fixed colour, as a
    // slot named by that colour (the preview leaves unknown slots as authored).
    p.materialSlot ??= colorSlot(p.name, p.category, c) ?? p.color;
    materials.set(p.materialSlot, slotColor(p.materialSlot, c) ?? p.color);
  }
  const id = slug(key);
  const dir = `assets/blender/${kind}/`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}${id}.glb`, new Uint8Array(writeGLB(parts)));
  disposeParts(parts);
  const descriptor = {
    id: `${kind === "bottoms" ? "bottom" : "shoes"}-${id}`,
    category,
    name,
    version: VERSION,
    attachment: { socket: "WAIST_SOCKET", position: [0, 0, 0], rotation: [0, 0, 0] },
    compatibility: {
      headScalable: false,
      referenceHead: {
        width: defaults.head.width,
        height: defaults.head.height,
        depth: defaults.head.depth,
      },
      referenceBody: bodyRef,
      selector: key,
      conflicts: [],
    },
    materials: [...materials].map(([slot, color]) => ({
      slot,
      name: slot.startsWith("#") ? "fixed " + slot : slot,
      colors: [color],
    })),
  };
  await writeFile(
    `${DESC}${descriptor.id}.json`,
    JSON.stringify(descriptor, null, 2) + "\n",
  );
  return descriptor.id;
}
let n = 0;
if (kinds.includes("bottoms"))
  for (const bottom of (styleArgs.length ? styleArgs : Object.keys(bottomAssets)) as Bottom[])
    for (const top of ["jacket", "shirt"] as const) {
      const c = structuredClone(defaults);
      c.clothing.bottom = bottom;
      c.clothing.style = top;
      const key = bottomVariantKey(c);
      await write("bottoms", c, key, `${bottom} (${key.split("|")[1]})`);
      n++;
    }
if (kinds.includes("shoes"))
  for (const shoes of (styleArgs.length ? styleArgs : Object.keys(shoeAssets)) as Shoes[]) {
    const keys = new Map<string, Bottom>();
    // One bottom per footwear variant: hidden ankles, bare ankles, joggers.
    for (const bottom of ["jeans", "shorts", "joggers"] as Bottom[]) {
      const c = structuredClone(defaults);
      c.clothing.shoes = shoes;
      c.clothing.bottom = bottom;
      if (!keys.has(shoeVariantKey(c))) keys.set(shoeVariantKey(c), bottom);
    }
    for (const [key, bottom] of keys) {
      const c = structuredClone(defaults);
      c.clothing.shoes = shoes;
      c.clothing.bottom = bottom;
      await write("shoes", c, key, `${shoes} (${key.split("|").slice(1).join(", ")})`);
      n++;
    }
  }
console.log(`Wrote ${n} lower-body templates.`);
