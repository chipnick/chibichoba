import Module from "manifold-3d";
import type { ManifoldToplevel, Manifold } from "manifold-3d";
import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CharacterConfig } from "../../types/config";
import { disposeParts, validateCompatibility } from "../../geometry/assembly";
import { validateMesh } from "../validation";
import { exportSTL } from "../exporters/stl";
import { productionCharacter } from "../../assets/runtime";
import { Part } from "../../geometry/primitives/solids";
let loaded: Promise<ManifoldToplevel> | undefined;
export function initManifold(locateFile?: () => string) {
  return (loaded ??= Module(locateFile ? { locateFile } : undefined).then(
    (m) => {
      m.setup();
      return m;
    },
  ));
}
export async function preparePrint(
  c: CharacterConfig,
  locateFile?: () => string,
  onProgress = (message: string) => {
    void message;
  },
) {
  const compatibility = validateCompatibility(c);
  if (compatibility.length) throw Error(compatibility.join(" "));
  onProgress("Loading solid geometry engine…");
  const parts = await productionCharacter(c, "export");
  return preparePartSet(parts, locateFile, onProgress);
}
export async function preparePartSet(
  parts: Part[],
  locateFile?: () => string,
  onProgress = (message: string) => {
    void message;
  },
) {
  const m = await initManifold(locateFile);
  const solids: Manifold[] = [],
    cuts: Manifold[] = [];
  let united: Manifold | undefined;
  let geometry: T.BufferGeometry | undefined;
  try {
    onProgress("Preparing closed solids…");
    for (const p of parts) {
      const g = p.geometry.clone();
      g.deleteAttribute("normal");
      g.deleteAttribute("uv");
      const welded = mergeVertices(g, 1e-5);
      g.dispose();
      const positions = new Float32Array(welded.attributes.position.array);
      const raw = welded.index!.array;
      const indices: number[] = [];
      const a = new T.Vector3(),
        b = new T.Vector3(),
        d = new T.Vector3();
      for (let i = 0; i < raw.length; i += 3) {
        a.fromArray(positions, raw[i] * 3);
        b.fromArray(positions, raw[i + 1] * 3);
        d.fromArray(positions, raw[i + 2] * 3);
        if (b.sub(a).cross(d.sub(a)).lengthSq() > 1e-14)
          indices.push(raw[i], raw[i + 1], raw[i + 2]);
      }
      welded.dispose();
      const mesh = new m.Mesh({
        numProp: 3,
        vertProperties: positions,
        triVerts: new Uint32Array(indices),
      });
      mesh.merge();
      const solid = new m.Manifold(mesh);
      if (solid.status() !== "NoError") {
        solid.delete();
        throw Error(`${p.name}: closed-solid conversion failed`);
      }
      (p.operation === "subtract" ? cuts : solids).push(solid);
    }
    onProgress(`Fusing ${solids.length} solids…`);
    united = m.Manifold.union(solids);
    for (const cut of cuts) {
      const next: Manifold = united!.subtract(cut);
      united!.delete();
      united = next;
    }
    if (united!.status() !== "NoError")
      throw Error("Boolean fusion failed: " + united!.status());
    onProgress("Checking final topology…");
    const shells = united!.decompose();
    const exterior = shells.filter((s) => s.volume() > 0);
    const filled = m.Manifold.union(exterior);
    united!.delete();
    united = filled;
    shells.forEach((s) => s.delete());
    const original = united!.asOriginal();
    const simplified = original.simplify(0.003);
    original.delete();
    united!.delete();
    united = simplified;
    const mesh = united!.getMesh();
    geometry = new T.BufferGeometry();
    const positions = new Float32Array(mesh.numVert * 3);
    for (let i = 0; i < mesh.numVert; i++)
      positions.set(
        mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3),
        i * 3,
      );
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
    // WASM CSG can emit coincident float vertices on symmetric seams. Weld at
    // 0.00001 mm and remove collapsed triangles, then validate the actual exported mesh.
    const cleaned = mergeVertices(geometry, 1e-5);
    geometry.dispose();
    geometry = cleaned;
    const cleanIndex = geometry.index!;
    const cleanPosition = geometry.attributes.position;
    const finalIndices: number[] = [];
    const va = new T.Vector3(),
      vb = new T.Vector3(),
      vc = new T.Vector3();
    for (let i = 0; i < cleanIndex.count; i += 3) {
      const a = cleanIndex.getX(i),
        b = cleanIndex.getX(i + 1),
        d = cleanIndex.getX(i + 2);
      if (a === b || b === d || a === d) continue;
      va.fromBufferAttribute(cleanPosition, a);
      vb.fromBufferAttribute(cleanPosition, b);
      vc.fromBufferAttribute(cleanPosition, d);
      if (vb.sub(va).cross(vc.sub(va)).lengthSq() > 1e-20)
        finalIndices.push(a, b, d);
    }
    geometry.setIndex(finalIndices);
    const report = validateMesh(geometry);
    if (!report.valid) {
      throw Error(
        report.errors.join("; ") +
          ". Adjust the relevant features and prepare again.",
      );
    }
    onProgress("Writing binary STL…");
    return { report, stl: exportSTL(geometry) };
  } finally {
    geometry?.dispose();
    united?.delete();
    solids.forEach((s) => s.delete());
    cuts.forEach((s) => s.delete());
    disposeParts(parts);
  }
}
