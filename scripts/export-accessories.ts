/**
 * Export head accessories, carried extras and plinths for the Blender kit
 * pass (engine 8, kit phase 7).
 *
 *   npx tsx scripts/export-accessories.ts [accessories|extras|base] [style ...] [--top=<style> ...]
 *
 * One template per variant at export quality, stored raw (Z up) in its
 * socket frame:
 *   accessories  <style>-<face>[-moustache|-clean]   HAIR_SOCKET (head centre)
 *   extras       <extra>-<top>[-<face>]               WAIST_SOCKET
 *   base         <style>                              BASE_SOCKET (plinth top)
 * Extras are fitted to the shipped kit top of their variant: straps, tails
 * and bags are laid on that mesh (ray-cast), not on the recipe surface.
 * Written to assets/blender/<kind>/<id>.glb plus descriptors in
 * scripts/blender/descriptors/<acc|extra|base>-<id>.json.
 */
import { mkdir, writeFile } from "node:fs/promises";
import * as T from "three";
import { defaults, CharacterConfig } from "../src/types/config";
import { levels } from "../src/geometry/body";
import { bodyFrame } from "../src/geometry/anatomy/body";
import { generateAccessories } from "../src/geometry/accessories";
import {
  generateCarry,
  recipeRadius,
  SurfaceProbe,
  DownProbe,
} from "../src/geometry/accessories/carry";
import { generateBase } from "../src/geometry/base";
import { disposeParts } from "../src/geometry/assembly";
import { Part } from "../src/geometry/primitives/solids";
import { colorSlot, slotColor } from "../src/preview/model";
import {
  accessoryAssets,
  extraAssets,
  topAssets,
  accessoryVariantKey,
  extraVariantKey,
} from "../src/assets/library";
import { componentFor } from "../src/assets/registry";
import { assetBytes, assetTransform } from "../src/assets/runtime";
import { decodeProduction } from "../src/assets/codec";
import { faceShapes, faceShapeHead, FaceShapeId } from "../src/presets/faceShapes";
import { writeGLB } from "./asset-tools";
type Kind = "accessories" | "extras" | "base";
// --top=<style> limits extras to those tops (e.g. new tops only), so the
// templates of extras already shipped are left as they were.
const args = process.argv.slice(2);
const topArgs = args.filter((a) => a.startsWith("--top=")).map((a) => a.slice(6));
const [kindArg, ...styleArgs] = args.filter((a) => !a.startsWith("--top="));
const kinds = (kindArg ? [kindArg] : ["accessories", "extras", "base"]) as Kind[];
const VERSION = process.env.ACC_VERSION ?? "1.0.0";
const DESC = "scripts/blender/descriptors/";
const slug = (s: string) => s.replaceAll(" ", "-").replaceAll("|", "-").replace("top:", "");
const prefix = { accessories: "acc", extras: "extra", base: "base" } as const;
const category = { accessories: "Accessories", extras: "Extras", base: "Base" } as const;
const socket = { accessories: "HAIR_SOCKET", extras: "WAIST_SOCKET", base: "BASE_SOCKET" } as const;
async function write(kind: Kind, c: CharacterConfig, key: string, parts: Part[], name: string) {
  const l = levels(c);
  const dz = kind === "accessories" ? l.headZ : kind === "extras" ? l.waist : c.base.height;
  const materials = new Map<string, string>();
  for (const p of parts) {
    p.geometry.translate(0, 0, -dz);
    p.materialSlot ??= colorSlot(p.name, p.category, c) ?? p.color;
    materials.set(p.materialSlot, slotColor(p.materialSlot, c) ?? p.color);
  }
  const id = slug(key);
  await mkdir(`assets/blender/${kind}`, { recursive: true });
  await writeFile(`assets/blender/${kind}/${id}.glb`, new Uint8Array(writeGLB(parts)));
  disposeParts(parts);
  const descriptor = {
    id: `${prefix[kind]}-${id}`,
    category: category[kind],
    name,
    version: VERSION,
    attachment: { socket: socket[kind], position: [0, 0, 0], rotation: [0, 0, 0] },
    compatibility: {
      headScalable: false,
      referenceHead: { width: c.head.width, height: c.head.height, depth: c.head.depth },
      referenceBody: {
        height: defaults.body.height,
        shoulderWidth: defaults.body.shoulderWidth,
        torsoWidth: defaults.body.torsoWidth,
        armLength: defaults.body.armLength,
        legLength: defaults.body.legLength,
      },
      selector: key,
      conflicts: [],
    },
    materials: [...materials].map(([slot, color]) => ({
      slot,
      name: slot.startsWith("#") ? "fixed " + slot : slot,
      colors: [color],
    })),
  };
  await writeFile(`${DESC}${descriptor.id}.json`, JSON.stringify(descriptor, null, 2) + "\n");
}
/**
 * Ray-cast probe of the shipped top of a configuration: the first surface
 * near the recipe surface along a horizontal direction (the arms lie further
 * out and are never picked).
 */
