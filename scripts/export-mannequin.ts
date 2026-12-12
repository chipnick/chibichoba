/**
 * Export the base mannequin for the Blender kit (engine 8).
 *
 * The mannequin is the full, nude base figure the kit is sculpted on. It is
 * built from the same `bodyFrame()` / `levels()` numbers the procedural
 * engine uses, so Blender-authored parts and procedural fallbacks share one
 * body and one set of sockets:
 *
 *   assets/blender/mannequin/mannequin.glb   named parts (see below)
 *   assets/blender/mannequin/landmarks.json  sockets + landmarks (mm)
 *
 * GLB positions are written as (x, z, -y), so Blender's glTF importer
 * (which turns glTF Y-up into Blender Z-up) lands them exactly in the
 * engine frame: mm, Z up, front -Y. `scripts/blender/build_mannequin.py`
 * turns this into assets/blender/mannequin.blend.
 *
 * Two arm poses, one per top family:
 *   pocket - jacket / hoodie / bomber: hands in the slash pockets
 *   free   - every other top: relaxed arms beside the body
 */
import { mkdir, writeFile } from "node:fs/promises";
import * as T from "three";
import { defaults, CharacterConfig } from "../src/types/config";
import { bodyFrame, BodyFrame } from "../src/geometry/anatomy/body";
import { HEAD_SCALE } from "../src/geometry/anatomy/head";
import { sockets, landmarks } from "../src/geometry/anatomy/landmarks";
import { levels, generateTorso, generateHands, armCurve } from "../src/geometry/body";
import { generateHead } from "../src/geometry/head";
import { generateBase } from "../src/geometry/base";
import { tube, loft, lerp, smooth } from "../src/geometry/primitives/surface";
import { part, Part } from "../src/geometry/primitives/solids";
import { writeGLB } from "./asset-tools";

const OUT = "assets/blender/mannequin/";
const SKIN = defaults.face.skinColor;
const withTop = (style: CharacterConfig["clothing"]["style"]) => {
  const c = structuredClone(defaults);
  c.clothing.style = style;
  return c;
};
const pocketCfg = withTop("jacket"),
  freeCfg = withTop("t-shirt");
const pocket = bodyFrame(pocketCfg),
  free = bodyFrame(freeCfg);
const l = levels(defaults);
const skin = (name: string, g: T.BufferGeometry): Part => ({
  ...part(name, "Body", g, SKIN),
  materialSlot: "skin",
});
const parts: Part[] = [];

// ---- Torso core: the engine's own core rows, closed at both ends. ----------
{
  const f = pocket,
    z0 = -11,
    z1 = f.H;
  const torso = loft(
    (u, v) => {
      const zr = lerp(z0, z1, v),
        [rx, ry, cy] = f.core(Math.max(zr, -8)),
        // Rounded seat below the core's last row (-8), so the pelvis has no
        // flat cap between the legs.
        dome = zr < -8 ? Math.sqrt(Math.max(0.04, 1 - ((-8 - zr) / 3) ** 2)) : 1,
        a = u * Math.PI * 2,
        ca = Math.cos(a),
        sa = Math.sin(a);
      // Same rounded-rectangle section as the garments (topPoint, no ease).
      return new T.Vector3(
        Math.sign(ca) * Math.abs(ca) ** 0.86 * rx * dome,
        cy + Math.sign(sa) * Math.abs(sa) ** 0.86 * ry * dome,
        l.waist + zr,
      );
    },
    72,
    56,
  );
  parts.push(skin("Torso core", torso));
}
// Neck and head exactly as the engine builds them.
parts.push(...generateTorso({ config: defaults, q: "export" }).map((p) => ({ ...p, name: "Neck" })));
parts.push(
  ...generateHead({ head: defaults.head, z: l.headZ, skin: SKIN, q: "export", ears: true }).map((p) => ({
    ...p,
    name: "Head",
    materialSlot: "skin",
  })),
);

