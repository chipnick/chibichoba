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
/**
 * Remove zero-area "needle" triangles without opening the surface.
 *
 * A needle (a, b, m) has m lying on its longest edge a->b. Dropping it alone
 * leaves a hole bounded by a-b, b-m and m-a. The triangle across a-b is split
 * at m instead, which closes that loop (a T-junction fix). A needle with no
 * such neighbour is dropped as before.
 */
function resolveSlivers(
  tris: number[],
  slivers: [number, number, number][],
  pos: T.BufferAttribute | T.InterleavedBufferAttribute,
) {
  if (!slivers.length) return;
  const key = (x: number, y: number) => x + ":" + y;
  const owner = new Map<string, number>();
  const index = (t: number) => {
    for (let j = 0; j < 3; j++)
      owner.set(key(tris[t * 3 + j], tris[t * 3 + ((j + 1) % 3)]), t);
  };
  for (let t = 0; t < tris.length / 3; t++) index(t);
  const p = (i: number) => new T.Vector3().fromBufferAttribute(pos, i);
  for (const s of slivers) {
    // Longest edge a->b; m is the vertex lying on it.
    let best = 0,
      len = -1;
    for (let j = 0; j < 3; j++) {
      const d = p(s[j]).distanceToSquared(p(s[(j + 1) % 3]));
      if (d > len) {
        len = d;
        best = j;
      }
    }
    const a = s[best],
      b = s[(best + 1) % 3],
      m = s[(best + 2) % 3];
    const t = owner.get(key(b, a));
    if (t === undefined) continue;
    // Neighbour (b, a, d) in its own winding order.
    const tri = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
    const k = tri.findIndex((v, j) => v === b && tri[(j + 1) % 3] === a);
    const d = tri[(k + 2) % 3];
    for (let j = 0; j < 3; j++)
      owner.delete(key(tri[j], tri[(j + 1) % 3]));
    tris[t * 3] = b;
    tris[t * 3 + 1] = m;
    tris[t * 3 + 2] = d;
    tris.push(m, a, d);
    index(t);
    index(tris.length / 3 - 1);
  }
}

