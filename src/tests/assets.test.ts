import { it, expect, afterEach } from "vitest";
import * as T from "three";
import { createHash } from "node:crypto";
import {
  componentAssets,
  componentFor,
  componentCompatible,
  assetCompatibilityErrors,
  registerComponent,
} from "../assets/registry";
import { encodeMeshParts, decodeMeshParts } from "../assets/codec";
import {
  assetBytes,
  loadPreviewComponent,
  assetTransform,
  productionCharacter,
  AssetResolver,
  defaultAssetResolver,
} from "../assets/runtime";
import { ComponentAsset } from "../assets/schema";
import { defaults } from "../types/config";
import { bounds, disposeParts } from "../geometry/assembly";
import { generateHair } from "../geometry/hair";
import { levels } from "../geometry/body";
import { writeGLB } from "../../scripts/asset-tools";
import { catalog, applyPreset, presetSelected } from "../presets/catalog";
import {
  hairAssets,
  topAssets,
  fitRules,
  activeFitRules,
  hairVariantKey,
} from "../assets/library";
import { faceShapeOf } from "../presets/faceShapes";
const sha = (b: ArrayBuffer) =>
  createHash("sha256").update(new Uint8Array(b)).digest("hex");
/** An "artist" bob component baked from the recipe, registered at runtime like an import. */
function fixture() {
  const c = structuredClone(defaults);
  c.hair.style = "bob";
  const l = levels(c);
  const parts = generateHair({ config: c, z: l.headZ, q: "preview" });
  parts.forEach((p) => {
    p.geometry.translate(0, 0, -l.headZ);
    p.materialSlot = "hair";
  });
  const glb = writeGLB(parts),
    bin = encodeMeshParts(parts);
  const files: Record<string, ArrayBuffer> = {
    "/components/test-bob.glb": glb,
    "/components/test-bob.meshbin": bin,
  };
  // Fixture files first; shipped components (public/components) otherwise.
  const resolver: AssetResolver = async (url) =>
    files[url] ?? defaultAssetResolver(url);
  const asset: ComponentAsset = {
    id: "test-bob",
    category: "Hair",
    name: "Artist bob",
    version: "1.0.0",
    thumbnail: "live",
    preview: { url: "/components/test-bob.glb", sha256: sha(glb) },
    production: {
      url: "/components/test-bob.meshbin",
      sha256: sha(bin),
      format: "chibi-mesh-v1",
      validated: true,
      report: { triangles: 1, components: 1, volume: 1 },
    },
    attachment: {
      socket: "HAIR_SOCKET",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    },
    compatibility: {
      headScalable: true,
      referenceHead: { width: 40, height: 42, depth: 34 },
      referenceBody: {
        height: 26,
        shoulderWidth: 22,
        torsoWidth: 20,
        armLength: 19,
      },
      selector: "bob",
      conflicts: [],
    },
    materials: [{ slot: "hair", name: "hair", colors: ["#49342e"] }],
    attachmentPoints: {},
    source: { kind: "imported", description: "Test fixture" },
  };
  parts.forEach((p) => p.geometry.dispose());
  return { asset, resolver };
}
let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});
it("ships no baked authored components: built-in assets are live recipes", () => {
  expect(componentAssets.every((a) => a.source.kind === "imported")).toBe(true);
  // Since kit phase 4 the default figure wears its baked kit hair variant.
  expect(componentFor(defaults, "Hair")?.compatibility.selector).toBe(
    hairVariantKey(defaults, faceShapeOf(defaults.head)),
  );
});
it("every built-in preset carries asset metadata", () => {
  for (const p of catalog.filter((p) => p.group !== "looks")) {
    expect(p.asset, p.id).toBeDefined();
    expect(p.asset!.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(p.asset!.socket).toBeTruthy();
    expect(p.asset!.attachmentPoints.length).toBeGreaterThan(0);
  }
  expect(Object.keys(hairAssets).length).toBeGreaterThanOrEqual(24);
  expect(Object.keys(topAssets).length).toBeGreaterThanOrEqual(12);
});
it("fit rules are well-formed and fire on matching combinations", () => {
  expect(new Set(fitRules.map((r) => r.id)).size).toBe(fitRules.length);
  const c = structuredClone(defaults);
  c.accessories.style = "hat";
  c.hair.style = "ponytail";
  const ids = activeFitRules(c).map((r) => r.id);
  expect(ids).toContain("hat-compresses-hair");
  expect(ids).toContain("hat-lowers-ponytail");
  expect(ids).toContain("hands-in-pockets");
});
it("GLB preview and production solids of an imported component correspond", async () => {
  const { asset, resolver } = fixture();
  cleanup = registerComponent(asset);
  const c = structuredClone(defaults);
  c.hair.style = "bob";
  // The kit bob variant is preferred by default; pick the fixture explicitly.
  c.hair.assetId = "test-bob";
  expect(componentFor(c, "Hair")?.id).toBe("test-bob");
  const parts = decodeMeshParts(
    await assetBytes(asset.production.url, asset.production.sha256, resolver),
  );
  const matrix = assetTransform(asset, c);
  parts.forEach((p) => p.geometry.applyMatrix4(matrix));
  const production = bounds(parts),
    preview = await loadPreviewComponent(asset, c, resolver);
  const size = new T.Box3().setFromObject(preview).getSize(new T.Vector3());
  expect(size.x).toBeCloseTo(production.width, 3);
  expect(size.z).toBeCloseTo(production.height, 3);
  disposeParts(parts);
  const character = await productionCharacter(c, "preview", resolver);
  expect(character.some((p) => p.name === "Sculpted hair silhouette")).toBe(
    true,
  );
  disposeParts(character);
});
it("falls back to the conformal recipe when a fit rule must adapt imported hair", () => {
  const { asset } = fixture();
  cleanup = registerComponent(asset);
  const c = structuredClone(defaults);
  c.hair.style = "bob";
  expect(componentCompatible(asset, c)).toBe(true);
  c.accessories.style = "hat";
  expect(componentCompatible(asset, c)).toBe(false);
  c.accessories.style = "glasses";
  expect(componentCompatible(asset, c)).toBe(false);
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
it("enforces explicit component compatibility and missing IDs", () => {
  const { asset } = fixture();
  cleanup = registerComponent(asset);
  const c = structuredClone(defaults);
  c.hair.style = "bob";
  c.hair.assetId = asset.id;
  expect(assetCompatibilityErrors(c)).toEqual([]);
  c.accessories.style = "hat";
  expect(assetCompatibilityErrors(c).length).toBeGreaterThan(0);
  c.hair.assetId = "missing";
  expect(assetCompatibilityErrors(c).join(" ")).toContain("unavailable");
});
it("selects explicit imported components without selecting two cards", () => {
  const { asset } = fixture();
  cleanup = registerComponent(asset);
  const preset = {
    ...catalog.find((p) => p.group === "hair")!,
    id: "custom-bob-test",
    parameters: {
      componentIds: { Hair: "test-bob" },
      hair: { style: "bob" as const },
    },
  };
  expect(presetSelected(defaults, preset)).toBe(false);
  const c = applyPreset(defaults, preset);
  expect(componentFor(c, "Hair")?.id).toBe("test-bob");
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
const triangles = (o: T.Object3D) => {
  let n = 0;
  o.traverse((m) => {
    if (m instanceof T.Mesh)
      n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  });
  return n;
};
it("compressed preview and thumbnail LOD match the production solids", async () => {
  const { compressGLB, PREVIEW_LOD, THUMBNAIL_LOD } = await import(
    "../../scripts/glb-compress"
  );
  const base = fixture();
  const raw = await base.resolver(base.asset.preview.url);
  const glb = await compressGLB(raw, PREVIEW_LOD),
    lod = await compressGLB(raw, THUMBNAIL_LOD);
  expect(glb.byteLength).toBeLessThan(raw.byteLength / 3);
  const files: Record<string, ArrayBuffer> = {
    "/components/test-bob-c.glb": glb,
    "/components/test-bob-c-lod1.glb": lod,
  };
  const resolver: AssetResolver = async (url) =>
    files[url] ?? base.resolver(url);
  const asset: ComponentAsset = {
    ...base.asset,
    preview: {
      url: "/components/test-bob-c.glb",
      sha256: sha(glb),
      lod: { url: "/components/test-bob-c-lod1.glb", sha256: sha(lod) },
    },
  };
  const c = structuredClone(defaults);
  c.hair.style = "bob";
  const parts = decodeMeshParts(
    await assetBytes(asset.production.url, asset.production.sha256, resolver),
  );
  const matrix = assetTransform(asset, c);
  parts.forEach((p) => p.geometry.applyMatrix4(matrix));
  const production = bounds(parts);
  disposeParts(parts);
  const full = await loadPreviewComponent(asset, c, resolver),
    thumb = await loadPreviewComponent(asset, c, resolver, true);
  for (const preview of [full, thumb]) {
    const size = new T.Box3().setFromObject(preview).getSize(new T.Vector3());
    // 14-bit quantization: a few microns; the LOD may shave ~0.1 mm off tips.
    const tolerance = preview === full ? 0.01 : 0.25;
    expect(Math.abs(size.x - production.width)).toBeLessThan(tolerance);
    expect(Math.abs(size.y - production.depth)).toBeLessThan(tolerance);
    expect(Math.abs(size.z - production.height)).toBeLessThan(tolerance);
  }
  expect(triangles(thumb)).toBeLessThan(triangles(full) * 0.3);
  // Material slots survive compression, so colours still apply.
  const slots = new Set<string>();
  full.traverse((o) => {
    if (o instanceof T.Mesh) slots.add(o.userData.materialSlot);
  });
  expect([...slots]).toEqual(["hair"]);
});
it("shipped components stay within the preview weight budget", async () => {
  for (const a of componentAssets) {
    const full = await assetBytes(a.preview.url, a.preview.sha256);
    expect(full.byteLength, a.id).toBeLessThanOrEqual(1_500_000);
    expect(a.preview.lod, a.id + " thumbnail LOD").toBeDefined();
    const lod = await assetBytes(a.preview.lod!.url, a.preview.lod!.sha256);
    expect(lod.byteLength, a.id).toBeLessThanOrEqual(200_000);
  }
});
it("production container v2 round-trips closed solids within a micron", async () => {
  const { encodeMeshPartsV2 } = await import("../../scripts/mesh-v2");
  const { decodeProduction } = await import("../assets/codec");
  const g = new T.SphereGeometry(6, 40, 30).translate(3, -2, 20);
  const parts = [{ name: "Ball", category: "Hair", color: "#49342e", materialSlot: "hair", geometry: g }];
  const v1 = encodeMeshParts(parts),
    v2 = await encodeMeshPartsV2(parts);
  expect(v2.byteLength).toBeLessThan(v1.byteLength / 2.5);
  const [back] = await decodeProduction(v2);
  expect(back.materialSlot).toBe("hair");
  expect(back.geometry.index!.count).toBe(g.index!.count);
  const a = g.attributes.position,
    b = back.geometry.attributes.position;
  let worst = 0;
  for (let i = 0; i < a.count; i++)
    worst = Math.max(worst, Math.abs(a.getX(i) - b.getX(i)), Math.abs(a.getY(i) - b.getY(i)), Math.abs(a.getZ(i) - b.getZ(i)));
  expect(worst).toBeLessThan(0.001);
  const [legacy] = await decodeProduction(v1);
  expect(legacy.geometry.attributes.position.count).toBe(a.count);
  await expect(decodeProduction(v2.slice(0, v2.byteLength - 8))).rejects.toThrow();
});
