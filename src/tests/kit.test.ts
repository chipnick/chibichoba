import { it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { defaults } from "../types/config";
import { getAttachments } from "../geometry/assembly";
import { sockets, landmarks, Point } from "../geometry/anatomy/landmarks";
import * as T from "three";
import { catalog, applyPreset } from "../presets/catalog";
import { faceShapes, faceShapeHead } from "../presets/faceShapes";
import { componentFor, componentCompatible, componentAssets } from "../assets/registry";
import { assetBytes, assetTransform, productionCharacter } from "../assets/runtime";
import { decodeProduction } from "../assets/codec";
import {
  hairAssets,
  hairVariantKey,
  bottomVariantKey,
  shoeVariantKey,
  accessoryVariantKey,
  topAssets,
} from "../assets/library";
import { recipeRadius } from "../geometry/accessories/carry";
import { anklesShow, legShape, JEANS_CUFF } from "../geometry/clothing/bottoms";
import { bodyFrame } from "../geometry/anatomy/body";
import { resolveFit } from "../geometry/fit";
import { headFrame } from "../geometry/anatomy/head";
import { levels } from "../geometry/body";
import { generateHair } from "../geometry/hair";
import { generateEars } from "../geometry/head";
/**
 * The Blender kit's mannequin (assets/blender/mannequin.blend) must sit on
 * the same sockets and landmarks as the live engine. The positions are read
 * back from the saved .blend by scripts/blender/build_mannequin.py. If this
 * fails after changing levels() / bodyFrame(), rebuild the mannequin with
 * `npm run assets:mannequin` (and re-author kit parts that depend on it).
 */
const FILE = "assets/blender/mannequin/sockets.blender.json";
const read = () =>
  JSON.parse(readFileSync(FILE, "utf8")) as {
    sockets: Record<string, Point>;
    landmarks: Record<string, Point>;
    bodies: Record<string, { min: Point; max: Point; triangles: number }>;
  };
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
it("engine sockets and landmark sockets agree", () => {
  const live = getAttachments(defaults);
  for (const [k, p] of Object.entries(sockets(defaults)))
    expect(dist(p, live[k as keyof typeof live] as Point), k).toBeLessThan(1e-3);
});
it("Blender mannequin sockets match the engine within 0.3 mm", () => {
  expect(existsSync(FILE), "run npm run assets:mannequin").toBe(true);
  const blend = read();
  for (const [k, p] of Object.entries(sockets(defaults))) {
    expect(blend.sockets[k], k).toBeDefined();
    expect(dist(blend.sockets[k], p), k).toBeLessThanOrEqual(0.3);
  }
});
it("Blender mannequin landmarks match the engine within 0.3 mm", () => {
  const blend = read();
  for (const [k, p] of Object.entries(landmarks(defaults))) {
    expect(blend.landmarks[k], k).toBeDefined();
    expect(dist(blend.landmarks[k], p), k).toBeLessThanOrEqual(0.3);
  }
});
it("both mannequin poses stand on the plinth and reach the crown", () => {
  const blend = read(),
    marks = landmarks(defaults);
  for (const pose of ["Mannequin_pocket", "Mannequin_free"]) {
    const b = blend.bodies[pose];
    expect(b, pose).toBeDefined();
    // Feet sink a little into the plinth; never float above it.
    expect(b.min[2], pose).toBeLessThan(marks.floor[2] + 0.1);
    expect(b.min[2], pose).toBeGreaterThan(marks.floor[2] - 1);
    expect(Math.abs(b.max[2] - marks.crown[2]), pose).toBeLessThan(0.5);
    expect(b.triangles, pose).toBeLessThan(250_000);
  }
});

// ---- Kit heads (engine 8, phase 3) ------------------------------------------
const hairPresets = catalog.filter((p) => p.group === "hair");
const facePresets = catalog.filter((p) => p.group === "shape");
it("every catalog face shape and hairstyle gets its Blender head (no silent fallback)", () => {
  for (const face of facePresets)
    for (const hair of hairPresets) {
      const c = applyPreset(applyPreset(structuredClone(defaults), face), hair);
      const ears = hairAssets[c.hair.style].tags.includes("ears");
      const asset = componentFor(c, "Head");
      expect(asset?.compatibility.selector, face.id + " " + hair.id).toBe(
        `${face.id}|${ears ? "ears" : "plain"}`,
      );
      expect(componentCompatible(asset!, c), face.id + " " + hair.id).toBe(true);
    }
});
it("Blender heads keep the engine's face surface, so the face overlays sit on it", async () => {
  const heads = componentAssets.filter((a) => a.category === "Head");
  expect(heads.length).toBe(faceShapes.length * 2);
  for (const a of heads) {
    const shape = a.compatibility.selector.split("|")[0] as (typeof faceShapes)[number]["id"];
    const hf = headFrame(faceShapeHead(shape), 0);
    const parts = await decodeProduction(await assetBytes(a.production.url, a.production.sha256));
    let worst = 0,
      n = 0;
    for (const p of parts) {
      const pos = p.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 7) {
        const v = new T.Vector3().fromBufferAttribute(pos, i);
        // Face region: front half, clear of the ears.
        if (v.y > -2 || Math.abs(v.x) > 0.6 * hf.radii.x) continue;
        worst = Math.max(worst, Math.abs(hf.penetration(v)));
        n++;
      }
      p.geometry.dispose();
    }
    expect(n, a.id).toBeGreaterThan(500);
    expect(worst, a.id).toBeLessThan(0.05);
  }
});
it("ears are built only for hairstyles that leave them uncovered", () => {
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const hair of hairPresets)
    for (const face of facePresets) {
      const c = applyPreset(applyPreset(structuredClone(defaults), face), hair);
      const z = levels(c).headZ;
      const hairParts = generateHair({ config: c, z, q: "preview" });
      const meshes = hairParts.map((p) => new T.Mesh(p.geometry, material));
      meshes.forEach((m) => m.updateMatrixWorld());
      const ears = generateEars(c.head, z, "#fff", "preview");
      const ray = new T.Raycaster();
      ray.far = 12;
      let total = 0,
        covered = 0;
      for (const e of ears) {
        const a = e.geometry.attributes.position;
        for (let i = 0; i < a.count; i += 5) {
          const p = new T.Vector3().fromBufferAttribute(a, i);
          const d = p.clone().sub(new T.Vector3(0, 0, z));
          d.z *= 0.3;
          ray.set(p, d.normalize());
          total++;
          if (ray.intersectObjects(meshes, false).length) covered++;
        }
      }
      const share = covered / total;
      const tagged = hairAssets[c.hair.style].tags.includes("ears");
      // Shown ears must at least peek out (curly covers 61-83 % with its big
      // engine-8 curls); untagged styles must hide them.
      if (tagged) expect(share, hair.id + " on " + face.id).toBeLessThan(0.9);
      else expect(share, hair.id + " on " + face.id).toBeGreaterThan(0.85);
      hairParts.forEach((p) => p.geometry.dispose());
      ears.forEach((p) => p.geometry.dispose());
    }
});

