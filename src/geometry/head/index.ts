import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { ellipsoid, part, Part, Quality } from "../primitives/solids";
import { tube } from "../primitives/surface";
import { deformUnit, headFrame, HEAD_SCALE } from "../anatomy/head";
/**
 * Front surface depth (y) of the head at (x, z) relative to the head centre.
 * World millimetres by default; generators that work in head design space
 * (face, accessories) pass `scale = 1`.
 */
export function headPoint(
  h: CharacterConfig["head"],
  x: number,
  z: number,
  scale = HEAD_SCALE,
) {
  return headFrame(h, 0, scale).frontY(x, z);
}
export function generateHead({
  head: h,
  z,
  skin,
  q,
  ears = false,
}: {
  head: CharacterConfig["head"];
  z: number;
  skin: string;
  q: Quality;
  /** Add ears (engine 8): only for hairstyles that leave them uncovered. */
  ears?: boolean;
}) {
  const s = HEAD_SCALE;
  const parts: Part[] = [
    {
      ...part(
        "Sculpted head",
        "Head",
        ellipsoid(
          [0, 0, z],
          [(h.width / 2) * s, (h.depth / 2) * s, (h.height / 2) * s],
          q,
          (p) => deformUnit(h, p),
          // Engine 8: a finer sphere so the head no longer shows facets.
          q === "export" ? [96, 72] : [48, 36],
        ),
        skin,
      ),
      materialSlot: "skin",
    },
  ];
  if (ears) parts.push(...generateEars(h, z, skin, q));
  return parts;
}
/**
 * Small stylised ears (engine 8). Each ear is a rounded shell half sunk into
 * the head with a raised helix rim running from the front of the top, over
 * the back, down to the lobe. They sit on the deformed head surface just
 * below the side hairline, between the eye line and the nose, a little
 * behind the side of the head, with the top leaning back. They stand ~1.2 mm
 * proud of the skin; the Blender head build fuses them into the skull.
 */
export function generateEars(
  h: CharacterConfig["head"],
  z: number,
  skin: string,
  q: Quality,
) {
  const hf = headFrame(h, z);
  const parts: Part[] = [];
  for (const side of [-1, 1] as const) {
    const theta = side * (Math.PI / 2 + 0.14),
      phi = 1.9;
    const p0 = hf.at(theta, phi),
      n = hf.normal(theta, phi);
    // Tangent frame: up along the surface, `front` towards the face (-Y).
    const up = new T.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize();
    const front = up.clone().cross(n).normalize();
    if (front.y > 0) front.negate();
    // Lean the top of the ear back by ~12 degrees.
    const tilt = 0.21;
    const v = up
      .clone()
      .multiplyScalar(Math.cos(tilt))
      .addScaledVector(front, -Math.sin(tilt));
    const u = v.clone().cross(n).normalize();
    if (u.y > 0) u.negate();
    const local = (a: number, b: number, c: number) =>
      p0.clone().addScaledVector(u, a).addScaledVector(v, b).addScaledVector(n, c);
    const basis = new T.Matrix4().makeBasis(u, v, n);
    const shell = new T.SphereGeometry(1, q === "export" ? 40 : 20, q === "export" ? 28 : 14);
    shell.scale(1.55, 2.5, 1.0);
    shell.applyMatrix4(basis);
    const c0 = local(0, 0, 0.2);
    shell.translate(c0.x, c0.y, c0.z);
    const label = side < 0 ? "R" : "L";
    parts.push({ ...part("Ear " + label, "Head", shell, skin), materialSlot: "skin" });
    // Helix rim: from the front of the top, over the back, down to the lobe.
    const rim = Array.from({ length: 12 }, (_, i) => {
      const t = ((50 + (i / 11) * 215) * Math.PI) / 180;
      return local(1.28 * Math.cos(t), 2.2 * Math.sin(t), 0.72 - 0.1 * (i / 11));
    });
    parts.push({
      ...part(
        "Ear helix " + label,
        "Head",
        tube(rim, {
          sides: q === "export" ? 16 : 10,
          steps: q === "export" ? 36 : 18,
          radius: (t) => 0.45 + 0.08 * Math.sin(Math.PI * t),
          roundStart: 0.15,
          roundEnd: 0.2,
        }),
        skin,
      ),
      materialSlot: "skin",
    });
  }
  return parts;
}
