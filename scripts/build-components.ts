/**
 * Export artist templates (engine 4).
 *
 * Built-in assets are live procedural recipes; they are no longer baked into
 * the shipped component library because a baked mesh cannot follow face
 * shapes or fit rules (hat compression, glasses trimming, pocket poses).
 *
 * This script writes each hairstyle and top, at the default proportions and
 * in its attachment socket frame (mm, Z up, front -Y), to
 * `exports/templates/` as GLB. A character artist can sculpt over these in a
 * DCC tool and bring the result back with `npm run assets:import`, keeping
 * the same sockets, slot names and silhouette envelope.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { defaults } from "../src/types/config";
import { generateHair } from "../src/geometry/hair";
import { generateClothing } from "../src/geometry/clothing";
import { levels } from "../src/geometry/body";
import { colorSlot } from "../src/preview/model";
import { hairAssets, topAssets } from "../src/assets/library";
import { writeGLB } from "./asset-tools";
const out = "exports/templates/";
await mkdir(out, { recursive: true });
let count = 0;
for (const style of Object.keys(hairAssets) as (keyof typeof hairAssets)[]) {
  const c = structuredClone(defaults);
  c.hair.style = style;
  const l = levels(c);
  const parts = generateHair({ config: c, z: l.headZ, q: "export" });
  for (const p of parts) {
    p.geometry.translate(0, 0, -l.headZ);
    p.materialSlot ??= colorSlot(p.name, p.category, c);
  }
  await writeFile(
    out + "hair-" + style.replaceAll(" ", "-") + ".glb",
    new Uint8Array(writeGLB(parts)),
  );
  parts.forEach((p) => p.geometry.dispose());
  count++;
}
for (const style of Object.keys(topAssets) as (keyof typeof topAssets)[]) {
  const c = structuredClone(defaults);
  c.clothing.style = style;
  const l = levels(c);
  const parts = generateClothing({ config: c, q: "export" });
  for (const p of parts) {
    p.geometry.translate(0, 0, -l.waist);
    p.materialSlot ??= colorSlot(p.name, p.category, c);
  }
  await writeFile(
    out + "top-" + style + ".glb",
    new Uint8Array(writeGLB(parts)),
  );
  parts.forEach((p) => p.geometry.dispose());
  count++;
}
console.log(`Wrote ${count} artist templates to ${out}`);