// ---- Kit hair (engine 8, phase 4) ---------------------------------------------
const accessoryPresets = catalog.filter((p) => p.group === "accessories");
const topPresets = catalog.filter((p) => p.group === "tops");
it("every face shape, hairstyle, accessory (and top for draped styles) gets its kit hair", () => {
  for (const face of facePresets)
    for (const hair of hairPresets)
      for (const acc of accessoryPresets) {
        const drapes = hairAssets[hair.parameters.hair!.style!].tags.includes("drapes");
        for (const top of drapes ? topPresets : [undefined]) {
          let c = applyPreset(applyPreset(applyPreset(structuredClone(defaults), face), hair), acc);
          if (top) c = applyPreset(c, top);
          const label = [face.id, hair.id, acc.id, top?.id].filter(Boolean).join(" ");
          const asset = componentFor(c, "Hair");
          expect(asset, label).toBeDefined();
          expect(asset!.compatibility.selector, label).toBe(hairVariantKey(c, face.id));
          expect(componentCompatible(asset!, c), label).toBe(true);
        }
      }
});
it("kit hair under a hat stays inside the beanie line", async () => {
  for (const a of componentAssets.filter((a) => a.category === "Hair" && a.compatibility.selector.includes("|hat"))) {
    const [style, shape] = a.compatibility.selector.split("|") as [string, (typeof faceShapes)[number]["id"]];
    const c = structuredClone(defaults);
    c.head = faceShapeHead(shape);
    c.hair.style = style as typeof c.hair.style;
    c.accessories.style = "hat";
    const fit = resolveFit(c),
      hf = headFrame(c.head, 0);
    let poking = 0;
    for (const p of await decodeProduction(await assetBytes(a.production.url, a.production.sha256))) {
      const pos = p.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        const v = new T.Vector3().fromBufferAttribute(pos, i);
        const d = v.clone().sub(hf.center),
          u = new T.Vector3(d.x / hf.radii.x, d.y / hf.radii.y, d.z / hf.radii.z).normalize();
        const theta = Math.atan2(u.x, -u.y),
          phi = Math.acos(u.z);
        if (phi < fit.brimPhi(theta) - 0.2 && -hf.penetration(v) > fit.capOffset + 1.1) poking++;
      }
      p.geometry.dispose();
    }
    expect(poking, a.id).toBe(0);
  }
});

