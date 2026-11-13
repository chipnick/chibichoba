import * as T from "three";
export type MeshCheck = {
  valid: boolean;
  triangles: number;
  invalid: number;
  degenerate: number;
  openEdges: number;
  orientationErrors: number;
  components: number;
  dimensions: { width: number; depth: number; height: number };
  volume: number;
  errors: string[];
  warnings: string[];
};
// Position welding is for topology inspection only; final solid topology comes from Manifold.
export function validateMesh(g: T.BufferGeometry): MeshCheck {
  const a = g.attributes.position,
    idx = g.index;
  const count = idx ? idx.count : a.count,
    triangles = count / 3;
  let invalid = 0,
    degenerate = 0,
    volume = 0;
  const edges = new Map<string, { n: number; direction: number }>(),
    verts = new Map<string, number>(),
    parents: number[] = [];
  const id = (i: number) => {
    const k = [a.getX(i), a.getY(i), a.getZ(i)].join(",");
    let v = verts.get(k);
    if (v === undefined) {
      v = verts.size;
      verts.set(k, v);
      parents[v] = v;
    }
    return v;
  };
  const root = (i: number): number =>
    parents[i] === i ? i : (parents[i] = root(parents[i]));
  const v = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const cross = new T.Vector3();
  for (let i = 0; i < count; i += 3) {
    const indices = [0, 1, 2].map((j) => (idx ? idx.getX(i + j) : i + j));
    if (
      indices.some((k) => k >= a.count) ||
      indices.some(
        (k) => ![a.getX(k), a.getY(k), a.getZ(k)].every(Number.isFinite),
      )
    ) {
      invalid++;
      continue;
    }
    indices.forEach((k, j) => v[j].fromBufferAttribute(a, k));
    if (
      cross
        .subVectors(v[1], v[0])
        .cross(new T.Vector3().subVectors(v[2], v[0]))
        .lengthSq() < 1e-20
    ) {
      degenerate++;
      continue;
    }
    volume += v[0].dot(cross.crossVectors(v[1], v[2])) / 6;
    const ids = indices.map(id);
    for (let j = 0; j < 3; j++) {
      const x = ids[j],
        y = ids[(j + 1) % 3];
      parents[root(x)] = root(y);
      const key = x < y ? x + ":" + y : y + ":" + x;
      const e = edges.get(key) || { n: 0, direction: 0 };
      e.n++;
      e.direction += x < y ? 1 : -1;
      edges.set(key, e);
    }
  }
  const openEdges = [...edges.values()].filter((e) => e.n !== 2).length,
    orientationErrors = [...edges.values()].filter(
      (e) => e.direction !== 0,
    ).length;
  const components = new Set(parents.map((_, i) => root(i))).size;
  g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new T.Vector3());
  const errors: string[] = [];
  if (!triangles) errors.push("Empty mesh");
  if (invalid) errors.push("Invalid triangles");
  if (degenerate) errors.push("Degenerate triangles");
  if (openEdges) errors.push("Mesh is not watertight");
  if (orientationErrors) errors.push("Inconsistent triangle winding");
  if (volume <= 0) errors.push("Non-positive oriented volume");
  if (components !== 1) errors.push(`${components} disconnected bodies`);
  return {
    valid: errors.length === 0,
    triangles,
    invalid,
    degenerate,
    openEdges,
    orientationErrors,
    components,
    dimensions: { width: s.x, depth: s.y, height: s.z },
    volume,
    errors,
    warnings: [
      "Thickness is a design heuristic, not a complete wall-thickness analysis. Hair tips, curl relief and small garment details require slicer review; minimum feature strength is not certified.",
      "Overhangs (chin, hair, hands) may require slicer supports. Inspect in your slicer.",
    ],
  };
}
