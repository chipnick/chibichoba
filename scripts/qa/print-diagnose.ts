// Diagnose print unions: which parts are not closed solids, and which float free.
// Usage: npx tsx scripts/qa/print-diagnose.ts preset-id preset-id ...
import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { initManifold } from "../../src/printing/boolean";
import { generateCharacter } from "../../src/geometry/assembly";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
const ids = process.argv
  .slice(2)
  .join(" ")
  .split("+")
  .map((s) => s.trim())
  .filter(Boolean);
const c = ids.reduce(
  (c, id) =>
    applyPreset(
      c,
      catalog.find((p) => p.id === id)!,
    ),
  structuredClone(defaults),
);
const m = await initManifold();
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : undefined;
const parts = generateCharacter(c, "export").filter(
  (p) => !only || only.test(p.name),
);
const solids = parts.map((p) => {
  const g = p.geometry.clone();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const w = mergeVertices(g, 1e-5);
  const pos = new Float32Array(w.attributes.position.array);
  const raw = w.index!.array,
    idx: number[] = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    d = new T.Vector3();
  for (let i = 0; i < raw.length; i += 3) {
    a.fromArray(pos, raw[i] * 3);
    b.fromArray(pos, raw[i + 1] * 3);
    d.fromArray(pos, raw[i + 2] * 3);
    if (b.sub(a).cross(d.sub(a)).lengthSq() > 1e-14)
      idx.push(raw[i], raw[i + 1], raw[i + 2]);
  }
  const mesh = new m.Mesh({
    numProp: 3,
    vertProperties: pos,
    triVerts: new Uint32Array(idx),
  });
  mesh.merge();
  const s = new m.Manifold(mesh);
  const status = s.status();
  const shells = status === "NoError" ? s.decompose().length : -1;
  return {
    name: p.name,
    s,
    status,
    shells,
    vol: status === "NoError" ? s.volume() : 0,
  };
});
for (const x of solids)
  if (x.status !== "NoError" || x.shells !== 1 || x.vol <= 0)
    console.log(
      "BAD PART",
      x.name,
      x.status,
      "shells",
      x.shells,
      "vol",
      x.vol.toFixed(2),
    );
const ok = solids.filter((x) => x.status === "NoError");
const all = m.Manifold.union(ok.map((x) => x.s));
const shells = all.decompose();
console.log("union shells:", shells.length);
shells.forEach((sh, i) => {
  const box = sh.boundingBox();
  const members = ok
    .filter((x) => sh.intersect(x.s).volume() > 1e-6)
    .map((x) => x.name);
  console.log(
    i,
    "vol",
    sh.volume().toFixed(1),
    "box",
    box.min.map((v: number) => v.toFixed(1)).join(","),
    "->",
    members.slice(0, 6).join(" | "),
    members.length > 6 ? "…" : "",
  );
});
