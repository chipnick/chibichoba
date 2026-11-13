import * as T from "three";
import { Quality } from "./solids";
/** A closed, flattened sculptural sweep with transported frames and an authored width profile.
 * Used for broad hair ribbons and fabric rims; not a capsule or chain of spheres. */
export function ribbon(
  points: number[][],
  width: number,
  depth: number,
  q: Quality = "preview",
  options: {
    taper?: number[];
    groove?: number;
    steps?: number;
    creases?: {
      at: number;
      amplitude: number;
      width: number;
      angle: number;
      slope: number;
    }[];
  } = {},
) {
  const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...(p as [number, number, number]))),
    ),
    steps = options.steps ?? (q === "export" ? 44 : 26),
    sides = q === "export" ? 20 : 14;
  const vertices: number[] = [],
    indices: number[] = [];
  const profile = options.taper ?? [0.45, 0.96, 1, 0.72, 0.09];
  const shape = (t: number) => {
    const x = t * (profile.length - 1),
      i = Math.min(profile.length - 2, Math.floor(x)),
      f = x - i;
    return T.MathUtils.lerp(profile[i], profile[i + 1], f * f * (3 - 2 * f));
  };
  let n = new T.Vector3(1, 0, 0);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = curve.getPoint(t),
      v = curve.getTangent(t);
    n.addScaledVector(v, -n.dot(v));
    if (n.lengthSq() < 0.001) n.set(0, 1, 0).addScaledVector(v, -v.y);
    n.normalize();
    const b = v.clone().cross(n).normalize();
    const w = Math.max(0.16, width * shape(t)),
      d = Math.max(0.18, depth * (0.28 + 0.72 * shape(t)));
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        ca = Math.cos(a),
        sa = Math.sin(a);
      let crease = 0;
      for (const fold of options.creases ?? []) {
        const da = Math.atan2(
          Math.sin(a - fold.angle),
          Math.cos(a - fold.angle),
        );
        crease +=
          fold.amplitude *
          Math.exp(-(((t - fold.at - fold.slope * da) / fold.width) ** 2)) *
          Math.exp(-((da / 1.3) ** 4));
      }
      const groove =
        1 -
        (options.groove ?? 0.055) *
          Math.cos(a * 6 + t * 0.8) *
          Math.sin(Math.PI * t);
      const point = p
        .clone()
        .addScaledVector(n, (w + crease) * ca)
        .addScaledVector(b, (d + crease) * sa * groove);
      vertices.push(point.x, point.y, point.z);
    }
  }
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides),
        d = a + sides;
      indices.push(a, b, d, b, b + sides, d);
    }
  const first = vertices.length / 3,
    a = curve.getPoint(0),
    b = curve.getPoint(1);
  vertices.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let j = 0; j < sides; j++) {
    indices.push(first, (j + 1) % sides, j);
    indices.push(
      first + 1,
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
export type FabricFold = {
  height: number;
  angle: number;
  slope: number;
  width: number;
  amplitude: number;
  spread?: number;
};
export function drape(
  g: T.BufferGeometry,
  anchor: { x: number; y: number; z: number },
  folds: FabricFold[],
  waistHeight: number,
) {
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i) - anchor.x,
      y = a.getY(i) - anchor.y,
      z = a.getZ(i) - anchor.z,
      angle = Math.atan2(y, x);
    let displacement = 0;
    for (const f of folds) {
      const da = Math.atan2(
        Math.sin(angle - f.angle),
        Math.cos(angle - f.angle),
      );
      const band = z - f.height - f.slope * da;
      const ridge = Math.exp(-((band / f.width) ** 2)),
        trough = Math.exp(-(((band - f.width * 1.3) / (f.width * 0.8)) ** 2));
      displacement +=
        f.amplitude *
        (ridge - 0.36 * trough) *
        Math.exp(-((da / (f.spread ?? 1.1)) ** 4));
    }
    const flare =
      0.25 *
      Math.sin(angle * 3 + z * 0.2) *
      Math.exp(-(((z - waistHeight) / 3) ** 2));
    const r = Math.hypot(x, y);
    if (r > 1) {
      a.setXYZ(
        i,
        anchor.x + x * (1 + (displacement + flare) / r),
        anchor.y + y * (1 + (displacement + flare) / r),
        anchor.z + z,
      );
    }
  }
  g.computeVertexNormals();
  return g;
}
