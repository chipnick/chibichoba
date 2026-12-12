import * as T from "three";
export type Part = {
  name: string;
  category: string;
  geometry: T.BufferGeometry;
  color: string;
  materialSlot?: string;
  operation?: "subtract";
};
export type Quality = "preview" | "export";
export const detail = (q: Quality) => (q === "export" ? 32 : 20);
// All geometry is baked in millimeters, Z up, front toward -Y.
export function ellipsoid(
  center: number[],
  radii: number[],
  q: Quality = "preview",
  deform?: (p: T.Vector3) => void,
  segments?: [number, number],
) {
  const g = new T.SphereGeometry(
    1,
    segments?.[0] ?? detail(q),
    segments?.[1] ?? detail(q),
  );
  const a = g.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    if (deform) deform(v);
    v.multiply(new T.Vector3(...(radii as [number, number, number]))).add(
      new T.Vector3(...(center as [number, number, number])),
    );
    a.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export function lock(
  points: number[][],
  radius: number,
  q: Quality = "preview",
) {
  // Closed swept volume with rounded tips; caps have separate center vertices.
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...(p as [number, number, number]))),
  );
  const steps = q === "export" ? 24 : 14,
    sides = 10;
  const frames = curve.computeFrenetFrames(steps, false);
  const vertices: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = curve.getPoint(t),
      r = radius * (0.22 + 0.78 * Math.sin(Math.PI * (0.06 + 0.88 * t)));
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const v = p
        .clone()
        .addScaledVector(frames.normals[i], r * Math.cos(a))
        .addScaledVector(frames.binormals[i], r * Math.sin(a));
      vertices.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides),
        c = b + sides,
        d = a + sides;
      indices.push(a, b, d, b, c, d);
    }
  const p0 = curve.getPoint(0),
    p1 = curve.getPoint(1),
    start = vertices.length / 3;
  vertices.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
  for (let j = 0; j < sides; j++) {
    indices.push(start, (j + 1) % sides, j);
    indices.push(
      start + 1,
      steps * sides + j,
      steps * sides + ((j + 1) % sides),
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function part(
  name: string,
  category: string,
  geometry: T.BufferGeometry,
  color: string,
): Part {
  return { name, category, geometry, color };
}
