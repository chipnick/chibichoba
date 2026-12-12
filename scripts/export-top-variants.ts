/**
 * Templates for kit tops (engine 8): the catalog-expansion tops and the
 * variants a fit rule needs.
 *
 *   npx tsx scripts/export-top-variants.ts [style ...]
 *
 * For each top (default: every top without a sculpted component yet, plus
 * the hoodless variant of every hooded top): a template like
 * scripts/build-components.ts writes (waist frame, stored raw) at
 * assets/blender/tops/<id>.glb (gitignored) and a descriptor
 * scripts/blender/descriptors/sculpted-<id>.json.
 *   <style>          the top itself
 *   <style>-nohood   hood folded away under a scarf (fit rule scarf-covers-hood)
 * Then: npx tsx scripts/blender/build-kit.ts tops
 */
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { defaults, CharacterConfig } from "../src/types/config";
import { generateClothing } from "../src/geometry/clothing";
import { levels } from "../src/geometry/body";
import { colorSlot } from "../src/preview/model";
import { topAssets, topVariantKey } from "../src/assets/library";
import { writeGLB } from "./asset-tools";
type Top = CharacterConfig["clothing"]["style"];
const NAMES: Partial<Record<Top, string>> = {
  hoodie: "Oversized Hoodie",
  turtleneck: "Turtleneck",
  "zip hoodie": "Zip Hoodie",
  peacoat: "Peacoat",
  "puff blouse": "Puff Blouse",
};
const slug = (s: string) => s.replaceAll(" ", "-");
const args = process.argv.slice(2) as Top[];
const tops = (args.length ? args : (Object.keys(topAssets) as Top[])).filter(
  (t) => args.length || !existsSync(`scripts/blender/descriptors/sculpted-${slug(t)}.json`) || topAssets[t].tags.includes("hood"),
);
const base = JSON.parse(await readFile("scripts/blender/descriptors/sculpted-hoodie.json", "utf8"));
await mkdir("assets/blender/tops", { recursive: true });
let n = 0;
for (const style of tops)
  for (const nohood of topAssets[style].tags.includes("hood") ? [false, true] : [false]) {
    const id = slug(style) + (nohood ? "-nohood" : "");
    // The plain hoodie is shipped already (1.3.0); only write what is new.
    if (!nohood && existsSync(`scripts/blender/descriptors/sculpted-${id}.json`) && !args.length) continue;
    const c = structuredClone(defaults);
    c.clothing.style = style;
    if (nohood) c.accessories.extra = "scarf";
    const key = topVariantKey(c);
    const waist = levels(c).waist;
    const parts = generateClothing({ config: c, q: "export" });
    for (const p of parts) {
      p.geometry.translate(0, 0, -waist);
      p.materialSlot ??= colorSlot(p.name, p.category, c);
    }
    await writeFile(`assets/blender/tops/${id}.glb`, new Uint8Array(writeGLB(parts)));
    parts.forEach((p) => p.geometry.dispose());
    const name = NAMES[style] ?? style;
    const descriptor = {
      ...base,
      id: `sculpted-${id}`,
      name: nohood ? `${name}, hood folded under a scarf (sculpted)` : `${name} (sculpted)`,
      version: process.env.TOP_VERSION ?? "1.0.0",
      compatibility: { ...base.compatibility, selector: key },
    };
    await writeFile(
      `scripts/blender/descriptors/sculpted-${id}.json`,
      JSON.stringify(descriptor, null, 2) + "\n",
    );
    console.log(`Wrote top-${id} (${key})`);
    n++;
  }
console.log(`Wrote ${n} top templates.`);
