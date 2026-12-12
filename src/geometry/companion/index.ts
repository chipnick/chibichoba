import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { ellipsoid, part, Part, Quality } from "../primitives/solids";
import { tube } from "../primitives/surface";
/**
 * Companions: a little pet or keepsake standing on the plinth beside the
 * figure. Everything is built from closed solids that overlap each other and
 * sink 0.3 mm into the plinth, so the print fuses into one body.
 *
 * Millimeters, Z up, front toward -Y (see solids.ts). Each design is modeled
 * around its own origin on the floor and then moved beside the shoes.
 */
export type CompanionKind = CharacterConfig["companion"]["kind"];
const EYE = "#2b2524",
  NOSE = "#cf7f86",
  LEAF = "#6f9a5b",
  PAGES = "#f3ecdc",
  COFFEE = "#6b4630";
const SCALE = 1.15;
/** Clear space the companion needs beside the shoes (default figure). */
export const COMPANION_MIN_DIAMETER = 56;
/** Shoes reach ~12.7 mm to each side: stay this far from the centre. */
const SHOE_CLEARANCE = 13.4;
/** Where the companion stands: beside the shoes, a little forward. */
export function companionAnchor(c: CharacterConfig) {
  const r = c.base.diameter / 2,
    side = c.companion.side === "left" ? -1 : 1;
  // Shoes reach ~12.7 mm to each side; companions are ~12.5 mm wide.
  const x = side * Math.max(20, Math.min(r - 7.5, 24));
  return new T.Vector3(x, -3, c.base.height - 0.3);
}
type Build = (q: Quality) => Part[];
const fur = (name: string, g: T.BufferGeometry, c: string): Part => ({
  ...part(name, "Companion", g, c),
  materialSlot: "companion",
});
const accent = (name: string, g: T.BufferGeometry, c: string): Part => ({
  ...part(name, "Companion", g, c),
  materialSlot: "companionAccent",
});
const fixed = (name: string, g: T.BufferGeometry, color: string): Part =>
  part(name, "Companion", g, color);
/**
 * Sitting pear-shaped body: wider toward the floor, the underside flattened
 * (compressed below 75 % of the radius) and resting on z = 0.
 */
const sittingBody = (q: Quality, r: [number, number, number]) =>
  ellipsoid([0, 0.6, r[2] * 0.8375], r, q, (v) => {
    const k = 1 + 0.2 * Math.max(0, -v.z);
    v.x *= k;
    v.y *= k;
    if (v.z < -0.75) v.z = -0.75 + (v.z + 0.75) * 0.35;
  });
