/**
 * Export engine hairstyles for the Blender hair pass (engine 8, kit phase 4).
 *
 *   npx tsx scripts/export-hair.ts [style ...] [--faces a,b] [--fits plain,hat,glasses]
 *
 * One GLB per (style, face shape, fit) around the head centre (HAIR_SOCKET),
 * at export quality, with the fit adaptations the engine applies:
 *   plain   - no headwear or glasses
 *   hat     - compressed under the beanie / cap (same hair for both; tied-high
 *             styles and the ponytail are re-tied low)
 *   glasses - fringe trimmed above the (higher) round-glasses rim, which also
 *             clears the classic frames
 * Written to assets/blender/hair/<style>-<face>-<fit>.glb in the Blender
 * frame (x, z, -y), plus scripts/blender/descriptors/hair-<...>.json.
 */
import { mkdir, writeFile, readFile } from "node:fs/promises";
import * as T from "three";
import { defaults, CharacterConfig } from "../src/types/config";
import { levels } from "../src/geometry/body";
import { generateHair } from "../src/geometry/hair";
import { colorSlot } from "../src/preview/model";
import { hairAssets, topDrapeGroup } from "../src/assets/library";
import { faceShapes, faceShapeHead, FaceShapeId } from "../src/presets/faceShapes";
import { writeGLB } from "./asset-tools";
type Style = CharacterConfig["hair"]["style"];
export type HairFit = "plain" | "hat" | "glasses";
const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1].split(",") : undefined;
};
const faces = (opt("--faces") ?? faceShapes.map((f) => f.id)) as FaceShapeId[];
const fits = (opt("--fits") ?? ["plain", "hat", "glasses"]) as HairFit[];
const styles = (args.length ? args : Object.keys(hairAssets)) as Style[];
const OUT = "assets/blender/hair/",
  DESC = "scripts/blender/descriptors/";
const VERSION = process.env.HAIR_VERSION ?? "1.0.0";
const toGltf = new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
export const slug = (s: string) => s.replaceAll(" ", "-");
await mkdir(OUT, { recursive: true });
let n = 0;
// One representative top per drape group (styles tagged "drapes" only).
const drapeTops = new Map<string, CharacterConfig["clothing"]["style"]>();
for (const [top, group] of Object.entries(topDrapeGroup))
  if (!drapeTops.has(group)) drapeTops.set(group, top as CharacterConfig["clothing"]["style"]);
for (const style of styles) {
  const fringe = hairAssets[style].tags.includes("fringe");
  const groups = hairAssets[style].tags.includes("drapes") ? [...drapeTops.keys()] : [undefined];
  for (const face of faces)
    for (const fit of fits)
    for (const group of groups) {
      if (fit === "glasses" && !fringe) continue; // nothing to trim
      const c = structuredClone(defaults);
      c.hair.style = style;
      c.head = faceShapeHead(face);
      c.accessories.style = fit === "hat" ? "hat" : fit === "glasses" ? "round glasses" : "none";
      if (group) c.clothing.style = drapeTops.get(group)!;
      const z = levels(c).headZ;
      const parts = generateHair({ config: c, z, q: "export" });
      for (const p of parts) {
        p.geometry.translate(0, 0, -z);
        p.geometry.applyMatrix4(toGltf);
        p.materialSlot ??= colorSlot(p.name, p.category, c) ?? "hair";
      }
      const id = `${slug(style)}-${face}-${fit}` + (group ? `-top-${group}` : "");
      await writeFile(`${OUT}${id}.glb`, new Uint8Array(writeGLB(parts)));
      parts.forEach((p) => p.geometry.dispose());
      const head = faceShapeHead(face);
      const descriptor = {
        id: `hair-${id}`,
        category: "Hair",
        name: `${style} (${face}, ${fit})`,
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
          selector: `${style}|${face}|${fit}` + (group ? `|top:${group}` : ""),
          conflicts: [],
        },
        materials: [
          { slot: "hair", name: "hair", colors: [defaults.hair.color] },
          { slot: "trim", name: "trim", colors: [defaults.clothing.secondaryColor] },
        ],
      };
      const file = `${DESC}hair-${id}.json`;
      const existing = await readFile(file, "utf8").then(JSON.parse, () => undefined);
      if (existing && !process.env.HAIR_VERSION) descriptor.version = existing.version;
      await writeFile(file, JSON.stringify(descriptor, null, 2) + "\n");
      n++;
    }
}
console.log(`Wrote ${n} hair templates to ${OUT}`);
