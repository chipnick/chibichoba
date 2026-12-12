import * as T from "three";
import { it, expect, describe } from "vitest";
import { defaults, parseConfig } from "../types/config";
import { preparePrint } from "../printing/boolean";
import { productionCharacter } from "../assets/runtime";
import { disposeParts, validateCompatibility } from "../geometry/assembly";
import { generateCompanion, companionAnchor } from "../geometry/companion";
import { catalog, applyPreset } from "../presets/catalog";
import { steps } from "../presets/steps";
import { palettes } from "../presets/palettes";
import { geometrySignature, slotColor, remapSlot } from "../preview/model";
const clone = () => structuredClone(defaults);
describe("engine 9: companions, keychain, gift box, colors", () => {
  it("loads designs saved before engine 9 with the new defaults", () => {
    const old = JSON.parse(JSON.stringify(defaults));
    delete old.companion;
    delete old.keychain;
    delete old.giftBox;
    const c = parseConfig(old);
    expect(c.companion.kind).toBe("none");
    expect(c.keychain.enabled).toBe(false);
    expect(c.giftBox.enabled).toBe(false);
    expect(c.accessories.headwearColor).toBeUndefined();
  });
  it("every step section refers to a real group or palette", () => {
    const groups = new Set(catalog.map((p) => p.group));
    for (const step of steps)
      for (const s of step.sections) {
        if (s.kind === "presets") expect(groups.has(s.group), s.group).toBe(true);
        if (s.kind === "color") expect(palettes[s.palette].length).toBeGreaterThan(4);
      }
    for (const palette of Object.values(palettes))
      for (const [, hex] of palette) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("companions stand on the plinth, clear of the shoes and inside the edge", () => {
    for (const p of catalog.filter((p) => p.group === "companion")) {
      const c = applyPreset(clone(), p);
      expect(validateCompatibility(c), p.id).toEqual([]);
      const parts = generateCompanion(c, "preview");
      if (c.companion.kind === "none") {
        expect(parts).toEqual([]);
        continue;
      }
      const box = new T.Box3();
      for (const part of parts) {
        part.geometry.computeBoundingBox();
        box.union(part.geometry.boundingBox!);
      }
      // The flat top ends where the plinth's bevel starts.
      const flat = c.base.diameter / 2 - c.base.bevel;
      // Sinks into the plinth top, never below it.
      expect(box.min.z, p.id).toBeGreaterThan(c.base.height - 0.6);
      expect(box.min.z, p.id).toBeLessThan(c.base.height);
      // Shoes reach 12.7 mm to the side.
      expect(box.min.x, p.id).toBeGreaterThan(13.2);
      let reach = 0;
      for (const part of parts) {
        const pos = part.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++)
          reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getY(i)));
      }
      expect(reach, p.id).toBeLessThanOrEqual(flat + 0.01);
      disposeParts(parts);
    }
  });
  it("the left companion mirrors the right one", () => {
    const c = applyPreset(clone(), catalog.find((p) => p.id === "companion-cat")!);
    const right = companionAnchor(c);
    c.companion.side = "left";
    expect(companionAnchor(c).x).toBeCloseTo(-right.x);
  });
  it("a companion on a too-small base is refused, not printed off the edge", () => {
    const c = clone();
    c.companion.kind = "puppy";
    expect(validateCompatibility(c).join(" ")).toMatch(/companion needs a base/);
  });
  it("a keychain has no plinth and a loop on its crown", async () => {
    for (const style of ["none", "cap"] as const) {
      const c = clone();
      c.keychain.enabled = true;
      c.accessories.style = style;
      const parts = await productionCharacter(c, "preview");
      expect(parts.some((p) => p.category === "Base")).toBe(false);
      const loop = parts.find((p) => p.name === "Keychain loop")!;
      expect(loop).toBeDefined();
      const all = new T.Box3(),
        ring = new T.Box3();
      for (const p of parts) {
        p.geometry.computeBoundingBox();
        all.union(p.geometry.boundingBox!);
      }
      loop.geometry.computeBoundingBox();
      ring.copy(loop.geometry.boundingBox!);
      // The loop crowns the figure and stands clear of it.
      expect(ring.max.z).toBeCloseTo(all.max.z, 3);
      expect(ring.max.z - ring.min.z).toBeGreaterThan(7);
      disposeParts(parts);
    }
  });
  it("recolors hats, frames and bags without rebuilding geometry", () => {
    const c = clone();
    c.accessories.style = "cap";
    expect(slotColor(remapSlot("trim", "Accessories")!, c)).toBe(c.clothing.secondaryColor);
    expect(slotColor(remapSlot("#bb896f", "Accessories")!, c)).toBe("#bb896f");
    const before = geometrySignature(c);
    c.accessories.headwearColor = "#c63d36";
    c.accessories.frameColor = "#b9bcc0";
    c.accessories.carryColor = "#d6a33c";
    c.companion.color = "#9a9896";
    c.giftBox = { ...c.giftBox, enabled: true, name: "Соломія" };
    c.keychain.hardware = "carabiner";
    expect(geometrySignature(c)).toBe(before);
    expect(slotColor(remapSlot("trim", "Accessories")!, c)).toBe("#c63d36");
    expect(slotColor(remapSlot("#4a403a", "Accessories")!, c)).toBe("#b9bcc0");
    expect(slotColor(remapSlot("trim", "Extras")!, c)).toBe("#d6a33c");
    // The outfit trim itself is untouched.
    expect(slotColor(remapSlot("trim", "Clothing")!, c)).toBe(c.clothing.secondaryColor);
  });
});
describe("engine 9 prints as one solid", () => {
  it("keychain figure", async () => {
    const c = clone();
    c.keychain.enabled = true;
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  });
  it("keychain under a beanie", async () => {
    const c = clone();
    c.keychain.enabled = true;
    c.accessories.style = "hat";
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  });
  it("companion on the left", async () => {
    const c = applyPreset(clone(), catalog.find((p) => p.id === "companion-bunny")!);
    c.companion.side = "left";
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  });
});
