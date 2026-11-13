import { it, expect } from "vitest";
import * as T from "three";
import {
  componentAssets,
  componentFor,
  componentCompatible,
  assetCompatibilityErrors,
} from "../assets/registry";
import { encodeMeshParts, decodeMeshParts } from "../assets/codec";
import {
  assetBytes,
  defaultAssetResolver,
  loadPreviewComponent,
  assetTransform,
} from "../assets/runtime";
import { defaults } from "../types/config";
import { bounds, disposeParts } from "../geometry/assembly";
for (const asset of componentAssets)
  it("GLB/production correspondence: " + asset.id, async () => {
    const c = structuredClone(defaults);
    if (asset.category === "Hair")
      c.hair.style = asset.compatibility.selector as typeof c.hair.style;
    else
      c.clothing.style = asset.compatibility
        .selector as typeof c.clothing.style;
    const parts = decodeMeshParts(
      await assetBytes(asset.production.url, asset.production.sha256),
    );
    const matrix = assetTransform(asset, c);
    parts.forEach((p) => p.geometry.applyMatrix4(matrix));
    const production = bounds(parts),
      preview = await loadPreviewComponent(asset, c);
    const box = new T.Box3().setFromObject(preview);
    const size = box.getSize(new T.Vector3());
    expect(size.x).toBeCloseTo(production.width, 4);
    expect(size.y).toBeCloseTo(production.depth, 4);
    expect(size.z).toBeCloseTo(production.height, 4);
    expect(asset.production.validated).toBe(true);
    expect(asset.production.report.components).toBe(1);
    disposeParts(parts);
    preview.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          m.dispose();
      }
    });
  });
it("round trips bounded binary production parts and rejects corrupt/truncated assets", () => {
  const g = new T.BoxGeometry(2, 3, 4);
  const parts = [
    {
      name: "Test",
      category: "Hair",
      color: "#49342e",
      materialSlot: "hair",
      geometry: g,
    },
  ];
  const bytes = encodeMeshParts(parts),
    decoded = decodeMeshParts(bytes);
  expect(decoded[0].materialSlot).toBe("hair");
  expect(decoded[0].geometry.attributes.position.array).toEqual(
    g.attributes.position.array,
  );
  expect(() => decodeMeshParts(bytes.slice(0, 18))).toThrow();
  const broken = bytes.slice(0);
  new DataView(broken).setUint32(4, 999, true);
  expect(() => decodeMeshParts(broken)).toThrow();
  disposeParts(decoded);
  g.dispose();
});
it("rejects tampered preview/production bytes", async () => {
  const bytes = new Uint8Array([1, 2, 3]).buffer;
  await expect(
    assetBytes("/components/tamper.glb", "0".repeat(64), async () => bytes),
  ).rejects.toThrow("checksum");
});
it("enforces component compatibility and explicit missing IDs", () => {
  const c = structuredClone(defaults),
    top = componentFor(c, "Clothing")!;
  expect(componentCompatible(top, c)).toBe(true);
  c.body.height = 20;
  expect(componentCompatible(top, c)).toBe(false);
  c.clothing.assetId = top.id;
  expect(assetCompatibilityErrors(c).length).toBeGreaterThan(0);
  c.hair.assetId = "missing";
  expect(assetCompatibilityErrors(c).join(" ")).toContain("unavailable");
});
it("keeps the asset catalog deterministic and contains no reference-derived source", async () => {
  expect(componentAssets.length).toBe(14);
  expect(new Set(componentAssets.map((a) => a.id)).size).toBe(14);
  for (const a of componentAssets) {
    expect(a.source.kind).toBe("authored");
    expect(
      (await defaultAssetResolver(a.preview.url)).byteLength,
    ).toBeGreaterThan(1000);
  }
});
it("selects explicit imported components without requiring every category or selecting two cards", async () => {
  const { applyPreset, presetSelected, catalog } =
    await import("../presets/catalog");
  const preset = {
    ...catalog.find((p) => p.group === "hair")!,
    id: "custom-bob-test",
    parameters: {
      componentIds: { Hair: "hair-bob" },
      hair: { style: "bob" as const },
    },
  };
  expect(presetSelected(defaults, preset)).toBe(false);
  const c = applyPreset(defaults, preset);
  expect(c.componentIds).toEqual({ Hair: "hair-bob" });
  expect(componentFor(c, "Hair")?.id).toBe("hair-bob");
  expect(presetSelected(c, preset)).toBe(true);
  expect(
    presetSelected(
      c,
      catalog.find((p) => p.id === "hair-bob")!,
    ),
  ).toBe(false);
  const restored = applyPreset(
    c,
    catalog.find((p) => p.id === "hair-short wavy")!,
  );
  expect(restored.componentIds?.Hair).toBeUndefined();
});
it("reports unavailable explicit preview components instead of silently showing a stock character", async () => {
  const { createPreviewModel } = await import("../preview/model");
  const c = structuredClone(defaults);
  c.componentIds = { Hair: "not-installed" };
  await expect(createPreviewModel(c)).rejects.toThrow("unavailable");
});
