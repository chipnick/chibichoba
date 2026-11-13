import * as T from "three";
import { Quality } from "./solids";
export type Section = {
  z: number;
  rx: number;
  ry: number;
  x?: number;
  y?: number;
};
// A sewn, closed surface following an art-directed cross-section profile.
// Different front/back fullness, squareness and shallow folds define fabric and lasts.
export function sculpt(
  sections: Section[],
  q: Quality = "preview",
  options: { power?: number; fold?: number; front?: number } = {},
) {
  const sides = q === "export" ? 48 : 32,
    steps = (sections.length - 1) * 3;
  const pos: number[] = [],
    idx: number[] = [];
  const power = options.power ?? 0.75;
  const value = (i: number, key: keyof Section) =>
    sections[Math.max(0, Math.min(sections.length - 1, i))][key] ?? 0;
  function sample(t: number, key: keyof Section) {
    const i = Math.min(sections.length - 2, Math.floor(t)),
      f = t - i;
    const p0 = value(i - 1, key),
      p1 = value(i, key),
      p2 = value(i + 1, key),
      p3 = value(i + 2, key);
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * f +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
        (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f)
    );
  }
  const signed = (v: number) => Math.sign(v) * Math.abs(v) ** power;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (sections.length - 1),
      rx = Math.max(0.05, sample(t, "rx")),
      ry = Math.max(0.05, sample(t, "ry")),
      z = sample(t, "z"),
      cx = sample(t, "x"),
      cy = sample(t, "y");
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const fold =
        1 +
        (options.fold ?? 0) *
          Math.sin(a * 5 + t * 1.7) *
          Math.sin((Math.PI * i) / steps) ** 2;
      pos.push(
        cx + rx * signed(Math.cos(a)) * fold,
        cy +
          ry *
            signed(Math.sin(a)) *
            fold *
            (Math.sin(a) < 0 ? (options.front ?? 1) : 1),
        z,
      );
    }
  }
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides),
        d = a + sides,
        c = b + sides;
      idx.push(a, b, d, b, c, d);
    }
  const bottom = pos.length / 3;
  pos.push(
    value(0, "x"),
    value(0, "y"),
    value(0, "z"),
    value(sections.length - 1, "x"),
    value(sections.length - 1, "y"),
    value(sections.length - 1, "z"),
  );
  for (let j = 0; j < sides; j++) {
    idx.push(bottom, (j + 1) % sides, j);
    idx.push(bottom + 1, steps * sides + j, steps * sides + ((j + 1) % sides));
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function panel(points: T.Vector2[], depth: number) {
  const s = new T.Shape(points);
  return new T.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.35,
    bevelThickness: 0.3,
    bevelSegments: 3,
    curveSegments: 16,
  });
}
