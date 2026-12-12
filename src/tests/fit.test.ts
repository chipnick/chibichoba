import { describe, it, expect } from "vitest";
import * as T from "three";
import { defaults, CharacterConfig } from "../types/config";
import { generateCharacter, disposeParts } from "../geometry/assembly";
import { generateHair } from "../geometry/hair";
import { headFrame, HEAD_SCALE, eyeZ } from "../geometry/anatomy/head";
import { bodyFrame } from "../geometry/anatomy/body";
import { headPoint } from "../geometry/head";
import { levels } from "../geometry/body";
import { resolveFit } from "../geometry/fit";
import { catalog, applyPreset } from "../presets/catalog";
import { preparePrint } from "../printing/boolean";
import { Part } from "../geometry/primitives/solids";
/**
 * Automated fit / clipping audit (engine 4). These are the regressions for
 * "parts passing through each other": they measure actual generated
 * geometry against the shared head and body surfaces.
 */
const faces = catalog.filter((p) => p.group === "shape");
const hairs = catalog.filter((p) => p.group === "hair");
const tops = catalog.filter((p) => p.group === "tops");
const configFor = (...ids: string[]) =>
  ids.reduce(
    (c, id) =>
      applyPreset(
        c,
        catalog.find((p) => p.id === id)!,
      ),
    structuredClone(defaults),
  );
