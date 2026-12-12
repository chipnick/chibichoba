import * as T from "three";
import { CharacterConfig } from "../types/config";
import { generateCharacter, disposeParts } from "../geometry/assembly";
import { Quality } from "../geometry/primitives/solids";
import { assetCompatibilityErrors } from "../assets/registry";
import { catalog, presetSelected } from "../presets/catalog";
import { accessoryStyle } from "../assets/library";
import { defaults } from "../types/config";
import { levels } from "../geometry/body";
import { crownPoint, generateLoop, loopCenter } from "../geometry/keychain";
export type PreviewModel = {
  object: T.Group;
  dispose: () => void;
  updateColors?: (config: CharacterConfig) => void;
  /** Centre of the keychain loop's hole (figure coordinates), if any. */
  keychainAnchor?: T.Vector3;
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
  if (category === "Accessories" && /beard/i.test(name)) return "hair";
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
/** Original finishes of the accessory recipes and kit components. */
const BEANIE_KNIT = "#bb896f",
  BEANIE_CUFF = "#c99b80",
  FRAME_FINISHES = ["#4a403a", "#b39463", "#2f2a28"],
  BAG_LEATHER = "#7b5a43",
  BAG_FLAP = "#6a4b37";
/**
 * Accessory and bag materials get their own slots so they can take their own
 * colors (engine 9). Recipe parts and kit GLBs name their materials the same
 * way ("trim" or the original hex), so one mapping serves both.
 */
export function remapSlot(slot: string | undefined, category: string) {
  if (!slot) return slot;
  const key = slot.toLowerCase();
  if (category === "Accessories") {
    if (key === "trim") return "headwear";
    if (key === BEANIE_KNIT) return "beanie";
    if (key === BEANIE_CUFF) return "beanieCuff";
    if (FRAME_FINISHES.includes(key)) return "frames";
  }
  if (category === "Extras") {
    if (key === "trim") return "carry";
    if (key === BAG_LEATHER) return "carryLeather";
    if (key === BAG_FLAP) return "carryFlap";
  }
  return slot;
}
const mix = (a: string, b: string, t: number) =>
  "#" + new T.Color(a).lerp(new T.Color(b), t).getHexString();
function frameFinish(c: CharacterConfig) {
  const style = accessoryStyle(c);
  return style === "round glasses"
    ? FRAME_FINISHES[1]
    : style === "sunglasses"
      ? FRAME_FINISHES[2]
      : FRAME_FINISHES[0];
}
/** Hair height (mm, world) where the ombre is half way to the tip color. */
export const ombreCut = (c: CharacterConfig) => levels(c).headZ - 4;
/** Preview gradient: root color fades into tipColor below the head's mid-height. */
function ombreShader(material: T.MeshStandardMaterial, c: CharacterConfig) {
  const u = (material.userData.ombre ??= {
    uTip: { value: new T.Color() },
    uMix: { value: 0 },
    uCut: { value: 0 },
  });
  u.uTip.value.set(c.hair.tipColor);
  u.uMix.value = c.hair.ombre ? 1 : 0;
  u.uCut.value = ombreCut(c) + 4;
  if (material.userData.ombrePatched) return;
  material.userData.ombrePatched = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHairZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHairZ = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHairZ;\nuniform vec3 uTip;\nuniform float uMix;\nuniform float uCut;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTip, uMix * smoothstep(uCut + 4.0, uCut - 12.0, vHairZ));",
      );
  };
  material.needsUpdate = true;
}
export function slotColor(slot: string, c: CharacterConfig) {
  const a = c.accessories;
  const values: Record<string, string> = {
    headwear: a.headwearColor ?? c.clothing.secondaryColor,
    beanie: a.headwearColor ?? BEANIE_KNIT,
    beanieCuff: a.headwearColor ? mix(a.headwearColor, "#f6efe2", 0.22) : BEANIE_CUFF,
    frames: a.frameColor ?? frameFinish(c),
    carry: a.carryColor ?? c.clothing.secondaryColor,
    // A recolored crossbody bag is all one color; backpack straps go a shade darker.
    carryLeather: a.carryColor
      ? a.extra === "crossbody bag"
        ? a.carryColor
        : mix(a.carryColor, "#1e1a18", 0.35)
      : BAG_LEATHER,
    carryFlap: a.carryColor ? mix(a.carryColor, "#1e1a18", 0.18) : BAG_FLAP,
    companion: c.companion.color,
    gear: c.gear.color,
    gearAccent: c.gear.accent,
    companionAccent: mix(c.companion.color, "#fffaf0", 0.6),
    skin: c.face.skinColor,
    hair: c.hair.color,
    hairTip: c.hair.tipColor,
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
  delete clone.accessories.headwearColor;
  delete clone.accessories.frameColor;
  delete clone.accessories.carryColor;
  clone.companion.color = "";
  clone.prints = {};
  clone.gear.color = "";
  clone.hair.color = "";
  clone.hair.tipColor = "";
  clone.hair.ombre = false;
  clone.gear.accent = "";
  // Packaging and the metal keychain hardware are drawn by the viewport.
  clone.giftBox = structuredClone(defaults.giftBox);
  clone.keychain.hardware = defaults.keychain.hardware;
  return JSON.stringify(clone);
}
import {
  selectedAssets,
  loadPreviewComponent,
  componentLoader,
} from "../assets/runtime";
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
    const { scene } = await componentLoader().loadAsync(url);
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
    materials = new Map<string, T.MeshPhysicalMaterial>(),
    replacementModels: PreviewModel[] = [];
  const dispose = () => {
    disposeParts(parts);
    materials.forEach((m) => m.dispose());
    replacementModels.forEach((m) => m.dispose());
  };
  try {
    for (const p of parts) {
      if (
        p.operation === "subtract" ||
        (replaced.has(p.category) &&
          // The nameplate stays procedural on a kit plinth.
          !(p.category === "Base" && p.name === "Nameplate" && !overrides.some((o) => o.category === "Base")))
      )
        continue;
      const mapped = remapSlot(
          p.materialSlot ?? colorSlot(p.name, p.category, config) ?? p.color,
          p.category,
        ),
        slot = mapped && slotColor(mapped, config) ? mapped : undefined,
        key = slot ?? p.color;
      let material = materials.get(key);
      if (!material) {
        material = new T.MeshPhysicalMaterial({
          color: slot ? slotColor(slot, config) : p.color,
          roughness: p.category === "Face" ? 0.43 : 0.75,
          metalness: 0,
        });
        if (key === "hair") ombreShader(material, config);
        materials.set(key, material);
      }
      const mesh = new T.Mesh(p.geometry, material);
      mesh.name = p.name;
      mesh.userData.finish = p.category;
      mesh.castShadow = p.category !== "Face";
      mesh.receiveShadow = true;
      object.add(mesh);
    }
    for (const asset of assets) {
      // "preview" quality renders the card thumbnails (the main viewport
      // asks for "export"), so it takes the light LOD GLB.
      const imported = await loadPreviewComponent(
        asset,
        config,
        undefined,
        quality === "preview",
      );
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
              const slot = remapSlot(
                o.userData.materialSlot ?? material.name,
                asset.category,
              );
              const color = slot && slotColor(slot, next);
              if (color && material instanceof T.MeshStandardMaterial) {
                material.color.set(color);
                if (slot === "hair") ombreShader(material, next);
              }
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
    // Keychain loop on the finished crown (as in productionCharacter).
    let keychainAnchor: T.Vector3 | undefined;
    if (config.keychain.enabled) {
      object.updateMatrixWorld(true);
      const crown = crownPoint([object]);
      if (crown) {
        const hitMaterial = (crown.object as T.Mesh).material;
        const loop = generateLoop(crown.point, quality);
        for (const p of loop) {
          const mesh = new T.Mesh(
            p.geometry,
            Array.isArray(hitMaterial) ? hitMaterial[0] : hitMaterial,
          );
          mesh.name = p.name;
          mesh.castShadow = true;
          object.add(mesh);
          parts.push(p);
        }
        keychainAnchor = loopCenter(crown.point);
      }
    }
    return {
      object,
      dispose,
      keychainAnchor,
      updateColors: (next) => {
        materials.forEach((material, key) => {
          const color = slotColor(key, next);
          if (color) material.color.set(color);
          if (key === "hair") ombreShader(material, next);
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

/** Glossy (resin / lacquered) or matte (PLA) look of the preview. */
const FINISH: Record<string, { rough: number; coat: number; coatRough: number; sheen: number }> = {
  Hair: { rough: 0.38, coat: 0.5, coatRough: 0.25, sheen: 0 },
  Face: { rough: 0.32, coat: 0.3, coatRough: 0.2, sheen: 0 },
  Head: { rough: 0.45, coat: 0.15, coatRough: 0.4, sheen: 0 },
  Body: { rough: 0.45, coat: 0.15, coatRough: 0.4, sheen: 0 },
  Clothing: { rough: 0.55, coat: 0.2, coatRough: 0.5, sheen: 0.4 },
  Bottoms: { rough: 0.55, coat: 0.2, coatRough: 0.5, sheen: 0.3 },
  Shoes: { rough: 0.3, coat: 0.8, coatRough: 0.2, sheen: 0 },
  Accessories: { rough: 0.3, coat: 0.8, coatRough: 0.2, sheen: 0 },
  Extras: { rough: 0.35, coat: 0.7, coatRough: 0.25, sheen: 0 },
  Base: { rough: 0.25, coat: 1, coatRough: 0.1, sheen: 0 },
  Gear: { rough: 0.32, coat: 0.7, coatRough: 0.2, sheen: 0 },
};
const GENERIC_FINISH = { rough: 0.45, coat: 0.3, coatRough: 0.3, sheen: 0 };
export function applyFinish(root: T.Object3D, glossy: boolean) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const category = (o.userData.finish as string | undefined) ?? "";
    const f = FINISH[category] ?? GENERIC_FINISH;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof T.MeshStandardMaterial)) continue;
      m.roughness = glossy ? f.rough : category === "Face" ? 0.43 : 0.75;
      m.envMapIntensity = glossy ? 1 : 0.5;
      if (m instanceof T.MeshPhysicalMaterial) {
        m.clearcoat = glossy ? f.coat : 0;
        m.clearcoatRoughness = f.coatRough;
        m.sheen = glossy ? f.sheen : 0;
        m.sheenRoughness = 0.6;
        m.sheenColor.set("#ffffff");
      }
      m.needsUpdate = true;
    }
  });
}
