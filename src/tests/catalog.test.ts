import * as T from "three";
import { it, expect } from "vitest";
import {
  catalog,
  applyPreset,
  randomCuratedConfig,
  presetSelected,
} from "../presets/catalog";
import { defaults, parseConfig } from "../types/config";
import { preparePrint } from "../printing/boolean";
import { sculpt } from "../geometry/primitives/sculpt";
import { validateMesh } from "../printing/validation";
it("catalog has unique ids and explicit production mappings", () => {
  expect(new Set(catalog.map((p) => p.id)).size).toBe(catalog.length);
  for (const p of catalog) {
    expect(p.production.generator).toBe("sculpt-v2");
    const c = applyPreset(defaults, p);
    expect(parseConfig(c)).toEqual(c);
    expect(presetSelected(c, p)).toBe(true);
  }
});
it("profile surfaces are sewn, consistently oriented solids", () => {
  const g = sculpt([
    { z: 0, rx: 4, ry: 3 },
    { z: 2, rx: 5, ry: 4 },
    { z: 8, rx: 4, ry: 3 },
  ]);
  expect(validateMesh(g).valid).toBe(true);
  g.dispose();
});
it("randomizes from curated choices and migrates legacy JSON", () => {
  for (let i = 0; i < 20; i++)
    expect(() => parseConfig(randomCuratedConfig())).not.toThrow();
  const c = JSON.parse(JSON.stringify(defaults));
  delete c.clothing.bottom;
  delete c.clothing.shoes;
  delete c.accessories.style;
  delete c.base.color;
  expect(parseConfig(c).clothing.bottom).toBe("jeans");
});
for (const preset of catalog)
  it("production mapping: " + preset.id, async () => {
    const result = await preparePrint(applyPreset(defaults, preset));
    expect(result.report.valid).toBe(true);
    expect(result.report.components).toBe(1);
  });
it("can replace a preview part without changing production geometry", async () => {
  const { createPreviewModel, registerPartPreview } =
    await import("../preview/model");
  let disposed = false;
  const unregister = registerPartPreview(
    "test-hair",
    "Hair",
    () => true,
    async () => {
      const object = new T.Group();
      object.name = "replacement-hair";
      return {
        object,
        dispose: () => {
          disposed = true;
        },
      };
    },
  );
  const model = await createPreviewModel(defaults);
  expect(model.object.children.some((o) => o.name === "replacement-hair")).toBe(
    true,
  );
  expect(
    model.object.children.some((o) => o.name === "Sculpted hair silhouette"),
  ).toBe(false);
  model.dispose();
  unregister();
  expect(disposed).toBe(true);
});
it("updates colors without rebuilding customer preview geometry", async () => {
  const { createPreviewModel, geometrySignature } =
    await import("../preview/model");
  const model = await createPreviewModel(defaults);
  const before = model.object.children.map((o) =>
    o instanceof T.Mesh ? o.geometry.uuid : o.uuid,
  );
  const next = structuredClone(defaults);
  next.hair.color = "#c1945f";
  expect(geometrySignature(next)).toBe(geometrySignature(defaults));
  model.updateColors?.(next);
  expect(
    model.object.children.map((o) =>
      o instanceof T.Mesh ? o.geometry.uuid : o.uuid,
    ),
  ).toEqual(before);
  // The default figure wears kit hair (a GLB component): find it by its
  // material slot, as the colour update does, not by a recipe part name.
  const hair: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  model.object.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      !Array.isArray(o.material) &&
      (o.userData.materialSlot ?? o.material.name) === "hair"
    )
      hair.push(o);
  });
  expect(hair.length).toBeGreaterThan(0);
  for (const mesh of hair)
    expect(mesh.material.color.getHexString()).toBe("c1945f");
  model.dispose();
});
it("keeps the nameplate preset selected after personalizing its text", () => {
  const preset = catalog.find((p) => p.id === "base-name")!;
  const c = applyPreset(defaults, preset);
  c.base.text = "MILA";
  expect(presetSelected(c, preset)).toBe(true);
  c.base.text = "";
  expect(presetSelected(c, preset)).toBe(false);
});
