import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, Part, Quality } from "../primitives/solids";
import { ribbon } from "../primitives/organic";
export type HairParams = { config: CharacterConfig; z: number; q: Quality };
export type HairPlugin = (p: HairParams) => Part[];
const registry = new Map<string, HairPlugin>();
export function registerHairstyle(name: string, generator: HairPlugin) {
  registry.set(name, generator);
}
// The embedded root volume follows the skull; it is deliberately concealed by sculpted tresses.
function rootVolume(p: HairParams, drop: number, fullness = 0) {
  const { config: c, z, q } = p,
    h = c.head,
    n =
      p.config.hair.style === "curly"
        ? q === "export"
          ? 128
          : 80
        : q === "export"
          ? 80
          : 56,
    rings =
      p.config.hair.style === "curly"
        ? q === "export"
          ? 52
          : 32
        : q === "export"
          ? 26
          : 18,
    pos: number[] = [0, 1, z + h.height / 2 + c.hair.volume],
    idx: number[] = [];
  for (let i = 1; i <= rings; i++)
    for (let j = 0; j < n; j++) {
      const t = i / rings,
        a = (j / n) * Math.PI * 2,
        front = Math.max(0, -Math.sin(a)),
        phi = t * (1.71 - 0.7 * front ** 6),
        r = Math.sin(phi);
      const lower = drop * (1 - front ** 4) * t ** 5;
      pos.push(
        (h.width / 2 + c.hair.volume + fullness) * r * Math.cos(a),
        1 + (h.depth / 2 + c.hair.volume + fullness * 0.7) * r * Math.sin(a),
        z + (h.height / 2 + c.hair.volume) * Math.cos(phi) - lower,
      );
    }
  for (let j = 0; j < n; j++) idx.push(0, 1 + j, 1 + ((j + 1) % n));
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = 1 + i * n + j,
        b = 1 + i * n + ((j + 1) % n),
        d = a + n;
      idx.push(a, d, b, b, d, b + n);
    }
  const end = pos.length / 3;
  pos.push(0, 1, z + 3);
  for (let j = 0; j < n; j++)
    idx.push(end, 1 + (rings - 1) * n + ((j + 1) % n), 1 + (rings - 1) * n + j);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function author(p: HairParams, drop: number, fullness = 0) {
  return [
    part(
      "Sculpted hair silhouette",
      "Hair",
      rootVolume(p, drop, fullness),
      p.config.hair.color,
    ),
  ];
}
// All control points below are in head-normalized sculpting space, independent of the editor.
function tress(
  p: HairParams,
  parts: Part[],
  name: string,
  points: number[][],
  w: number,
  d = 1.55,
  options: Parameters<typeof ribbon>[4] = {},
) {
  const h = p.config.head;
  parts.push(
    part(
      name,
      "Hair",
      ribbon(
        points.map(([x, y, z]) => [
          (x * h.width) / 40,
          (y * h.depth) / 34,
          p.z + (z * h.height) / 42,
        ]),
        (w * h.width) / 40,
        d,
        p.q,
        options,
      ),
      p.config.hair.color,
    ),
  );
}
function parting(p: HairParams, parts: Part[], direction = 1) {
  // Two sweeping sheets frame a visible part; they are not identical radial fingers.
  tress(
    p,
    parts,
    "Swept left fringe",
    [
      [3 * direction, -3, 22],
      [-4 * direction, -10, 20],
      [-11 * direction, -15, 13],
      [-18 * direction, -10, 7],
    ],
    5.3,
    2.2,
    { taper: [0.35, 0.9, 1, 0.7, 0.06] },
  );
  tress(
    p,
    parts,
    "Swept right fringe",
    [
      [5 * direction, -2, 22],
      [11 * direction, -8, 20],
      [17 * direction, -9, 14],
      [20 * direction, -2, 6],
    ],
    4.8,
    2.1,
    { taper: [0.3, 0.8, 1, 0.64, 0.05] },
  );
}
function shortStraight(p: HairParams) {
  const parts = author(p, 0, -0.35);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 6.5;
    tress(
      p,
      parts,
      "Cut fringe " + i,
      [
        [x * 0.5, -2, 22],
        [x, -13, 18],
        [x - 1, -17, 9 + (i % 2) * 1],
      ],
      4,
      1.1,
      { taper: [0.5, 1, 1, 0.8, 0.22] },
    );
  }
  return parts;
}
function messy(p: HairParams) {
  const parts = author(p, -1, 1);
  const locks = [
    [
      [2, 0, 22],
      [-5, -10, 25],
      [-15, -16, 13],
      [-18, -10, 7],
    ],
    [
      [3, 1, 22],
      [9, -7, 27],
      [15, -13, 21],
      [18, -12, 12],
    ],
    [
      [0, 2, 22],
      [-10, 2, 26],
      [-23, -3, 14],
      [-24, -7, 7],
    ],
    [
      [1, 4, 22],
      [13, 6, 25],
      [23, 2, 16],
      [25, -1, 10],
    ],
    [
      [3, -3, 22],
      [1, -15, 20],
      [-4, -19, 11],
      [-9, -17, 7],
    ],
  ];
  locks.forEach((points, i) =>
    tress(p, parts, "Tousled layer " + i, points, 4.8, 1.8),
  );
  return parts;
}
function waves(p: HairParams) {
  const parts = author(p, 10, 0.2);
  parting(p, parts);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = -5 + i * 9;
      tress(
        p,
        parts,
        "Shoulder wave " + s + i,
        [
          [s * (15 - i), y * 0.5, 19],
          [s * (21 + i * 0.8), y - 2, 7],
          [s * (19 + i), y - 3, -4],
          [s * (21 - i), y - 1, -12],
          [s * (17 - i), y - 4, -18],
        ],
        4.2 - i * 0.25,
        2,
        { taper: [0.45, 0.95, 1, 0.85, 0.08] },
      );
    }
  }
  return parts;
}
function longStraight(p: HairParams) {
  const parts = author(p, 20, 0.1);
  parting(p, parts);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const y = -6 + i * 7;
      tress(
        p,
        parts,
        "Long flowing layer " + s + i,
        [
          [s * (8 + i * 0.6), y * 0.3, 19],
          [s * (18 + i * 0.2), y, 6],
          [s * (20 + i * 0.5), y + 1, -10],
          [s * (18 + i * 0.3), y - 1, -27 - i * 0.8],
        ],
        3.6,
        1.65,
        { taper: [0.4, 1, 1, 0.95, 0.1] },
      );
    }
  return parts;
}
function bob(p: HairParams) {
  const parts = author(p, 8, 1.5);
  parting(p, parts, -1);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const y = -7 + i * 9;
      tress(
        p,
        parts,
        "Turned-under bob " + s + i,
        [
          [s * (12 + i), y * 0.4, 20],
          [s * (22 + i * 0.3), y, 5],
          [s * (21 + i * 0.4), y, -9],
          [s * 17, y - 2, -13],
        ],
        4.3,
        2,
        { taper: [0.4, 1, 1, 0.92, 0.24] },
      );
    }
  return parts;
}
function curly(p: HairParams) {
  const g = rootVolume(p, 7, 0.6),
    positions = g.attributes.position;
  const n = p.q === "export" ? 128 : 80,
    rings = p.q === "export" ? 52 : 32;
  // One continuous curl cloud: lobed volume and carved spiral relief, not separate tubes.
  for (let row = 1; row <= rings; row++)
    for (let column = 0; column < n; column++) {
      const t = row / rings,
        a = (column / n) * Math.PI * 2;
      let puff = 0;
      for (let band = 0; band < 4; band++) {
        const center = 0.25 + band * 0.23,
          count = 6 + band * 2;
        for (let k = 0; k < count; k++) {
          const theta = (k / count) * Math.PI * 2 + (band % 2) * 0.28;
          const da =
              Math.atan2(Math.sin(a - theta), Math.cos(a - theta)) / 0.26,
            dt = (t - center) / 0.135,
            r = Math.hypot(da, dt),
            envelope = Math.exp(-(r * r));
          const spiral = Math.cos(Math.atan2(dt, da) + r * 8.5);
          puff += (3.5 - 0.5 * spiral) * envelope;
        }
      }
      const index = 1 + (row - 1) * n + column,
        x = positions.getX(index),
        y = positions.getY(index) - 1,
        z = positions.getZ(index);
      const r = Math.hypot(x, y),
        front = Math.max(0, -Math.sin(a));
      if (r > 0.1)
        positions.setXYZ(
          index,
          x * (1 + puff / r),
          1 + y * (1 + puff / r),
          z - 3.6 * front ** 5 * t ** 4,
        );
    }
  g.computeVertexNormals();
  const parts = [
    part("Sculpted hair silhouette", "Hair", g, p.config.hair.color),
  ];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2,
      front = Math.sin(a) < -0.45;
    const er = [Math.cos(a), Math.sin(a) * 0.88],
      et = [-Math.sin(a), Math.cos(a)];
    const point = (r: number, t: number, z: number) => [
      er[0] * r + et[0] * t,
      er[1] * r + et[1] * t,
      z,
    ];
    tress(
      p,
      parts,
      "Sculpted coiled lock " + i,
      [
        point(14, -1, 18),
        point(21, -4, front ? 17 : 10),
        point(26, 0, front ? 13 : 3),
        point(23, 5, front ? 9 : -4),
        point(19, 2, front ? 8 : -3),
      ],
      4.1,
      2.65,
      { taper: [0.7, 1, 1, 0.9, 0.5], groove: 0.1 },
    );
  }
  return parts;
}
function ponytail(p: HairParams) {
  const parts = author(p, 0, -0.2);
  parting(p, parts);
  tress(
    p,
    parts,
    "Gathered ponytail body",
    [
      [0, 13, 17],
      [2, 24, 19],
      [8, 27, 7],
      [10, 25, -8],
      [4, 19, -24],
    ],
    7,
    4,
    { taper: [0.6, 0.9, 1, 0.8, 0.09] },
  );
  for (const s of [-1, 1])
    tress(
      p,
      parts,
      "Ponytail folded layer " + s,
      [
        [s * 3, 15, 18],
        [s * 5 + 2, 24, 14],
        [s * 4 + 8, 26, -3],
        [s * 3 + 4, 20, -22],
      ],
      3.8,
      2,
      { taper: [0.4, 1, 1, 0.6, 0.08] },
    );
  return parts;
}
function sidePart(p: HairParams) {
  const parts = author(p, 0, 0.5);
  parting(p, parts);
  tress(
    p,
    parts,
    "Side-part crown sweep",
    [
      [6, 3, 22],
      [1, -9, 25],
      [-12, -16, 18],
      [-21, -9, 8],
    ],
    7,
    1.7,
  );
  for (const s of [-1, 1])
    tress(
      p,
      parts,
      "Tucked sideburn " + s,
      [
        [s * 13, 1, 19],
        [s * 20, -3, 10],
        [s * 19, -5, 1],
      ],
      3,
      1.2,
    );
  return parts;
}
function layered(p: HairParams) {
  const parts = author(p, 4, 0.5);
  parting(p, parts);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const y = -4 + i * 6;
      tress(
        p,
        parts,
        "Feathered outward layer " + s + i,
        [
          [s * 10, y * 0.5, 21],
          [s * 20, y, 13 - i],
          [s * (24 + i * 0.6), y - 2, 2 - i * 3],
          [s * (27 - i * 0.5), y - 1, -2 - i * 3],
        ],
        3.9 - i * 0.2,
        1.7,
        { taper: [0.4, 1, 1, 0.75, 0.06] },
      );
    }
  return parts;
}
for (const [name, generator] of Object.entries({
  "short straight": shortStraight,
  "short messy": messy,
  "short wavy": waves,
  "long straight": longStraight,
  curly,
  bob,
  ponytail,
  "side parted": sidePart,
  layered,
}))
  registerHairstyle(name, generator);
export function generateHair(p: HairParams) {
  const g = registry.get(p.config.hair.style);
  if (!g) throw Error("Unregistered hairstyle");
  return g(p);
}
