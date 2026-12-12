// Export a catalog combination through the real print pipeline as STL, for
// Blender QA (scripts/blender/measure_figure.py, render_compare.py).
//
//   npx tsx scripts/qa/export-figure.ts out.stl [preset-id+preset-id ...] [--procedural]
//
// Without preset ids the default figure is exported. --procedural ignores
// imported components and exports the live recipes only.
import { writeFile } from "node:fs/promises";
import { preparePrint } from "../../src/printing/boolean";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
import { componentAssets } from "../../src/assets/registry";
const args = process.argv.slice(2).filter((a) => a !== "--procedural");
if (args.length < process.argv.length - 2) componentAssets.splice(0);
const [out, ...rest] = args;
if (!out) throw Error("Usage: npx tsx scripts/qa/export-figure.ts out.stl [id+id ...] [--procedural]");
const ids = rest
  .join(" ")
  .split("+")
  .map((s) => s.trim())
  .filter(Boolean);
const c = ids.reduce((c, id) => {
  const preset = catalog.find((p) => p.id === id);
  if (!preset) throw Error("Unknown preset " + id);
  return applyPreset(c, preset);
}, structuredClone(defaults));
const result = await preparePrint(c);
if (!result.report.valid) throw Error(result.report.errors.join("; "));
await writeFile(out, Buffer.from(result.stl));
console.log(
  `Wrote ${out}: ${result.report.triangles} triangles, ` +
    `${result.report.dimensions.width.toFixed(1)} x ${result.report.dimensions.depth.toFixed(1)} x ${result.report.dimensions.height.toFixed(1)} mm`,
);