// ---- Legs and feet ------------------------------------------------------------
for (const side of [-1, 1] as const) {
  const g = pocket.leg(side);
  const label = side < 0 ? "R" : "L"; // figure's right is -X
  parts.push(
    skin(
      "Leg " + label,
      tube([g.hip, g.knee, g.ankle], {
        sides: 32,
        steps: 40,
        radius: (t) =>
          lerp(4.6, 3.5, smooth(0, 0.5, t)) - 0.9 * smooth(0.55, 1, t) + 0.25 * Math.exp(-(((t - 0.5) / 0.08) ** 2)),
        roundStart: 0.08,
        roundEnd: 0.1,
      }),
    ),
  );
  // A plain sock-foot that fits inside every shoe last: heel behind the
  // ankle, toe forward, sole on the floor (same placement as shoes.ts).
  const cx = g.ankle.x + side * 0.9,
    heelY = g.ankle.y + 6.0,
    toeY = heelY - 15.5;
  parts.push(
    skin(
      "Foot " + label,
      tube(
        [
          new T.Vector3(cx - side * 0.2, heelY - 1.2, l.floor + 1.6),
          new T.Vector3(cx, g.ankle.y + 0.5, l.floor + 2.4),
          new T.Vector3(cx + side * 0.3, toeY + 4, l.floor + 1.7),
          new T.Vector3(cx + side * 0.3, toeY + 1.4, l.floor + 1.3),
        ],
        {
          sides: 28,
          steps: 30,
          up: new T.Vector3(0, 0, 1),
          aspect: () => 0.72,
          radius: (t) => lerp(2.2, 3.2, smooth(0, 0.45, t)) - 0.6 * smooth(0.75, 1, t),
          roundStart: 0.25,
          roundEnd: 0.3,
        },
      ),
    ),
  );
  // Ankle joint so the leg and foot fuse in the remesh.
  parts.push(
    skin(
      "Ankle " + label,
      tube([g.ankle.clone().add(new T.Vector3(0, 0, 1.5)), new T.Vector3(cx, g.ankle.y + 0.4, l.floor + 2.2)], {
        sides: 24,
        steps: 8,
        radius: () => 2.5,
        roundStart: 0.4,
        roundEnd: 0.4,
      }),
    ),
  );
}

// ---- Arms in both poses --------------------------------------------------------
const armParts = (f: BodyFrame, pose: "pocket" | "free") => {
  const out: Part[] = [];
  for (const side of [-1, 1] as const) {
    const label = side < 0 ? "R" : "L";
    const curve = armCurve(f, side);
    const pts = Array.from({ length: 12 }, (_, i) => curve.getPointAt(i / 11));
    out.push(
      skin(
        `Arm ${pose} ${label}`,
        tube(pts, {
          sides: 28,
          steps: 40,
          radius: (t) => lerp(2.9, 2.0, smooth(0.05, 0.95, t)) + 0.2 * Math.exp(-(((t - 0.5) / 0.1) ** 2)),
          roundStart: 0.06,
          roundEnd: 0.08,
        }),
      ),
    );
    if (pose === "pocket") {
      // Relaxed fist inside the pocket, continuing the forearm.
      const a = f.arm(side),
        dir = a.wrist.clone().sub(curve.getPointAt(0.9)).normalize();
      out.push(
        skin(
          `Hand ${pose} ${label}`,
          tube([a.wrist.clone().addScaledVector(dir, -0.8), a.wrist.clone().addScaledVector(dir, 3.6)], {
            sides: 24,
            steps: 12,
            aspect: () => 0.75,
            radius: () => 2.3,
            roundStart: 0.3,
            roundEnd: 0.45,
          }),
        ),
      );
    }
  }
  if (pose === "free")
    out.push(
      ...generateHands({ config: freeCfg, q: "export", frame: f }).map((p) => ({
        ...p,
        name: `Hand free ${p.name}`,
        materialSlot: "skin",
      })),
    );
  return out;
};
parts.push(...armParts(pocket, "pocket"), ...armParts(free, "free"));

// ---- Plinth (default round base) ---------------------------------------------
parts.push(
  ...generateBase({ base: defaults.base, q: "export" })
    .filter((p) => p.operation !== "subtract")
    .map((p) => ({ ...p, name: "Plinth", materialSlot: "base" })),
);

// ---- Sockets and landmarks (shared with src/tests/kit.test.ts) -----------------
const marks = {
  engine: "8",
  note: "Generated by scripts/export-mannequin.ts from the default configuration. mm, Z up, front -Y.",
  sockets: sockets(defaults),
  landmarks: landmarks(defaults),
  head: { design: defaults.head, scale: HEAD_SCALE },
};

// Engine frame -> glTF (x, z, -y) so Blender lands back on (x, y, z).
const toGltf = new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
for (const p of parts) p.geometry.applyMatrix4(toGltf);
await mkdir(OUT, { recursive: true });
await writeFile(OUT + "mannequin.glb", new Uint8Array(writeGLB(parts)));
await writeFile(OUT + "landmarks.json", JSON.stringify(marks, null, 2) + "\n");
parts.forEach((p) => p.geometry.dispose());
console.log(`Wrote ${OUT}mannequin.glb (${parts.length} parts) and landmarks.json`);
