// Which parts float free when a kit component is printed in its figure?
// Unions the figure (as productionCharacter composes it) with the component's
// GLB parts in place of its category, then lists every resulting shell and
// the parts that touch it.
//
//   npx tsx scripts/qa/kit-shells.ts component.glb Bottoms|Shoes bottom=jeans top=jacket shoes=sneakers
import { readFile } from "node:fs/promises";
import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Manifold } from "manifold-3d";
import { initManifold } from "../../src/printing/boolean";
import { productionCharacter, componentLoader } from "../../src/assets/runtime";
import { defaults, parseConfig } from "../../src/types/config";
import { Part } from "../../src/geometry/primitives/solids";
const [glb, category, ...kv] = process.argv.slice(2);
const c = structuredClone(defaults);
for (const pair of kv) {
  const [k, v] = pair.split("=");
  if (k === "bottom") c.clothing.bottom = v as typeof c.clothing.bottom;
  if (k === "top") c.clothing.style = v as typeof c.clothing.style;
  if (k === "shoes") c.clothing.shoes = v as typeof c.clothing.shoes;
}
const parts: Part[] = (await productionCharacter(parseConfig(c), "export")).filter(
  (p) => p.category !== category,
);
const bytes = await readFile(glb);
const gltf = await componentLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, "");
gltf.scene.updateMatrixWorld(true);
const waist = 39.5;
gltf.scene.traverse((o) => {
  if (o instanceof T.Mesh)
    parts.push({ name: "KIT " + o.name, category, color: "#fff", geometry: o.geometry.clone().applyMatrix4(o.matrixWorld).translate(0, 0, waist) });
});
const m = await initManifold();
const solids: { name: string; s: Manifold }[] = [];
for (const p of parts) {
  const g = p.geometry.clone();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const w = mergeVertices(g, 1e-5);
  const mesh = new m.Mesh({ numProp: 3, vertProperties: new Float32Array(w.attributes.position.array), triVerts: new Uint32Array(w.index!.array) });
  mesh.merge();
  const s = new m.Manifold(mesh);
  if (s.status() !== "NoError") console.log("NOT CLOSED:", p.name, s.status());
  else solids.push({ name: p.name, s });
}
const all = m.Manifold.union(solids.map((x) => x.s));
const shells = all.decompose().filter((s) => s.volume() > 0.01);
console.log(shells.length, "shells");
for (const sh of shells) {
  const b = sh.boundingBox();
  const touching = solids.filter((x) => !sh.intersect(x.s).isEmpty()).map((x) => x.name);
  console.log(`vol ${sh.volume().toFixed(1)} min ${b.min.map((v) => v.toFixed(1))} max ${b.max.map((v) => v.toFixed(1))}`);
  if (sh.volume() < 1e5 && touching.length < 12) console.log("  parts:", touching.join(", "));
}