// ---- Kit bottoms and footwear (engine 8, phase 6) ---------------------------
const bottomPresets = catalog.filter((p) => p.group === "bottoms");
const shoePresets = catalog.filter((p) => p.group === "shoes");
it("every bottom x top and every shoe x bottom gets its kit component", () => {
  for (const bottom of bottomPresets) {
    for (const top of topPresets) {
      const c = applyPreset(applyPreset(structuredClone(defaults), bottom), top);
      const a = componentFor(c, "Bottoms"),
        label = bottom.id + " " + top.id;
      expect(a, label).toBeDefined();
      expect(a!.compatibility.selector, label).toBe(bottomVariantKey(c));
      expect(componentCompatible(a!, c), label).toBe(true);
    }
    for (const shoes of shoePresets) {
      const c = applyPreset(applyPreset(structuredClone(defaults), bottom), shoes);
      const a = componentFor(c, "Shoes"),
        label = bottom.id + " " + shoes.id;
      expect(a, label).toBeDefined();
      expect(a!.compatibility.selector, label).toBe(shoeVariantKey(c));
      expect(componentCompatible(a!, c), label).toBe(true);
      // The key's ankle state is the one the footwear recipe builds for.
      expect(shoeVariantKey(c).includes("|shown"), label).toBe(anklesShow(c.clothing.bottom));
    }
  }
});
const shipped = async (a: (typeof componentAssets)[number]) => {
  const parts = await decodeProduction(await assetBytes(a.production.url, a.production.sha256));
  const m = assetTransform(a, defaults);
  parts.forEach((p) => p.geometry.applyMatrix4(m));
  return parts;
};
const points = (parts: Awaited<ReturnType<typeof shipped>>, test = (_: string) => true) =>
  parts.flatMap((p) => {
    const pos = p.geometry.attributes.position,
      out: T.Vector3[] = [];
    if (test(p.name)) for (let i = 0; i < pos.count; i++) out.push(new T.Vector3().fromBufferAttribute(pos, i));
    p.geometry.dispose();
    return out;
  });