async function topProbe(c: CharacterConfig): Promise<{ probe: SurfaceProbe; probeDown: DownProbe }> {
  const top = componentFor(c, "Clothing");
  if (!top) throw Error("No kit top for " + c.clothing.style);
  const parts = await decodeProduction(await assetBytes(top.production.url, top.production.sha256));
  const m = assetTransform(top, c);
  const BIN = 0.5,
    bins = new Map<number, T.Triangle[]>(),
    CELL = 1,
    cells = new Map<string, T.Triangle[]>();
  // Straps pass under a hood roll, its drawstrings and stand collars.
  for (const p of parts.filter((p) => !/hood|drawstring|aglet|eyelet|collar/i.test(p.name))) {
    const g = (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry).applyMatrix4(m),
      pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      const t = new T.Triangle(
        new T.Vector3().fromBufferAttribute(pos, i),
        new T.Vector3().fromBufferAttribute(pos, i + 1),
        new T.Vector3().fromBufferAttribute(pos, i + 2),
      );
      const lo = Math.floor(Math.min(t.a.z, t.b.z, t.c.z) / BIN),
        hi = Math.floor(Math.max(t.a.z, t.b.z, t.c.z) / BIN);
      for (let k = lo; k <= hi; k++) {
        const list = bins.get(k);
        if (list) list.push(t);
        else bins.set(k, [t]);
      }
      for (let i = Math.floor(Math.min(t.a.x, t.b.x, t.c.x) / CELL); i <= Math.floor(Math.max(t.a.x, t.b.x, t.c.x) / CELL); i++)
        for (let j = Math.floor(Math.min(t.a.y, t.b.y, t.c.y) / CELL); j <= Math.floor(Math.max(t.a.y, t.b.y, t.c.y) / CELL); j++) {
          const key = i + ":" + j,
            list = cells.get(key);
          if (list) list.push(t);
          else cells.set(key, [t]);
        }
    }
  }
  const f = bodyFrame(c);
  const ray = new T.Ray(),
    hit = new T.Vector3();
  const probe: SurfaceProbe = (polar, zr) => {
    const z = f.l.waist + zr,
      cyz = f.core(zr)[2],
      r0 = recipeRadius(f, polar, zr);
    ray.origin.set(0, cyz, z);
    ray.direction.set(Math.cos(polar), Math.sin(polar), 0);
    let best: number | undefined;
    for (const t of bins.get(Math.floor(z / BIN)) ?? [])
      if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) {
        const d = hit.distanceTo(ray.origin);
        if (d > r0 - 1.2 && d < r0 + 3.5 && (best === undefined || d < best)) best = d;
      }
    return best;
  };
  // Highest surface of the top at (x, y), searched from above the collar.
  const probeDown: DownProbe = (x, y) => {
    ray.origin.set(x, y, f.l.waist + f.H + 20);
    ray.direction.set(0, 0, -1);
    let best: number | undefined;
    for (const t of cells.get(Math.floor(x / CELL) + ":" + Math.floor(y / CELL)) ?? [])
      if (ray.intersectTriangle(t.a, t.b, t.c, false, hit) && (best === undefined || hit.z > best))
        best = hit.z;
    return best;
  };
  return { probe, probeDown };
}
let n = 0;
const faces = faceShapes.map((f) => f.id) as FaceShapeId[];
if (kinds.includes("accessories"))
  for (const style of (styleArgs.length ? styleArgs : Object.keys(accessoryAssets)) as CharacterConfig["accessories"]["style"][]) {
    if (style === "none") continue;
    for (const face of faces)
      for (const mouth of style === "beard" ? (["smile", "wide smile"] as const) : ([undefined] as const)) {
        const c = structuredClone(defaults);
        c.head = faceShapeHead(face);
        c.accessories.style = style;
        if (mouth) c.face.mouthStyle = mouth;
        const key = accessoryVariantKey(c, face)!;
        const parts = generateAccessories({ config: c, z: levels(c).headZ, q: "export" });
        await write("accessories", c, key, parts, `${style} (${key.split("|").slice(1).join(", ")})`);
        n++;
      }
  }
if (kinds.includes("extras"))
  for (const extra of (styleArgs.length ? styleArgs : Object.keys(extraAssets)) as CharacterConfig["accessories"]["extra"][]) {
    if (extra === "none") continue;
    for (const top of Object.keys(topAssets) as CharacterConfig["clothing"]["style"][])
      for (const face of extra === "scarf" ? faces : [undefined]) {
        if (topArgs.length && !topArgs.includes(top)) continue;
        const c = structuredClone(defaults);
        c.clothing.style = top;
        c.accessories.extra = extra;
        if (face) c.head = faceShapeHead(face);
        const key = extraVariantKey(c, face)!;
        // Extras are fitted to the shipped top: without one, skip (and say so).
        if (!componentFor(c, "Clothing")) {
          console.error(`Skipping ${key}: no kit top for ${top} yet`);
          continue;
        }
        const parts = generateCarry({ config: c, q: "export", ...(await topProbe(c)) });
        await write("extras", c, key, parts, `${extra} (${key.split("|").slice(1).join(", ").replace("top:", "")})`);
        n++;
      }
  }
if (kinds.includes("base"))
  for (const style of ["circular", "rounded rectangle"] as const) {
    const c = structuredClone(defaults);
    c.base.style = style;
    c.base.text = "";
    const parts = generateBase({ base: c.base, q: "export" }).filter((p) => p.name === "Display plinth");
    await write("base", c, style, parts, `${style} plinth`);
    n++;
  }
console.log(`Wrote ${n} templates.`);
