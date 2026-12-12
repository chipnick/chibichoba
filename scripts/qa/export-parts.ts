// Raw (not unioned) STL of a catalog combination's parts, for quick Blender
// look-dev renders of the live recipes. Faster than export-figure.ts, but not
// a print check.
//
//   npx tsx scripts/qa/export-parts.ts out.stl [preset-id+preset-id ...] [--only Bottoms,Shoes,Body] [--dx 30]
//
// --dx lays several combinations side by side: separate them with ",".
import { writeFile } from "node:fs/promises";
import * as T from "three";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
import { generateCharacter, disposeParts } from "../../src/geometry/assembly";
const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const only = opt("--only")?.split(","),
  dx = Number(opt("--dx") ?? 0);
const [out, ...rest] = args;
const combos = rest.join(" ").split(",").map((s) => s.trim());
const tris: T.Vector3[] = [];
combos.forEach((combo, k) => {
  const ids = combo.split("+").map((s) => s.trim()).filter(Boolean);
  const c = ids.reduce((c, id) => {
    const preset = catalog.find((p) => p.id === id);
    if (!preset) throw Error("Unknown preset " + id);
    return applyPreset(c, preset);
  }, structuredClone(defaults));
  const parts = generateCharacter(c, "export");
  for (const p of parts) {
    if (only && !only.includes(p.category)) continue;
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++)
      tris.push(new T.Vector3().fromBufferAttribute(pos, i).add(new T.Vector3(k * dx, 0, 0)));
  }
  disposeParts(parts);
});
const n = tris.length / 3,
  buf = Buffer.alloc(84 + n * 50);
buf.writeUInt32LE(n, 80);
for (let i = 0; i < n; i++)
  for (let v = 0; v < 3; v++) {
    const p = tris[i * 3 + v];
    buf.writeFloatLE(p.x, 84 + i * 50 + 12 + v * 12);
    buf.writeFloatLE(p.y, 84 + i * 50 + 16 + v * 12);
    buf.writeFloatLE(p.z, 84 + i * 50 + 20 + v * 12);
  }
await writeFile(out, buf);
console.log(`Wrote ${out}: ${n} triangles`);
