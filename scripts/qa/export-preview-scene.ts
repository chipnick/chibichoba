// Export what the customer preview shows (imported components + live
// "preview" parts, each in its slot colour) as one GLB in Blender's frame,
// for close-up QA renders of overlaps that the print union hides.
//
//   npx tsx scripts/qa/export-preview-scene.ts out.glb [preset-id+preset-id ...] [--procedural]
import { writeFile } from "node:fs/promises";
import { componentAssets } from "../../src/assets/registry";
import * as T from "three";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
import { generateCharacter } from "../../src/geometry/assembly";
import { selectedAssets, assetBytes, assetTransform } from "../../src/assets/runtime";
import { decodeProduction } from "../../src/assets/codec";
import { colorSlot, slotColor } from "../../src/preview/model";
import { Part } from "../../src/geometry/primitives/solids";
import { writeGLB } from "../asset-tools";
const args = process.argv.slice(2).filter((a) => a !== "--procedural");
if (args.length < process.argv.length - 2) componentAssets.splice(0);
const [out, ...rest] = args;
if (!out) throw Error("Usage: npx tsx scripts/qa/export-preview-scene.ts out.glb [id+id ...] [--procedural]");
const c = rest
  .join(" ")
  .split("+")
  .map((s) => s.trim())
  .filter(Boolean)
  .reduce((c, id) => applyPreset(c, catalog.find((p) => p.id === id)!), structuredClone(defaults));
const assets = selectedAssets(c),
  replaced = new Set<string>(assets.map((a) => a.category));
const parts: Part[] = generateCharacter(c, "preview").filter(
  (p) => p.operation !== "subtract" && !replaced.has(p.category),
);
for (const a of assets) {
  const m = assetTransform(a, c);
  for (const p of await decodeProduction(await assetBytes(a.production.url, a.production.sha256))) {
    p.geometry.applyMatrix4(m);
    parts.push(p);
  }
}
const toGltf = new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
for (const p of parts) {
  const slot = p.materialSlot ?? colorSlot(p.name, p.category, c);
  p.color = (slot && slotColor(slot, c)) || p.color;
  // One material per part so every part keeps its own colour.
  p.materialSlot = p.name;
  p.geometry.applyMatrix4(toGltf);
}
await writeFile(out, new Uint8Array(writeGLB(parts)));
console.log(`Wrote ${out}: ${parts.length} parts (${assets.map((a) => a.id + "@" + a.version).join(", ") || "procedural"})`);