function eyes(q: Quality, z: number, y: number, spacing: number) {
  return [-1, 1].map((s) =>
    fixed(
      "Companion eye " + s,
      ellipsoid([s * spacing, y, z], [0.62, 0.42, 0.78], q, undefined, [14, 10]),
      EYE,
    ),
  );
}
function cone(
  base: T.Vector3,
  tip: T.Vector3,
  radius: number,
  q: Quality,
) {
  const h = tip.distanceTo(base);
  const g = new T.ConeGeometry(radius, h, q === "export" ? 24 : 16, 1);
  g.translate(0, h / 2, 0);
  g.applyQuaternion(
    new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      tip.clone().sub(base).normalize(),
    ),
  );
  g.translate(base.x, base.y, base.z);
  return g;
}
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const cat: Build = (q) => [
  fur("Cat body", sittingBody(q, [3.6, 3.3, 4.4]), "#e3a466"),
  fur("Cat head", ellipsoid([0, -0.6, 10.6], [4.5, 3.9, 3.7], q), "#e3a466"),
  ...[-1, 1].map((s) =>
    fur(
      "Cat ear " + s,
      cone(v(s * 2.6, -0.4, 12.6), v(s * 3.5, -0.2, 15.7), 1.6, q),
      "#e3a466",
    ),
  ),
  accent("Cat muzzle", ellipsoid([0, -3.7, 9.6], [1.9, 1.0, 1.25], q), "#f4e3cc"),
  accent("Cat chest", ellipsoid([0, -2.3, 5.2], [2.2, 1.4, 2.8], q), "#f4e3cc"),
  ...[-1, 1].map((s) =>
    accent(
      "Cat paw " + s,
      ellipsoid([s * 1.5, -2.9, 0.95], [1.15, 1.5, 0.95], q),
      "#f4e3cc",
    ),
  ),
  fur(
    "Cat tail",
    tube([v(-1.2, 3.4, 1.3), v(-3.8, 2.6, 1.0), v(-4.7, -0.2, 1.0), v(-3.6, -2.6, 1.3)], {
      sides: q === "export" ? 16 : 12,
      steps: 24,
      radius: (t) => 1.0 - 0.15 * t,
      roundStart: 0.08,
      roundEnd: 0.12,
    }),
    "#e3a466",
  ),
  ...eyes(q, 10.9, -4.05, 1.55),
  fixed("Cat nose", ellipsoid([0, -4.6, 10.0], [0.5, 0.35, 0.36], q, undefined, [12, 8]), NOSE),
];
const puppy: Build = (q) => [
  fur("Puppy body", sittingBody(q, [3.7, 3.5, 4.3]), "#e3a466"),
  fur("Puppy head", ellipsoid([0, -0.6, 10.5], [4.3, 3.9, 3.8], q), "#e3a466"),
  accent("Puppy snout", ellipsoid([0, -3.9, 9.4], [2.1, 1.7, 1.5], q), "#f4e3cc"),
  ...[-1, 1].map((s) =>
    fur(
      "Puppy ear " + s,
      tube([v(s * 3.2, -0.2, 12.6), v(s * 4.6, -0.3, 11.2), v(s * 4.7, -0.6, 8.6)], {
        sides: q === "export" ? 20 : 14,
        steps: 16,
        up: v(0, -1, 0),
        aspect: () => 0.5,
        radius: (t) => 1.75 - 0.35 * t,
        roundStart: 0.15,
        roundEnd: 0.35,
      }),
      "#e3a466",
    ),
  ),
  accent("Puppy chest", ellipsoid([0, -2.4, 5.1], [2.3, 1.4, 2.7], q), "#f4e3cc"),
  ...[-1, 1].map((s) =>
    accent(
      "Puppy paw " + s,
      ellipsoid([s * 1.6, -3.0, 0.95], [1.2, 1.6, 0.95], q),
      "#f4e3cc",
    ),
  ),
  fur(
    "Puppy tail",
    tube([v(0, 3.6, 2.0), v(0.3, 5.0, 3.2), v(0.9, 5.4, 4.8)], {
      sides: 12,
      steps: 12,
      radius: (t) => 1.0 - 0.25 * t,
      roundStart: 0.1,
      roundEnd: 0.3,
    }),
    "#e3a466",
  ),
  ...eyes(q, 11.4, -3.95, 1.6),
  fixed("Puppy nose", ellipsoid([0, -5.5, 10.0], [0.75, 0.5, 0.55], q, undefined, [12, 8]), EYE),
];
const bunny: Build = (q) => [
  fur("Bunny body", sittingBody(q, [3.5, 3.6, 4.0]), "#e3a466"),
  fur("Bunny head", ellipsoid([0, -0.7, 9.6], [3.9, 3.5, 3.4], q), "#e3a466"),
  ...[-1, 1].map((s) =>
    fur(
      "Bunny ear " + s,
      tube([v(s * 1.3, 0, 11.8), v(s * 1.9, 0.3, 14.6), v(s * 2.2, 0.9, 17.4)], {
        sides: q === "export" ? 20 : 14,
        steps: 16,
        up: v(0, -1, 0),
        aspect: () => 0.55,
        radius: (t) => 1.15 + 0.2 * Math.sin(Math.PI * t),
        roundStart: 0.1,
        roundEnd: 0.3,
      }),
      "#e3a466",
    ),
  ),
  accent("Bunny cheeks", ellipsoid([0, -3.4, 8.7], [1.9, 1.0, 1.2], q), "#f4e3cc"),
  accent("Bunny tail", ellipsoid([0, 4.0, 2.2], [1.5, 1.4, 1.5], q), "#f4e3cc"),
  ...[-1, 1].map((s) =>
    accent(
      "Bunny foot " + s,
      ellipsoid([s * 1.7, -2.6, 0.8], [1.2, 2.0, 0.8], q),
      "#f4e3cc",
    ),
  ),
  ...eyes(q, 10.0, -3.6, 1.45),
  fixed("Bunny nose", ellipsoid([0, -4.35, 9.2], [0.45, 0.32, 0.34], q, undefined, [12, 8]), NOSE),
];
const teddy: Build = (q) => [
  fur("Teddy body", sittingBody(q, [3.7, 3.3, 4.0]), "#e3a466"),
  fur("Teddy head", ellipsoid([0, -0.4, 10.2], [4.2, 3.7, 3.6], q), "#e3a466"),
  ...[-1, 1].map((s) =>
    fur("Teddy ear " + s, ellipsoid([s * 3.2, 0, 13.1], [1.5, 1.0, 1.5], q), "#e3a466"),
  ),
  ...[-1, 1].map((s) =>
    accent("Teddy inner ear " + s, ellipsoid([s * 3.2, -0.55, 13.1], [0.9, 0.6, 0.9], q), "#f4e3cc"),
  ),
  accent("Teddy muzzle", ellipsoid([0, -3.6, 9.3], [1.9, 1.2, 1.4], q), "#f4e3cc"),
  accent("Teddy belly", ellipsoid([0, -2.3, 4.6], [2.3, 1.3, 2.5], q), "#f4e3cc"),
  ...[-1, 1].map((s) =>
    fur(
      "Teddy arm " + s,
      tube([v(s * 3.2, -0.6, 6.8), v(s * 3.9, -1.8, 4.6), v(s * 3.1, -2.6, 3.0)], {
        sides: 14,
        steps: 12,
        radius: () => 1.25,
        roundStart: 0.2,
        roundEnd: 0.3,
      }),
      "#e3a466",
    ),
  ),
  ...[-1, 1].map((s) =>
    fur(
      "Teddy leg " + s,
      tube([v(s * 1.8, -0.5, 1.3), v(s * 2.1, -3.6, 1.2)], {
        sides: 16,
        steps: 8,
        radius: () => 1.45,
        roundStart: 0.25,
        roundEnd: 0.25,
      }),
      "#e3a466",
    ),
  ),
  ...[-1, 1].map((s) =>
    // Paw pads on the rounded tip of each leg (the centre sits inside the leg).
    accent("Teddy sole " + s, ellipsoid([s * 2.08, -3.45, 1.22], [1.05, 0.45, 1.05], q), "#f4e3cc"),
  ),
  ...eyes(q, 10.9, -3.45, 1.5),
  fixed("Teddy nose", ellipsoid([0, -4.75, 9.8], [0.62, 0.4, 0.45], q, undefined, [12, 8]), EYE),
];
/** Lathe solid from a profile of [radius, z] pairs, closed at both ends. */
function lathe(profile: [number, number][], q: Quality) {
  const pts = [
    new T.Vector2(0, profile[0][1]),
    ...profile.map(([r, z]) => new T.Vector2(r, z)),
    new T.Vector2(0, profile[profile.length - 1][1]),
  ];
  const g = new T.LatheGeometry(pts, q === "export" ? 48 : 32);
  g.rotateX(Math.PI / 2);
  return g;
}
const plant: Build = (q) => {
  const parts: Part[] = [
    fur(
      "Plant pot",
      lathe(
        [
          [3.6, 0],
          [4.1, 0.3],
          [4.6, 5.6],
          [5.3, 5.8],
          [5.4, 7.2],
          [4.9, 7.4],
        ],
        q,
      ),
      "#c46f4e",
    ),
    fixed("Plant soil", lathe([[4.6, 6.6], [4.6, 7.0], [4.2, 7.15]], q), "#5c4334"),
  ];
  // A rosette of plump succulent leaves.
  const leaves = [
    [0, 0, 11.8, 1.6, 1.6, 3.6],
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return [Math.cos(a) * 2.3, Math.sin(a) * 2.3, 9.4, 1.6, 1.6, 3.2, a];
    }),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return [Math.cos(a) * 3.6, Math.sin(a) * 3.6, 8.1, 1.7, 1.7, 2.8, a];
    }),
  ];
  leaves.forEach(([x, y, z, rx, ry, rz, a], i) => {
    const g = ellipsoid([0, 0, 0], [rx, ry, rz], q, undefined, [16, 12]);
    // Lean outward from the centre of the rosette.
    const lean = Math.hypot(x, y) > 3 ? 0.85 : Math.hypot(x, y) > 1 ? 0.45 : 0;
    g.applyQuaternion(
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(-Math.sin(a ?? 0), Math.cos(a ?? 0), 0),
        lean,
      ),
    );
    g.translate(x, y, z);
    parts.push(fixed("Plant leaf " + i, g, LEAF));
  });
  return parts;
};
function roundedBox(w: number, d: number, h: number, r: number, z: number) {
  const s = new T.Shape(),
    x = w / 2 - r,
    y = d / 2 - r;
  s.moveTo(-x, -d / 2);
  s.lineTo(x, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -y);
  s.lineTo(w / 2, y);
  s.quadraticCurveTo(w / 2, d / 2, x, d / 2);
  s.lineTo(-x, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, y);
  s.lineTo(-w / 2, -y);
  s.quadraticCurveTo(-w / 2, -d / 2, -x, -d / 2);
  const b = Math.min(0.4, h / 4);
  const g = new T.ExtrudeGeometry(s, {
    depth: h - 2 * b,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  g.translate(0, 0, z + b);
  return g;
}
const books: Build = () => {
  const parts: Part[] = [];
  const stack = [
    { w: 10.2, d: 7.4, h: 2.6, a: 0.05, slot: "companion" },
    { w: 9.4, d: 6.9, h: 2.3, a: -0.12, slot: "companionAccent" },
    { w: 8.6, d: 6.4, h: 2.4, a: 0.16, slot: "companion" },
  ];
  let z = 0;
  stack.forEach((b, i) => {
    const cover = roundedBox(b.w, b.d, b.h, 0.6, z);
    cover.rotateZ(b.a);
    parts.push({
      ...part("Book " + i, "Companion", cover, "#e3a466"),
      materialSlot: b.slot,
    });
    // Page block peeking out on three sides.
    const pages = roundedBox(b.w - 0.9, b.d - 0.5, b.h - 0.9, 0.2, z + 0.45);
    pages.translate(0.65, 0, 0);
    pages.rotateZ(b.a);
    parts.push(fixed("Book pages " + i, pages, PAGES));
    z += b.h - 0.12;
  });
  return parts;
};
const mug: Build = (q) => [
  fur(
    "Mug",
    lathe(
      [
        [3.7, 0],
        [4.1, 0.35],
        [4.25, 4.5],
        [4.15, 8.8],
        [3.85, 9.0],
      ],
      q,
    ),
    "#e3a466",
  ),
  fixed("Mug coffee", lathe([[3.75, 8.2], [3.75, 8.85], [3.4, 8.95]], q), COFFEE),
  fur(
    "Mug handle",
    tube([v(3.9, 0, 7.2), v(6.2, 0, 6.9), v(6.6, 0, 4.6), v(5.6, 0, 2.6), v(3.9, 0, 2.6)], {
      sides: 14,
      steps: 24,
      up: v(0, 1, 0),
      aspect: () => 0.7,
      radius: () => 0.9,
      roundStart: 0.1,
      roundEnd: 0.1,
    }),
    "#e3a466",
  ),
  accent("Mug heart", heart(q).translate(0, -4.1, 4.6), "#f4e3cc"),
];
function heart(q: Quality) {
  const s = new T.Shape();
  s.moveTo(0, -1.25);
  s.bezierCurveTo(-0.4, -0.85, -1.6, -0.2, -1.6, 0.6);
  s.bezierCurveTo(-1.6, 1.35, -0.6, 1.6, 0, 0.9);
  s.bezierCurveTo(0.6, 1.6, 1.6, 1.35, 1.6, 0.6);
  s.bezierCurveTo(1.6, -0.2, 0.4, -0.85, 0, -1.25);
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.5,
    bevelEnabled: true,
    bevelSize: 0.15,
    bevelThickness: 0.15,
    bevelSegments: 2,
    curveSegments: q === "export" ? 16 : 10,
  });
  g.rotateX(Math.PI / 2);
  return g;
}
const ball: Build = (q) => {
  // Resting on a small flat (the lowest 10 % of the sphere) so it prints.
  const R = 5,
    cz = R * 0.9;
  const parts: Part[] = [
    fur(
      "Ball",
      ellipsoid([0, 0, cz], [R, R, R], q, (v) => {
        if (v.z < -0.9) v.z = -0.9;
      }),
      "#e3a466",
    ),
  ];
  // Twelve pentagon patches at the icosahedron's vertices.
  const ico = new T.IcosahedronGeometry(1, 0);
  const pos = ico.attributes.position,
    seen: T.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const d = new T.Vector3().fromBufferAttribute(pos, i).normalize();
    if (seen.some((s) => s.distanceTo(d) < 1e-3)) continue;
    seen.push(d);
    const g = new T.CylinderGeometry(1.55, 1.55, 0.7, 5, 1);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d),
    );
    const c = d.clone().multiplyScalar(R - 0.15);
    g.translate(c.x, c.y, c.z + cz);
    // Patches on the underside would sit inside the plinth.
    if (c.z + cz > 1.2) parts.push(fixed("Ball patch " + i, g, "#2b2b2e"));
    else g.dispose();
  }
  ico.dispose();
  return parts;
};
const builders: Record<Exclude<CompanionKind, "none">, Build> = {
  cat,
  puppy,
  bunny,
  teddy,
  plant,
  books,
  mug,
  ball,
};
export function generateCompanion(c: CharacterConfig, q: Quality): Part[] {
  const kind = c.companion.kind;
  if (kind === "none" || c.keychain.enabled) return [];
  const at = companionAnchor(c);
  // Turned a little toward the figure (and so toward the viewer's centre).
  const turn = (c.companion.side === "left" ? 1 : -1) * 0.35;
  const parts = builders[kind](q);
  for (const p of parts) {
    // Modeled at 1:1 with a ~15 mm cat; shown a touch larger for presence.
    p.geometry.scale(SCALE, SCALE, SCALE);
    p.geometry.rotateZ(turn);
  }
  const { x, k } = fitBeside(parts, c, at);
  for (const p of parts) {
    if (k < 1) p.geometry.scale(k, k, k);
    p.geometry.translate(x, at.y, at.z);
    p.geometry.computeVertexNormals();
  }
  return parts;
}
/**
 * Where the companion fits between the shoes and the plinth's flat top, and
 * how much it must shrink to fit there. It keeps the preferred spot when it
 * can; wide designs move toward the shoes, then shrink a little. Scaling is
 * about the floor point, so the companion still sinks into the plinth.
 */
function fitBeside(parts: Part[], c: CharacterConfig, at: T.Vector3) {
  const side = Math.sign(at.x) || 1,
    edge = c.base.diameter / 2 - c.base.bevel;
  // Footprint with x measured outward from the figure.
  const out: number[] = [],
    ys: number[] = [];
  for (const p of parts) {
    const pos = p.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      out.push(side * pos.getX(i));
      ys.push(pos.getY(i));
    }
  }
  let inner = Infinity;
  for (const o of out) inner = Math.min(inner, o);
  const reach = (x: number, k: number) => {
    let m = 0;
    for (let i = 0; i < out.length; i++)
      m = Math.max(m, Math.hypot(x + out[i] * k, at.y + ys[i] * k));
    return m;
  };
  let x = Math.abs(at.x),
    k = 1;
  for (; k > 0.6; k *= 0.97) {
    x = Math.max(Math.abs(at.x), SHOE_CLEARANCE - inner * k);
    for (let i = 0; i < 6; i++) {
      const over = reach(x, k) - edge;
      if (over <= 0) break;
      x -= over + 0.01;
    }
    if (x + inner * k >= SHOE_CLEARANCE - 1e-6 && reach(x, k) <= edge) break;
  }
  return { x: side * x, k };
}