it("kit soles rest on the base", async () => {
  const shoes = componentAssets.filter((a) => a.category === "Shoes");
  expect(shoes.length).toBeGreaterThan(0);
  for (const a of shoes) {
    const sole = points(await shipped(a), (n) => /sole/i.test(n));
    expect(sole.length, a.id).toBeGreaterThan(0);
    const minZ = Math.min(...sole.map((v) => v.z));
    expect(minZ, a.id).toBeLessThan(defaults.base.height);
    expect(minZ, a.id).toBeGreaterThan(defaults.base.height - 0.5);
  }
});
it("kit boot shafts stay hidden inside kit trouser legs and turn-ups", async () => {
  for (const shoes of ["boots", "high-tops", "rain boots"] as const)
    for (const bottom of ["jeans", "pants", "cargo", "wide-leg", "palazzo"] as const) {
      const c = structuredClone(defaults);
      c.clothing.shoes = shoes;
      c.clothing.bottom = bottom;
      const f = bodyFrame(c);
      // The shipped trousers' triangles, bucketed by height.
      const BIN = 0.5,
        bins = new Map<number, T.Triangle[]>();
      for (const p of await shipped(componentFor(c, "Bottoms")!)) {
        const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry,
          pos = g.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          const t = new T.Triangle(
            new T.Vector3().fromBufferAttribute(pos, i),
            new T.Vector3().fromBufferAttribute(pos, i + 1),
            new T.Vector3().fromBufferAttribute(pos, i + 2),
          );
          const lo = Math.floor(Math.min(t.a.z, t.b.z, t.c.z) / BIN),
            hi = Math.floor(Math.max(t.a.z, t.b.z, t.c.z) / BIN);
          for (let k = lo; k <= hi; k++) bins.set(k, [...(bins.get(k) ?? []), t]);
        }
        p.geometry.dispose();
      }
      const a = componentFor(c, "Shoes")!;
      const verts = points(await shipped(a));
      const ray = new T.Ray(),
        hit = new T.Vector3();
      for (let i = 0; i < verts.length; i += 3) {
        const v = verts[i],
          side = v.x >= 0 ? 1 : -1,
          g = f.leg(side);
        const bottomZ = bottom === "jeans" ? g.ankle.z + JEANS_CUFF.bottom : g.ankle.z;
        // The toe box and instep show in front of the hem, like on the
        // reference. The shaft (fused with the upper in the kit mesh) rises
        // around the ankle, behind its front edge 3.75 mm before the leg
        // axis: there, above the toe box, it must be under the trouser leg.
        if (v.z < Math.max(bottomZ + 0.15, g.ankle.z + 1.2)) continue;
        if (v.y < g.ankle.y + 0.6 - 3.9) continue;
        const s = legShape(g, side, bottom, g.ankle.z, f.sx).section(v.z);
        ray.origin.set(s.cx, s.cy, v.z);
        ray.direction.set(v.x - s.cx, v.y - s.cy, 0).normalize();
        let outer = 0;
        for (const t of bins.get(Math.floor(v.z / BIN)) ?? [])
          if (ray.intersectTriangle(t.a, t.b, t.c, false, hit))
            outer = Math.max(outer, hit.distanceTo(ray.origin));
        expect(
          Math.hypot(v.x - s.cx, v.y - s.cy),
          `${a.id} under ${bottom} at z ${v.z.toFixed(2)}`,
          // Under the shipped cloth by at least 0.05 mm. Tailored pants
          // over boots are the tightest fit (their hem opens for it).
        ).toBeLessThan(outer - 0.05);
      }
    }
});
it("untucked kit tops cover the kit waistbands", async () => {
  for (const bottom of ["jeans", "pants", "cargo", "shorts", "denim shorts"] as const)
    for (const top of ["jacket", "hoodie", "sweater", "t-shirt"] as const) {
      const c = structuredClone(defaults);
      c.clothing.bottom = bottom;
      c.clothing.style = top;
      const f = bodyFrame(c);
      const waist = points(await shipped(componentFor(c, "Bottoms")!), (n) =>
        // Blender's glTF export writes spaces in part names as underscores.
        /pelvic.yoke|Belt.loop|Waist.button|belt/i.test(n),
      ).filter((v) => v.z - f.l.waist > f.hemZ + 0.4);
      expect(waist.length, bottom).toBeGreaterThan(0);
      for (const v of waist) {
        const zr = v.z - f.l.waist,
          cy = f.core(zr)[2],
          a = Math.atan2(v.y - cy, v.x),
          tee = top === "t-shirt",
          band = zr < f.hemZ + (tee ? 1.3 : 3.4) + 1.3,
          s = f.topPoint(a, zr, tee ? 0.15 : band ? -0.62 : -0.5);
        expect(Math.hypot(v.x, v.y - cy), `${bottom} under ${top}`).toBeLessThan(
          Math.hypot(s.x, s.y - cy) + 0.08,
        );
      }
    }
});

