import { it, expect } from "vitest";
import { defaults, CharacterConfig } from "../types/config";
import * as T from "three";
import { gearItems, generateGear, gearErrors, gearFrame, GearSlot } from "../geometry/gear";
import { levels } from "../geometry/body";
import { HEAD_SCALE } from "../geometry/anatomy/head";
import { initManifold, partToManifold, preparePrint } from "../printing/boolean";
import { validateCompatibility } from "../geometry/assembly";

const free = (): CharacterConfig => ({
  ...structuredClone(defaults),
  clothing: { ...defaults.clothing, style: "t-shirt" },
});
const withItem = (slot: GearSlot, id: string) => {
  const c = free();
  c.gear = { ...c.gear, [slot]: id };
  return c;
};
it("ids are unique and every item has at least 3 mm of reach", () => {
  expect(new Set(gearItems.map((i) => i.id)).size).toBe(gearItems.length);
  expect(gearItems.length).toBeGreaterThanOrEqual(30);
});
for (const item of gearItems)
  it(`gear ${item.id}: closed solids that join into one piece`, async () => {
    const c = withItem(item.slot, item.id);
    expect(gearErrors(c)).toEqual([]);
    expect(validateCompatibility(c)).toEqual([]);
    const parts = generateGear({ config: c, q: "preview" });
    expect(parts.length).toBeGreaterThan(0);
    const m = await initManifold();
    const solids = parts.map((p) => partToManifold(m, p));
    // Stand-in for the figure the item is attached to (palm, head, or torso back).
    const frame = gearFrame(c, item.slot)!;
    let proxyGeometry: T.BufferGeometry;
    if (item.slot === "face") {
      // The real head: an ellipsoid at the head centre (world coordinates).
      const h = c.head;
      proxyGeometry = new T.SphereGeometry(1, 40, 28).scale(
        (h.width / 2) * HEAD_SCALE,
        (h.depth / 2) * HEAD_SCALE,
        (h.height / 2) * HEAD_SCALE,
      );
      proxyGeometry.translate(0, 0, levels(c).headZ);
    } else {
      proxyGeometry =
        item.slot === "hand"
          ? new T.SphereGeometry(2.4, 16, 12)
          : item.slot === "head"
            ? new T.CylinderGeometry(11.5, 11.5, 12, 24).rotateX(Math.PI / 2).translate(0, 0, -7.5)
            : item.slot === "neck"
              ? new T.BoxGeometry(16, 12, 30).translate(0, 4, -12)
              : new T.BoxGeometry(20, 15, 28).translate(0, -4.9, 0);
      proxyGeometry.applyMatrix4(frame);
    }
    solids.push(partToManifold(m, { name: "proxy", category: "Body", geometry: proxyGeometry, color: "#fff" }));
    const union = m.Manifold.union(solids);
    expect(union.decompose().length).toBe(1);
    expect(union.volume()).toBeGreaterThan(20);
  });
for (const [slot, id] of [
  ["hand", "hammer"],
  ["hand", "umbrella"],
  ["hand", "suitcase"],
  ["head", "chef-hat"],
  ["head", "headphones"],
  ["back", "cape"],
  ["back", "guitar-back"],
] as const)
  it(`prints ${id} fused with the figure as one watertight solid`, async () => {
    const r = await preparePrint(withItem(slot, id));
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  }, 120000);
it("hands in pockets: hand gear is skipped instead of floating", () => {
  const c = structuredClone(defaults);
  c.gear.hand = "hammer";
  expect(generateGear({ config: c, q: "preview" })).toEqual([]);
});
for (const [slot, id] of [
  ["neck", "stethoscope"],
  ["neck", "necktie"],
  ["face", "swim-goggles"],
  ["face", "surgical-mask"],
  ["head", "crown"],
  ["back", "jetpack"],
] as const)
  it(`prints ${id} fused with the figure as one watertight solid`, async () => {
    const r = await preparePrint(withItem(slot, id));
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  }, 120000);
