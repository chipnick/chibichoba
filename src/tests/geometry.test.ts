import { describe, it, expect } from "vitest";
import * as T from "three";
import {
  defaults,
  parseConfig,
  serializeConfig,
  configSchema,
} from "../types/config";
import {
  generateCharacter,
  bounds,
  disposeParts,
  getAttachments,
  validateCompatibility,
} from "../geometry/assembly";
import { generateHead } from "../geometry/head";
import {
  generateFace,
  generateEyes,
  generateNose,
  generateMouth,
} from "../geometry/face";
import { generateHair } from "../geometry/hair";
import {
  generateTorso,
  generateArms,
  generateHands,
  generateLegs,
  generateShoes,
  levels,
} from "../geometry/body";
import { generateClothing } from "../geometry/clothing";
import { generateBase } from "../geometry/base";
import { validateMesh } from "../printing/validation";
import { preparePrint } from "../printing/boolean";
import { presets } from "../presets";
const clone = () => structuredClone(defaults);
describe("procedural engine", () => {
  it("all generators return finite nonempty geometry", () => {
    const config = clone(),
      q = "preview" as const;
    // Relaxed pose so arms and hands are generated (pocket poses hide them).
    config.clothing.style = "t-shirt";
    const z = levels(config).headZ;
    const p = { config, q, z };
    const sets = [
      generateHead({ head: config.head, z, skin: config.face.skinColor, q }),
      generateFace(p),
      generateEyes(p),
      generateNose(p),
      generateMouth(p),
      generateHair(p),
      generateTorso(p),
      generateArms(p),
      generateHands(p),
      generateLegs(p),
      generateShoes(p),
      generateClothing(p),
      generateBase({ base: config.base, q }),
    ];
    for (const parts of sets) {
      expect(parts.length).toBeGreaterThan(0);
      for (const part of parts) {
        const a = part.geometry.attributes.position.array;
        expect(a.length).toBeGreaterThan(0);
        expect([...a].every(Number.isFinite)).toBe(true);
      }
      disposeParts(parts);
    }
  });
  it("is deterministic", () => {
    const a = generateCharacter(defaults),
      b = generateCharacter(defaults);
    expect(a.length).toBe(b.length);
    a.forEach((p, i) =>
      expect(p.geometry.attributes.position.array).toEqual(
        b[i].geometry.attributes.position.array,
      ),
    );
    disposeParts(a);
    disposeParts(b);
  });
  it("hair follows head width and retains crown intersection", () => {
    const c = clone();
    c.head.width = 48;
    const a = generateHair({ config: defaults, z: 70, q: "preview" }),
      b = generateHair({ config: c, z: 70, q: "preview" });
    expect(bounds(b).width).toBeGreaterThan(bounds(a).width);
    b[0].geometry.computeBoundingBox();
    expect(b[0].geometry.boundingBox!.min.z).toBeLessThan(
      70 + c.head.height / 2,
    );
    disposeParts(a);
    disposeParts(b);
  });
  it("body height moves the head and attachment sockets", () => {
    const c = clone();
    c.body.height += 5;
    expect(levels(c).headZ - levels(defaults).headZ).toBe(5);
    expect(
      getAttachments(c).HEAD_SOCKET[2] -
        getAttachments(defaults).HEAD_SOCKET[2],
    ).toBe(5);
  });
  it("accepts limits and rejects invalid values", () => {
    for (const key of ["width", "height", "depth"] as const) {
      for (const value of {
        width: [34, 48],
        height: [36, 48],
        depth: [30, 42],
      }[key]) {
        const c = clone();
        c.head[key] = value;
        const parts = generateCharacter(c);
        expect(bounds(parts).height).toBeGreaterThan(70);
        disposeParts(parts);
      }
    }
    const c = clone();
    c.head.width = 0;
    expect(configSchema.safeParse(c).success).toBe(false);
  });
  it("round trips JSON and rejects old/untrusted configurations", () => {
    expect(parseConfig(JSON.parse(serializeConfig(defaults)))).toEqual(
      defaults,
    );
    expect(() => parseConfig({ version: 99 })).toThrow();
  });
  it("reports topology failures and proper box dimensions", () => {
    const box = new T.BoxGeometry(10, 20, 30);
    expect(validateMesh(box).valid).toBe(true);
    expect(validateMesh(box).dimensions).toEqual({
      width: 10,
      depth: 20,
      height: 30,
    });
    const plane = new T.PlaneGeometry();
    expect(validateMesh(plane).valid).toBe(false);
    box.dispose();
    plane.dispose();
  });
  it("accepts compatible boundary dimensions", () => {
    const c = clone();
    c.head.width = 34;
    c.face.eyeSpacing = 18;
    c.face.eyeSize = 5.5;
    expect(validateCompatibility(c)).toEqual([]);
    c.base.diameter = 42;
    c.body.shoulderWidth = 28;
    expect(validateCompatibility(c)).toEqual([]);
    c.face.eyeSpacing = 40;
    expect(validateCompatibility(c).length).toBeGreaterThan(0);
  });
  it("regression presets generate geometry", () => {
    for (const preset of presets) {
      const p = generateCharacter(preset.config);
      expect(bounds(p).height).toBeGreaterThan(80);
      disposeParts(p);
    }
  });
  it("unions and exports a complete default character with correct STL dimensions", async () => {
    const { stl, report } = await preparePrint(clone());
    expect(report.valid).toBe(true);
    expect(report.components).toBe(1);
    expect(report.openEdges).toBe(0);
    const view = new DataView(stl);
    const n = view.getUint32(80, true);
    expect(n).toBe(report.triangles);
    expect(stl.byteLength).toBe(84 + n * 50);
    const box = new T.Box3();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) {
        const o = 84 + i * 50 + 12 + j * 12;
        box.expandByPoint(
          new T.Vector3(
            view.getFloat32(o, true),
            view.getFloat32(o + 4, true),
            view.getFloat32(o + 8, true),
          ),
        );
      }
    expect(box.getSize(new T.Vector3()).z).toBeCloseTo(
      report.dimensions.height,
      3,
    );
    expect(report.dimensions.height).toBeGreaterThan(90);
    expect(report.dimensions.height).toBeLessThan(115);
    expect(report.volume).toBeGreaterThan(10000);
  });
});