// ---- Kit accessories, extras and plinths (engine 8, phase 7) ----------------
const extraPresets = catalog.filter((p) => p.group === "extras");
const basePresets = catalog.filter((p) => p.group === "base");
it("every face x accessory, top x extra x face and plinth gets its kit component", () => {
  for (const face of facePresets) {
    for (const acc of accessoryPresets)
      for (const mouth of ["smile", "wide smile"] as const) {
        const c = applyPreset(applyPreset(structuredClone(defaults), face), acc);
        c.face.mouthStyle = mouth;
        const label = [face.id, acc.id, mouth].join(" ");
        const a = componentFor(c, "Accessories");
        if (accessoryVariantKey(c, face.id) === undefined) {
          expect(a, label).toBeUndefined();
          continue;
        }
        expect(a, label).toBeDefined();
        expect(a!.compatibility.selector, label).toBe(accessoryVariantKey(c, face.id));
        expect(componentCompatible(a!, c), label).toBe(true);
      }
    for (const top of topPresets)
      for (const extra of extraPresets) {
        const c = applyPreset(applyPreset(applyPreset(structuredClone(defaults), face), top), extra);
        const label = [face.id, top.id, extra.id].join(" ");
        const a = componentFor(c, "Extras");
        if (c.accessories.extra === "none") {
          expect(a, label).toBeUndefined();
          continue;
        }
        expect(a, label).toBeDefined();
        expect(componentCompatible(a!, c), label).toBe(true);
        // The top under it is the one it was fitted to (hoodless under a scarf).
        const t = componentFor(c, "Clothing");
        expect(t, label).toBeDefined();
        expect(componentCompatible(t!, c), label).toBe(true);
      }
  }
  for (const base of basePresets) {
    const c = applyPreset(structuredClone(defaults), base);
    const a = componentFor(c, "Base");
    expect(a, base.id).toBeDefined();
    expect(componentCompatible(a!, c), base.id).toBe(true);
  }
});
it("a scarf folds the hood of the kit hoodie away", () => {
  const c = structuredClone(defaults);
  c.clothing.style = "hoodie";
  c.accessories.extra = "scarf";
  expect(componentFor(c, "Clothing")?.id).toBe("sculpted-hoodie-nohood");
  const hooded = componentAssets.find((a) => a.id === "sculpted-hoodie")!;
  expect(componentCompatible(hooded, c)).toBe(false);
});
it("kit glasses keep air in front of the face", async () => {
  for (const face of faceShapes)
    for (const style of ["glasses", "round glasses", "sunglasses"] as const) {
      const c = structuredClone(defaults);
      c.head = faceShapeHead(face.id);
      c.accessories.style = style;
      const a = componentFor(c, "Accessories")!;
      const h = headFrame(c.head, levels(c).headZ);
      // Rims and bridge: the front of the welded frame (temples run back).
      const front = points(await shipped(a)).filter((v) => v.y < h.center.y - 0.5 * h.radii.y);
      expect(front.length, a.id).toBeGreaterThan(0);
      for (const v of front) expect(h.penetration(v), a.id).toBeLessThan(-0.2);
    }
});
// The beanie covers down to its cuff; the cap's edge sits 0.18 rad above the
// brim line, where hair under headwear is still compressed (below it the
// hair comes out under the cap and its brim).
for (const [style, edge] of [
  ["hat", 0.25],
  ["cap", 0.23],
  ["bucket hat", 0.23],
  ["beret", 0.23],
] as const)
it(`no kit hair pokes through the kit ${style}`, async () => {
  for (const face of faceShapes) {
    const c = structuredClone(defaults);
    c.head = faceShapeHead(face.id);
    c.accessories.style = style;
    const hf = headFrame(c.head, levels(c).headZ),
      fit = resolveFit(c);
    // The beanie's triangles, bucketed by direction from the head centre.
    const CELL = 0.12,
      cells = new Map<string, T.Triangle[]>();
    const dirKey = (v: T.Vector3) => {
      const d = v.clone().sub(hf.center).normalize();
      return Math.floor(Math.atan2(d.y, d.x) / CELL) + ":" + Math.floor(Math.acos(d.z) / CELL);
    };
    for (const p of await shipped(componentFor(c, "Accessories")!)) {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry,
        pos = g.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        const t = new T.Triangle(
          new T.Vector3().fromBufferAttribute(pos, i),
          new T.Vector3().fromBufferAttribute(pos, i + 1),
          new T.Vector3().fromBufferAttribute(pos, i + 2),
        );
        for (const k of new Set([t.a, t.b, t.c].map(dirKey))) {
          const list = cells.get(k);
          if (list) list.push(t);
          else cells.set(k, [t]);
        }
      }
    }
    const ray = new T.Ray(),
      hit = new T.Vector3();
    for (const style of Object.keys(hairAssets) as (keyof typeof hairAssets)[]) {
      c.hair.style = style;
      const hair = componentFor(c, "Hair")!;
      const verts = points(await shipped(hair));
      for (let i = 0; i < verts.length; i += 5) {
        const v = verts[i],
          d = v.clone().sub(hf.center);
        const u = new T.Vector3(d.x / hf.radii.x, d.y / hf.radii.y, d.z / hf.radii.z).normalize();
        // Only hair the beanie covers (above its cuff line).
        if (Math.acos(u.z) > fit.brimPhi(Math.atan2(u.x, -u.y)) - edge) continue;
        ray.origin.copy(hf.center);
        ray.direction.copy(d).normalize();
        let outer = 0;
        for (const t of cells.get(dirKey(v)) ?? [])
          if (ray.intersectTriangle(t.a, t.b, t.c, false, hit))
            outer = Math.max(outer, hit.distanceTo(hf.center));
        expect(d.length(), `${hair.id} under the ${style}`).toBeLessThan(outer - 0.05);
      }
    }
  }
});
it("kit straps and tails lie on the shipped top, never sunk into it", async () => {
  for (const top of Object.keys(topAssets) as (keyof typeof topAssets)[])
    for (const extra of ["backpack", "crossbody bag", "scarf"] as const) {
      const c = structuredClone(defaults);
      c.clothing.style = top;
      c.accessories.extra = extra;
      const f = bodyFrame(c);
      const BIN = 0.5,
        bins = new Map<number, T.Triangle[]>();
      for (const p of await shipped(componentFor(c, "Clothing")!)) {
        if (/hood|drawstring|aglet|eyelet|collar/i.test(p.name)) continue;
        const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry,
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
        }
      }
      const a = componentFor(c, "Extras")!;
      const ray = new T.Ray(),
        hit = new T.Vector3();
      // The front of the torso, between the hem and the shoulders (backpacks
      // sit on the back by design and are left out).
      const verts = points(await shipped(a)).filter((v) => {
        const zr = v.z - f.l.waist;
        return zr > f.hemZ + 1.5 && zr < f.H - 3.5 && v.y < f.core(zr)[2] - 2;
      });
      for (let i = 0; i < verts.length; i += 2) {
        const v = verts[i],
          zr = v.z - f.l.waist,
          cyz = f.core(zr)[2],
          polar = Math.atan2(v.y - cyz, v.x),
          r0 = recipeRadius(f, polar, zr);
        ray.origin.set(0, cyz, v.z);
        ray.direction.set(Math.cos(polar), Math.sin(polar), 0);
        let surface: number | undefined;
        for (const t of bins.get(Math.floor(v.z / BIN)) ?? [])
          if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) {
            const d = hit.distanceTo(ray.origin);
            if (d > r0 - 1.2 && d < r0 + 3.5 && (surface === undefined || d < surface)) surface = d;
          }
        if (surface === undefined) continue;
        expect(Math.hypot(v.x, v.y - cyz), `${a.id} at z ${v.z.toFixed(1)}`).toBeGreaterThan(surface - 0.6);
      }
    }
});
it("a nameplate stays on the kit plinth", async () => {
  const c = applyPreset(structuredClone(defaults), basePresets.find((p) => p.id === "base-name")!);
  const parts = await productionCharacter(c, "export");
  expect(parts.some((p) => p.name === "Nameplate")).toBe(true);
  expect(parts.some((p) => p.category === "Base" && p.name !== "Nameplate")).toBe(true);
  expect(parts.some((p) => p.name === "Display plinth")).toBe(false);
  parts.forEach((p) => p.geometry.dispose());
});

