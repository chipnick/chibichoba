// QA: decompose a component GLB with Manifold and report every shell (volume, bounds).
//   npx tsx scripts/qa/glb-shells.ts file.glb
import { readFile } from "node:fs/promises";
import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { initManifold } from "../../src/printing/boolean/index.ts";
import { componentLoader } from "../../src/assets/runtime.ts";
const m = await initManifold();
const bytes = await readFile(process.argv[2]);
const gltf = await componentLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse((o: any) => {
  if (!(o instanceof T.Mesh)) return;
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const w = mergeVertices(g, 1e-5);
  const mesh = new m.Mesh({ numProp: 3, vertProperties: new Float32Array(w.attributes.position.array), triVerts: new Uint32Array(w.index!.array) });
  mesh.merge();
  const s = new m.Manifold(mesh);
  console.log(o.name, "status", s.status());
  if (s.status() === "NoError")
    for (const sh of s.decompose()) {
      const b = sh.boundingBox();
      console.log("  shell vol", sh.volume().toFixed(3), "min", b.min.map((x: number) => x.toFixed(1)).join(","), "max", b.max.map((x: number) => x.toFixed(1)).join(","));
    }
});
// Also report the shells after the print pipeline's simplify(0.01), which can
// cut a thin neck and leave a second body.
{
  const meshes: any[] = [];
  gltf.scene.traverse((o: any) => o instanceof T.Mesh && meshes.push(o));
  const solids = meshes.map((o) => {
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    g.deleteAttribute("normal"); g.deleteAttribute("uv");
    const w = mergeVertices(g, 1e-5);
    const mesh = new m.Mesh({ numProp: 3, vertProperties: new Float32Array(w.attributes.position.array), triVerts: new Uint32Array(w.index!.array) });
    mesh.merge();
    return new m.Manifold(mesh);
  });
  const simplified = m.Manifold.union(solids).asOriginal().simplify(0.01);
  for (const sh of simplified.decompose()) {
    const b = sh.boundingBox();
    console.log("  after simplify: vol", sh.volume().toFixed(3), "min", b.min.map((x: number) => x.toFixed(2)).join(","), "max", b.max.map((x: number) => x.toFixed(2)).join(","));
  }
}