/** Closed Manifold solid from a part's mesh (welded, degenerate triangles dropped). */
export function partToManifold(m: ManifoldToplevel, p: Part): Manifold {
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
  return solid;
}
/** Welded, pinch-free, sliver-free geometry from a Manifold result. */
export function manifoldToGeometry(united: Manifold): T.BufferGeometry {
  let geometry: T.BufferGeometry;
  const mesh = united.getMesh();
  geometry = new T.BufferGeometry();
  const positions = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++)
    positions.set(
      mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3),
      i * 3,
    );
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  for (
    let pass = 1;
    pass <= 3 && separatePinches(geometry, 0.002 * pass);
    pass++
  );
  // WASM CSG can emit coincident float vertices on symmetric seams. Weld at
  // 0.00001 mm and remove collapsed triangles, then validate the actual exported mesh.
  const cleaned = mergeVertices(geometry, 1e-5);
  geometry.dispose();
  geometry = cleaned;
  const cleanIndex = geometry.index!;
  const cleanPosition = geometry.attributes.position;
  const finalIndices: number[] = [];
  const slivers: [number, number, number][] = [];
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
    else slivers.push([a, b, d]);
  }
  resolveSlivers(finalIndices, slivers, cleanPosition);
  geometry.setIndex(finalIndices);
  return geometry;
}
/** Remove flakes and enclosed voids, then merge what is left. */
export function keepBodies(m: ManifoldToplevel, solid: Manifold): Manifold {
  const shells = solid.decompose();
  const isBody = (s: Manifold) => {
    const v = s.volume();
    if (v <= 0.01) return false;
    const b = s.boundingBox();
    const thinnest = Math.min(
      b.max[0] - b.min[0],
      b.max[1] - b.min[1],
      b.max[2] - b.min[2],
    );
    return !(v < 0.25 && thinnest < 0.15);
  };
  const kept = m.Manifold.union(shells.filter(isBody));
  shells.forEach((x) => x.delete());
  return kept;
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
      const solid = partToManifold(m, p);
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
    // Collapse sub-10 µm slivers first, so grazing contacts cannot leave
    // fragments that only look connected.
    const pre = united!.asOriginal(),
      collapsed = pre.simplify(0.01);
    pre.delete();
    united!.delete();
    united = collapsed;
    const shells = united!.decompose();
    // Keep real bodies; drop enclosed voids (negative), degenerate zero-volume
    // fragments where near-coincident layered surfaces meet, and flakes: a
    // simplify can split a sub-0.15 mm sliver off a thin region (seen on fused
    // kit hair: 0.017 mm³, 0.05 mm thick). Anything printable is >= 0.9 mm in
    // every direction, so a real second body is still rejected.
    const isBody = (s: Manifold) => {
      const v = s.volume();
      if (v <= 0.01) return false;
      const b = s.boundingBox();
      const thinnest = Math.min(
        b.max[0] - b.min[0],
        b.max[1] - b.min[1],
        b.max[2] - b.min[2],
      );
      return !(v < 0.25 && thinnest < 0.15);
    };
    const exterior = shells.filter(isBody);
    const filled = m.Manifold.union(exterior);
    united!.delete();
    united = filled;
    shells.forEach((s) => s.delete());
    const original = united!.asOriginal();
    const simplified = original.simplify(0.01);
    original.delete();
    united!.delete();
    united = simplified;
    // The final simplify can itself pinch off a zero-volume sliver or a flake
    // where three surfaces graze (e.g. head, hair shell and a face-frame
    // lock). Drop those the same way; a real second body is still rejected.
    const after = united!.decompose();
    if (after.length > 1) {
      const kept = m.Manifold.union(after.filter(isBody));
      united!.delete();
      united = kept;
    }
    after.forEach((s) => s.delete());
    geometry = manifoldToGeometry(united!);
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

/**
 * Manifold output is 2-manifold by vertex index, but where layered surfaces
 * graze each other it can contain distinct vertices at the exact same
 * coordinate (an edge "pinch"). STL has no indices, so such a pinch would read
 * as a non-manifold edge. Each coincident copy is moved 2 µm into its own
 * material along its vertex normal: far below print resolution, but enough
 * that the exported mesh is manifold by position as well.
 */
export function separatePinches(g: T.BufferGeometry, distance = 0.002) {
  const pos = g.attributes.position as T.BufferAttribute,
    index = g.index!;
  const groups = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const key = pos.getX(i) + "," + pos.getY(i) + "," + pos.getZ(i);
    const list = groups.get(key);
    if (list) list.push(i);
    else groups.set(key, [i]);
  }
  const pinched = [...groups.values()].filter((l) => l.length > 1);
  if (!pinched.length) return 0;
  const normals = new Float32Array(pos.count * 3);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    n = new T.Vector3();
  for (let t = 0; t < index.count; t += 3) {
    const i = index.getX(t),
      j = index.getX(t + 1),
      k = index.getX(t + 2);
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, j);
    c.fromBufferAttribute(pos, k);
    n.subVectors(b, a).cross(c.sub(a));
    for (const v of [i, j, k]) {
      normals[v * 3] += n.x;
      normals[v * 3 + 1] += n.y;
      normals[v * 3 + 2] += n.z;
    }
  }
  for (const list of pinched)
    list.forEach((v, k) => {
      // Different depths per copy, so copies with parallel normals also part.
      const d = distance * (k + 1);
      n.fromArray(normals, v * 3).normalize();
      pos.setXYZ(
        v,
        pos.getX(v) - n.x * d,
        pos.getY(v) - n.y * d,
        pos.getZ(v) - n.z * d,
      );
    });
  pos.needsUpdate = true;
  return pinched.length;
}