it("kit bottoms stay inside the hem of every untucked kit top", async () => {
  const half = (vs: T.Vector3[]) => Math.max(...vs.map((v) => Math.abs(v.x)));
  for (const top of Object.keys(topAssets) as (keyof typeof topAssets)[]) {
    if (topAssets[top].tags.includes("tucked")) continue;
    const c = structuredClone(defaults);
    c.clothing.style = top;
    const f = bodyFrame(c);
    // The top's hem: its widest point over the last 1.5 mm above the hem line.
    const hem = half(
      points(await shipped(componentFor(c, "Clothing")!)).filter((v) => {
        const zr = v.z - f.l.waist;
        return zr > f.hemZ - 0.3 && zr < f.hemZ + 1.5;
      }),
    );
    for (const bottom of [
      "jeans",
      "pants",
      "cargo",
      "wide-leg",
      "joggers",
      "leggings",
      "shorts",
      "denim shorts",
      "palazzo",
      "bermuda",
    ] as const) {
      c.clothing.bottom = bottom;
      // The hips just under the hem (the legs widen further down).
      const hips = points(await shipped(componentFor(c, "Bottoms")!)).filter((v) => {
        const zr = v.z - f.l.waist;
        return zr > f.hemZ - 3 && zr < f.hemZ - 0.6;
      });
      expect(hips.length, bottom).toBeGreaterThan(0);
      expect(half(hips), `${bottom} under ${top}`).toBeLessThan(hem - 0.1);
    }
  }
});
