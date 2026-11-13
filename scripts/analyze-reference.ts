import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
const file = process.argv[2];
if (!file) throw Error("Usage: tsx scripts/analyze-reference.ts reference.stl");
const bytes = await readFile(file);
const raw = new STLLoader().parse(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
raw.deleteAttribute("normal");
const g = mergeVertices(raw, 1e-5);
raw.dispose();
const a = g.attributes.position,
  idx = g.index!;
const parents = Int32Array.from({ length: a.count }, (_, i) => i);
const root = (i: number): number =>
  parents[i] === i ? i : (parents[i] = root(parents[i]));
for (let i = 0; i < idx.count; i += 3) {
  const r = root(idx.getX(i));
  parents[root(idx.getX(i + 1))] = r;
  parents[root(idx.getX(i + 2))] = r;
}
const groups = new Map<
  number,
  { triangles: number; box: T.Box3; volume: number }
>();
const v = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
for (let i = 0; i < idx.count; i += 3) {
  const r = root(idx.getX(i));
  let group = groups.get(r);
  if (!group) {
    group = { triangles: 0, box: new T.Box3(), volume: 0 };
    groups.set(r, group);
  }
  for (let k = 0; k < 3; k++) {
    v[k].fromBufferAttribute(a, idx.getX(i + k));
    group.box.expandByPoint(v[k]);
  }
  group.triangles++;
  group.volume += v[0].dot(v[1].clone().cross(v[2])) / 6;
}
g.computeBoundingBox();
const result = {
  sha256: createHash("sha256").update(bytes).digest("hex"),
  triangles: idx.count / 3,
  vertices: a.count,
  dimensions: g.boundingBox!.getSize(new T.Vector3()).toArray(),
  positionWeldToleranceMM: 1e-5,
  positionWeldedGroups: [...groups.values()]
    .map((g) => ({
      triangles: g.triangles,
      volume: g.volume,
      min: g.box.min.toArray(),
      max: g.box.max.toArray(),
    }))
    .sort((a, b) => b.triangles - a.triangles),
};
await mkdir("docs/reference", { recursive: true });
await writeFile(
  "docs/reference/analysis.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
g.dispose();