const verts = (parts: Part[], filter: (p: Part) => boolean) => {
  const out: T.Vector3[] = [];
  for (const p of parts.filter(filter)) {
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i++)
      out.push(new T.Vector3().fromBufferAttribute(a, i));
  }
  return out;
};
const headAngles = (c: CharacterConfig, p: T.Vector3) => {
  const h = headFrame(c.head, levels(c).headZ);
  const d = p.clone().sub(h.center);
  const u = new T.Vector3(
    d.x / h.radii.x,
    d.y / h.radii.y,
    d.z / h.radii.z,
  ).normalize();
  return {
    theta: Math.atan2(u.x, -u.y),
    phi: Math.acos(u.z),
    outside: -h.penetration(p),
  };
};
describe("hair fit", () => {
  for (const face of faces)
    it("no hairstyle covers the eyes on " + face.id, () => {
      for (const hair of hairs) {
        const c = configFor(face.id, hair.id),
          z = levels(c).headZ,
          parts = generateHair({ config: c, z, q: "preview" });
        // Eye measurements are head design mm; the head group is scaled into the world.
        const S = HEAD_SCALE,
          reach = (c.face.eyeSpacing / 2 + c.face.eyeSize) * S,
          eye = z + eyeZ(c.face) * S;
        const covering = verts(parts, () => true).filter((v) => {
          return (
            Math.abs(v.x) < reach &&
            Math.abs(v.z - eye) < c.face.eyeSize * 0.9 * S &&
            v.y < headPoint(c.head, v.x, v.z - z) + 0.5 * S
          );
        });
        expect(covering.length, hair.id).toBe(0);
        disposeParts(parts);
      }
    });
  it("hair stays inside the beanie for every hairstyle and face shape", () => {
    for (const face of faces)
      for (const hair of hairs) {
        const c = configFor(face.id, hair.id, "accessory-hat"),
          fit = resolveFit(c),
          parts = generateHair({
            config: c,
            z: levels(c).headZ,
            q: "preview",
            fit,
          });
        const poking = verts(parts, () => true).filter((v) => {
          const a = headAngles(c, v);
          return (
            a.phi < fit.brimPhi(a.theta) - 0.2 &&
            a.outside > fit.capOffset + 1.1
          );
        });
        expect(poking.length, face.id + " " + hair.id).toBe(0);
        disposeParts(parts);
      }
  });
  it("hairstyles have distinct silhouettes", () => {
    const grid = (pts: T.Vector3[], axis: "x" | "y") => {
      const n = 36,
        cells = new Set<number>();
      for (const v of pts) {
        const i = Math.floor(((axis === "x" ? v.x : v.y) + 36) / (72 / n)),
          j = Math.floor((v.z - 30) / (72 / n));
        if (i >= 0 && i < n && j >= 0 && j < n) cells.add(j * n + i);
      }
      return cells;
    };
    const iou = (a: Set<number>, b: Set<number>) => {
      let both = 0;
      a.forEach((x) => b.has(x) && both++);
      return both / (a.size + b.size - both);
    };
    const shapes = hairs.map((h) => {
      const c = configFor(h.id);
      const parts = generateHair({
        config: c,
        z: levels(c).headZ,
        q: "preview",
      });
      const v = verts(parts, () => true);
      disposeParts(parts);
      return { id: h.id, front: grid(v, "x"), side: grid(v, "y") };
    });
    for (let i = 0; i < shapes.length; i++)
      for (let j = i + 1; j < shapes.length; j++) {
        const best = Math.min(
          iou(shapes[i].front, shapes[j].front),
          iou(shapes[i].side, shapes[j].side),
        );
        // Short cuts share an outline and differ in fringe direction; everything
        // else must differ clearly in silhouette.
        expect(best, shapes[i].id + " vs " + shapes[j].id).toBeLessThan(0.9);
      }
  });
});
describe("accessory fit", () => {
  for (const glasses of ["accessory-glasses", "accessory-round glasses", "accessory-sunglasses"])
    it(glasses + " rims and bridge never touch the face", () => {
      for (const face of faces)
        for (const eyes of catalog.filter((p) => p.group === "eyes")) {
          const c = configFor(face.id, eyes.id, glasses),
            h = headFrame(c.head, levels(c).headZ),
            parts = generateCharacter(c, "preview");
          const frame = verts(parts, (p) =>
            /Glasses rim|Glasses bridge/.test(p.name),
          );
          expect(frame.length).toBeGreaterThan(0);
          for (const v of frame)
            expect(h.penetration(v), face.id + eyes.id).toBeLessThan(-0.2);
          // The fringe is trimmed above the rims.
          const rimTop = Math.max(...frame.map((v) => v.z));
          const fringeLow = verts(parts, (p) => p.category === "Hair").filter(
            (v) => Math.abs(v.x) < 6 && v.y < -10 && v.z < rimTop - 0.5,
          );
          expect(fringeLow.length, face.id).toBe(0);
          disposeParts(parts);
        }
    });
});
describe("garment fit", () => {
  for (const top of tops)
    it(top.id + ": collars and hood clear the chin on every face", () => {
      for (const face of faces) {
        const c = configFor(face.id, top.id),
          h = headFrame(c.head, levels(c).headZ),
          parts = generateCharacter(c, "preview");
        const collar = verts(parts, (p) => /hood|collar/i.test(p.name));
        for (const v of collar)
          expect(h.penetration(v), face.id).toBeLessThan(0.05);
        disposeParts(parts);
      }
    });
  it("hands and forearms hang clear of the garment and the hips", () => {
    for (const top of tops) {
      const c = configFor(top.id),
        f = bodyFrame(c),
        parts = generateCharacter(c, "preview");
      const hands = verts(parts, (p) => /palm|Thumb/.test(p.name));
      if (f.fit.pocketPose) expect(hands.length).toBe(0);
      for (const v of hands) {
        const zr = v.z - f.l.waist;
        if (zr < f.hemZ || zr > f.H) continue;
        const a = Math.atan2(v.y - f.core(zr)[2], v.x);
        const s = f.topPoint(a, zr);
        expect(Math.hypot(v.x, v.y - f.core(zr)[2]), top.id).toBeGreaterThan(
          Math.hypot(s.x, s.y - f.core(zr)[2]) - 0.3,
        );
      }
      disposeParts(parts);
    }
  });
  it("untucked tops cover the waistband, loops and button", () => {
    for (const top of tops.filter((t) => t.id !== "top-shirt"))
      for (const bottom of ["bottom-jeans", "bottom-pants", "bottom-shorts"]) {
        const c = configFor(top.id, bottom),
          f = bodyFrame(c),
          parts = generateCharacter(c, "preview");
        const waist = verts(parts, (p) =>
          /pelvic yoke|Belt loop|Waist button|belt/i.test(p.name),
        ).filter((v) => v.z - f.l.waist > f.hemZ + 0.4);
        for (const v of waist) {
          const zr = v.z - f.l.waist,
            cy = f.core(zr)[2],
            a = Math.atan2(v.y - cy, v.x),
            band = zr < f.hemZ + (top.id === "top-t-shirt" ? 1.3 : 3.4) + 1.3,
            s = f.topPoint(
              a,
              zr,
              top.id === "top-t-shirt" ? 0.15 : band ? -0.62 : -0.5,
            );
          expect(Math.hypot(v.x, v.y - cy), top.id + bottom).toBeLessThan(
            Math.hypot(s.x, s.y - cy) + 0.05,
          );
        }
        disposeParts(parts);
      }
  });
  it("soles rest on the base", () => {
    for (const shoes of catalog.filter((p) => p.group === "shoes")) {
      const c = configFor(shoes.id),
        parts = generateCharacter(c, "preview");
      const sole = verts(parts, (p) => /sole/i.test(p.name));
      const minZ = Math.min(...sole.map((v) => v.z));
      expect(minZ).toBeLessThan(c.base.height);
      expect(minZ).toBeGreaterThan(c.base.height - 0.5);
      disposeParts(parts);
    }
  });
});
describe("risky combinations print as one solid", () => {
  const combos = [
    ["hair-ponytail", "accessory-hat"],
    ["hair-curly", "accessory-hat", "look-cozy"],
    ["hair-short messy", "accessory-glasses", "top-jacket"],
    ["hair-long straight", "accessory-round glasses", "look-occasion"],
    ["hair-layered", "accessory-beard", "expression-wide smile"],
    ["hair-bob", "heart-shaped", "look-weekender"],
    ["hair-side parted", "gentle-oval", "look-city", "accessory-beard"],
    ["hair-short straight", "soft-round", "bottom-skirt", "shoe-boots"],
    ["hair-two braids", "top-hoodie", "heart-shaped"],
    ["hair-twin tails", "accessory-hat", "top-hoodie"],
    ["hair-top bun", "accessory-hat"],
    ["hair-space buns", "accessory-round glasses"],
    ["hair-afro", "accessory-hat", "gentle-oval"],
    ["hair-long wavy", "top-hoodie", "accessory-glasses"],
    ["hair-wolf cut", "accessory-beard"],
    ["bottom-cargo", "top-hoodie", "shoe-high-tops"],
    ["bottom-wide-leg", "shoe-rain boots", "top-sweater"],
    ["bottom-joggers", "top-shirt", "shoe-boots"],
    ["bottom-leggings", "shoe-rain boots", "top-jacket"],
    ["bottom-denim shorts", "shoe-slip-ons", "top-t-shirt"],
    ["bottom-joggers", "shoe-high-tops", "top-t-shirt"],
    ["top-tank top", "bottom-skirt", "hair-long wavy"],
    ["top-vest", "accessory-hat", "hair-curly"],
    ["top-cardigan", "hair-long straight", "accessory-round glasses"],
    ["top-bomber", "hair-two braids", "heart-shaped"],
    ["top-polo", "accessory-glasses", "soft-round"],
    ["top-denim jacket", "hair-twin tails", "accessory-beard"],
    ["top-long-sleeve tee", "hair-ponytail", "gentle-oval"],
    ["extra-scarf", "top-hoodie", "hair-long wavy"],
    ["extra-scarf", "top-jacket", "accessory-beard", "heart-shaped"],
    ["extra-backpack", "hair-long straight", "top-jacket"],
    ["extra-backpack", "top-vest", "bottom-skirt"],
    ["extra-crossbody bag", "top-shirt", "accessory-cap"],
    ["extra-crossbody bag", "top-tank top", "bottom-denim shorts"],
    ["accessory-cap", "hair-twin tails"],
    ["accessory-cap", "hair-afro", "soft-round"],
    // Engine 8 catalog expansion.
    ["top-peacoat", "bottom-palazzo", "accessory-beret", "hair-locs"],
    ["top-zip hoodie", "extra-scarf", "hair-high ponytail", "accessory-bucket hat"],
    ["top-puff blouse", "bottom-mini skirt", "hair-half up", "accessory-sunglasses"],
    ["top-turtleneck", "bottom-bermuda", "hair-pixie", "extra-backpack"],
    ["hair-shoulder curls", "accessory-bucket hat", "extra-crossbody bag"],
    ["hair-slicked back", "accessory-beret", "top-zip hoodie"],
  ];
  for (const ids of combos)
    it(ids.join(" + "), async () => {
      const result = await preparePrint(configFor(...ids));
      expect(result.report.valid).toBe(true);
      expect(result.report.components).toBe(1);
    });
});

describe("body accessories", () => {
  it("the scarf clears the chin on every face and collar", () => {
    for (const face of faces)
      for (const top of ["top-hoodie", "top-jacket", "top-bomber", "top-shirt"]) {
        const c = configFor(face.id, top, "extra-scarf"),
          h = headFrame(c.head, levels(c).headZ),
          parts = generateCharacter(c, "preview");
        const scarf = verts(parts, (p) => /Scarf/.test(p.name));
        expect(scarf.length).toBeGreaterThan(0);
        for (const v of scarf)
          expect(h.penetration(v), face.id + " " + top).toBeLessThan(0.05);
        disposeParts(parts);
      }
  });
  it("a scarf folds the hoodie hood away", () => {
    const parts = generateCharacter(configFor("top-hoodie", "extra-scarf"), "preview");
    expect(parts.some((p) => p.name === "Folded hood")).toBe(false);
    disposeParts(parts);
  });
});
