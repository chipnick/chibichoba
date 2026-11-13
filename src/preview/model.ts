import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CharacterConfig } from "../types/config";
import { generateCharacter, disposeParts } from "../geometry/assembly";
import { Quality } from "../geometry/primitives/solids";
import { assetCompatibilityErrors } from "../assets/registry";
import { catalog, presetSelected } from "../presets/catalog";
export type PreviewModel = {
  object: T.Group;
  dispose: () => void;
  updateColors?: (config: CharacterConfig) => void;
};
export type PreviewAdapter = (
  config: CharacterConfig,
  quality: Quality,
) => Promise<PreviewModel>;
export function colorSlot(
  name: string,
  category: string,
  c: CharacterConfig,
): string | undefined {
  if (category === "Head") return "skin";
  if (category === "Hair") return "hair";
  if (category === "Face") {
    if (name.startsWith("Soft eyebrow")) return "hair";
    if (name.startsWith("Deep iris")) return "eyes";
    if (name.includes("nose")) return "skin";
  }
  if (["Body", "Bottoms", "Shoes"].includes(category)) {
    if (/Leg foundation|Arm |palm|Thumb|Neck|Sewn body/.test(name))
      return "skin";
    if (name.startsWith("Tailored")) return "bottom";
    if (name.startsWith("Hem turn"))
      return c.clothing.bottom === "jeans" ? "bottomHem" : "bottom";
    if (name.startsWith("Shoe last")) return "shoes";
    if (/Molded sole|Lace relief|Loafer strap/.test(name)) return "trim";
  }
  if (category === "Base" && name === "Display plinth") return "base";
  if (category === "Accessories" && name.includes("beard")) return "hair";
  if (category === "Clothing") {
    if (name.startsWith("Button")) return "trim";
    if (name === "Ribbed hem")
      return c.clothing.style === "sweater" ? "trim" : "fabric";
    if (name.startsWith("Sleeve cuff"))
      return c.clothing.style === "t-shirt" ? "fabric" : "trim";
    return /opening rim|drawstring|Folded collar|placket|Soft collar|Knit cable/.test(
      name,
    )
      ? "trim"
      : "fabric";
  }
  return undefined;
}
export function slotColor(slot: string, c: CharacterConfig) {
  const values: Record<string, string> = {
    skin: c.face.skinColor,
    hair: c.hair.color,
    eyes: c.face.eyeColor,
    bottom: c.clothing.bottomColor,
    bottomHem:
      "#" +
      new T.Color(c.clothing.bottomColor)
        .lerp(new T.Color("#f0eadc"), 0.22)
        .getHexString(),
    shoes: c.clothing.shoeColor,
    trim: c.clothing.secondaryColor,
    base: c.base.color,
    fabric: c.clothing.primaryColor,
  };
  return values[slot];
}
export function geometrySignature(c: CharacterConfig) {
  const clone = structuredClone(c);
  clone.face.skinColor = "";
  clone.face.eyeColor = "";
  clone.hair.color = "";
  clone.clothing.primaryColor = "";
  clone.clothing.secondaryColor = "";
  clone.clothing.bottomColor = "";
  clone.clothing.shoeColor = "";
  clone.base.color = "";
  return JSON.stringify(clone);
}
import { selectedAssets, loadPreviewComponent } from "../assets/runtime";
const adapters = new Map<string, PreviewAdapter>();
const partAdapters = new Map<
  string,
  {
    category: string;
    matches: (config: CharacterConfig) => boolean;
    build: PreviewAdapter;
  }
>();
export function registerPreviewAdapter(id: string, adapter: PreviewAdapter) {
  adapters.set(id, adapter);
  return () => adapters.delete(id);
}
export function registerPartPreview(
  id: string,
  category: string,
  matches: (config: CharacterConfig) => boolean,
  build: PreviewAdapter,
) {
  partAdapters.set(id, { category, matches, build });
  return () => partAdapters.delete(id);
}
// Replacement assets use millimeters, Z-up, front -Y and the existing attachment system.
// They are never used as production solids unless a separate verified production mapping exists.
export function glbPreviewAdapter(url: string): PreviewAdapter {
  return async () => {
    const { scene } = await new GLTFLoader().loadAsync(url);
    const object = new T.Group();
    object.add(scene);
    return {
      object,
      dispose: () =>
        scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material])
              m.dispose();
          }
        }),
    };
  };
}
registerPreviewAdapter("sculpt-v2", async (config, quality) => {
  const overrides = [...partAdapters.values()].filter((a) => a.matches(config));
  const assets = selectedAssets(config).filter(
    (a) => !overrides.some((o) => o.category === a.category),
  );
  const replaced = new Set([
    ...overrides.map((a) => a.category),
    ...assets.map((a) => a.category),
  ]);
  const parts = generateCharacter(config, quality);
  const object = new T.Group(),
    materials = new Map<string, T.MeshStandardMaterial>(),
    replacementModels: PreviewModel[] = [];
  const dispose = () => {
    disposeParts(parts);
    materials.forEach((m) => m.dispose());
    replacementModels.forEach((m) => m.dispose());
  };
  try {
    for (const p of parts) {
      if (p.operation === "subtract" || replaced.has(p.category)) continue;
      const slot = p.materialSlot ?? colorSlot(p.name, p.category, config),
        key = slot ?? p.color;
      let material = materials.get(key);
      if (!material) {
        material = new T.MeshStandardMaterial({
          color: slot ? slotColor(slot, config) : p.color,
          roughness: p.category === "Face" ? 0.43 : 0.75,
          metalness: 0,
        });
        materials.set(key, material);
      }
      const mesh = new T.Mesh(p.geometry, material);
      mesh.name = p.name;
      mesh.castShadow = p.category !== "Face";
      mesh.receiveShadow = true;
      object.add(mesh);
    }
    for (const asset of assets) {
      const imported = await loadPreviewComponent(asset, config);
      object.add(imported);
      const updateColors = (next: CharacterConfig) =>
        imported.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.name = o.userData.partName ?? o.name;
            o.castShadow = true;
            o.receiveShadow = true;
            for (const material of Array.isArray(o.material)
              ? o.material
              : [o.material]) {
              const slot = o.userData.materialSlot ?? material.name;
              const color = slotColor(slot, next);
              if (color && material instanceof T.MeshStandardMaterial)
                material.color.set(color);
            }
          }
        });
      updateColors(config);
      replacementModels.push({
        object: imported,
        updateColors,
        dispose: () =>
          imported.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              for (const m of Array.isArray(o.material)
                ? o.material
                : [o.material])
                m.dispose();
            }
          }),
      });
    }
    for (const adapter of overrides) {
      const model = await adapter.build(config, quality);
      replacementModels.push(model);
      object.add(model.object);
    }
    return {
      object,
      dispose,
      updateColors: (next) => {
        materials.forEach((material, key) => {
          const color = slotColor(key, next);
          if (color) material.color.set(color);
        });
        replacementModels.forEach((m) => m.updateColors?.(next));
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
});
export function createPreviewModel(
  config: CharacterConfig,
  quality: Quality = "preview",
  adapter?: string,
) {
  const errors = assetCompatibilityErrors(config);
  if (errors.length) return Promise.reject(new Error(errors.join(" ")));
  const id =
    adapter ??
    catalog.find((p) => p.previewAdapter && presetSelected(config, p))
      ?.previewAdapter ??
    "sculpt-v2";
  const factory = adapters.get(id);
  if (!factory) throw Error(`Preview adapter ${id} is not registered`);
  return factory(config, quality);
}
