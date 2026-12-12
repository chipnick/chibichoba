/**
 * Export the engine heads for the Blender head build (engine 8, kit phase 3).
 *
 * One head per catalog face shape, with and without ears (the ears show only
 * with hairstyles tagged "ears"), built around the head centre (the
 * HAIR_SOCKET) at export quality:
 *
 *   assets/blender/heads/<shape>-<ears|plain>.glb   Blender frame (see below)
 *   scripts/blender/descriptors/head-<shape>-<ears|plain>.json
 *
 * GLB positions are written as (x, z, -y), so Blender's glTF importer lands
 * them in the engine frame (mm, Z up, front -Y). `build_heads.py` exports the
 * results with `export_yup=False`, which keeps them in the engine frame for
 * `scripts/import-component.ts`.
 */
import { mkdir, writeFile, readFile } from "node:fs/promises";
import * as T from "three";
import { defaults } from "../src/types/config";
import { generateHead } from "../src/geometry/head";
import { faceShapes, faceShapeHead } from "../src/presets/faceShapes";
import { writeGLB } from "./asset-tools";
const OUT = "assets/blender/heads/",
  DESC = "scripts/blender/descriptors/";
const VERSION = process.env.HEAD_VERSION ?? "1.0.0";
const toGltf = new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
await mkdir(OUT, { recursive: true });
let n = 0;
for (const shape of faceShapes) {
  const head = faceShapeHead(shape.id);
  for (const ears of [true, false]) {
    const mode = ears ? "ears" : "plain";
    const parts = generateHead({ head, z: 0, skin: defaults.face.skinColor, q: "export", ears });
    for (const p of parts) p.geometry.applyMatrix4(toGltf);
    await writeFile(`${OUT}${shape.id}-${mode}.glb`, new Uint8Array(writeGLB(parts)));
    parts.forEach((p) => p.geometry.dispose());
    const descriptor = {
      id: `head-${shape.id}-${mode}`,
      category: "Head",
      name: `${shape.name} head${ears ? " with ears" : ""}`,
      version: VERSION,
      attachment: { socket: "HAIR_SOCKET", position: [0, 0, 0], rotation: [0, 0, 0] },
      compatibility: {
        headScalable: false,
        referenceHead: { width: head.width, height: head.height, depth: head.depth },
        referenceBody: {
          height: defaults.body.height,
          shoulderWidth: defaults.body.shoulderWidth,
          torsoWidth: defaults.body.torsoWidth,
          armLength: defaults.body.armLength,
        },
        selector: `${shape.id}|${mode}`,
        conflicts: [],
      },
      materials: [{ slot: "skin", name: "skin", colors: [defaults.face.skinColor] }],
    };
    const file = `${DESC}head-${shape.id}-${mode}.json`;
    // Keep a hand-bumped version if the descriptor already exists.
    const existing = await readFile(file, "utf8").then(JSON.parse, () => undefined);
    if (existing && !process.env.HEAD_VERSION) descriptor.version = existing.version;
    await writeFile(file, JSON.stringify(descriptor, null, 2) + "\n");
    n++;
  }
}
console.log(`Wrote ${n} heads to ${OUT} and their descriptors`);
