import manifest from "./manifest.json";
import { componentSchema, ComponentAsset, ComponentCategory } from "./schema";
import { CharacterConfig, defaults } from "../types/config";
import {
  activeFitRules,
  hairAssets,
  hairVariantKey,
  bottomVariantKey,
  shoeVariantKey,
  accessoryVariantKey,
  extraVariantKey,
  topVariantKey,
} from "./library";
import { faceShapeOf } from "../presets/faceShapes";
/**
 * Registered GLB/production component pairs. Built-in assets are live
 * procedural recipes (see library.ts); this registry holds artist-made
 * replacements imported with `npm run assets:import` (or registered at
 * runtime), which override a recipe for the matching style.
 */
export const componentAssets: ComponentAsset[] = (
  manifest.components as unknown[]
).map((c) => componentSchema.parse(c));
export function registerComponent(asset: ComponentAsset) {
  const parsed = componentSchema.parse(asset);
  if (componentAssets.some((a) => a.id === parsed.id))
    throw Error(`Component ${parsed.id} is already registered`);
  componentAssets.push(parsed);
  return () => {
    const i = componentAssets.findIndex((a) => a.id === parsed.id);
    if (i >= 0) componentAssets.splice(i, 1);
  };
}
export const componentCategories: ComponentCategory[] = [
  "Head",
  "Face",
  "Hair",
  "Clothing",
  "Body",
  "Bottoms",
  "Shoes",
  "Accessories",
  "Extras",
  "Base",
];
/**
 * Selector of the Blender-built head for a configuration (engine 8): the
 * catalog face shape plus whether the hairstyle shows the ears, e.g.
 * "classic-chibi|ears". Non-catalog heads have no key and keep the recipe.
 */
export function headVariantKey(c: CharacterConfig) {
  const shape = faceShapeOf(c.head);
  if (!shape) return undefined;
  return shape + (hairAssets[c.hair.style].tags.includes("ears") ? "|ears" : "|plain");
}
export function componentFor(c: CharacterConfig, category: ComponentCategory) {
  const explicit =
    c.componentIds?.[category] ??
    (category === "Hair"
      ? c.hair.assetId
      : category === "Clothing"
        ? c.clothing.assetId
        : undefined);
  if (explicit)
    return componentAssets.find(
      (a) => a.id === explicit && a.category === category,
    );
  const find = (selector: string | undefined) =>
    selector
      ? componentAssets.find(
          (a) =>
            a.category === category &&
            a.source.kind === "imported" &&
            a.compatibility.selector === selector,
        )
      : undefined;
  if (category === "Hair")
    // Kit hair (engine 8) first, then a plain per-style component.
    return find(hairVariantKey(c, faceShapeOf(c.head))) ?? find(c.hair.style);
  return find(variantKey(c, category));
}
/** The kit selector a configuration needs in a category (engine 8). */
export function variantKey(c: CharacterConfig, category: ComponentCategory) {
  const face = faceShapeOf(c.head);
  switch (category) {
    case "Hair":
      return hairVariantKey(c, face);
    case "Clothing":
      return topVariantKey(c);
    case "Head":
      return headVariantKey(c);
    case "Bottoms":
      return bottomVariantKey(c);
    case "Shoes":
      return shoeVariantKey(c);
    case "Accessories":
      return accessoryVariantKey(c, face);
    case "Extras":
      return extraVariantKey(c, face);
    case "Base":
      return c.base.style;
    default:
      return undefined;
  }
}
export function componentCompatible(asset: ComponentAsset, c: CharacterConfig) {
  if (!asset.production.validated) return false;
  // A kit plinth keeps the procedural nameplate (any text); it is built at
  // the default plinth size only.
  if (
    asset.category === "Base" &&
    (["diameter", "height", "bevel"] as const).some((k) => c.base[k] !== defaults.base[k])
  )
    return false;
  const body = asset.compatibility.referenceBody;
  if (
    !["Head", "Hair", "Face", "Base"].includes(asset.category) &&
    Object.entries(body).some(([k, v]) => c.body[k as keyof typeof body] !== v)
  )
    return false;
  if (asset.category === "Hair") {
    if (asset.compatibility.selector.includes("|")) {
      // Kit hair is baked per face shape and fit (and drape group): it only
      // fits the exact variant it was built for.
      if (asset.compatibility.selector !== hairVariantKey(c, faceShapeOf(c.head)))
        return false;
    } else if (activeFitRules(c).some((r) => r.target === "hair"))
      // A plain fixed mesh cannot be compressed under a hat or trimmed above
      // glasses: those adaptations fall back to the conformal recipe.
      return false;
  }
  // Kit tops, bottoms, footwear, accessories, extras and plinths (engine 8)
  // are baked per variant key: a component fits only its own variant (a
  // hooded hoodie never stands in for the hoodless one under a scarf).
  if (
    ["Clothing", "Bottoms", "Shoes", "Accessories", "Extras", "Base"].includes(asset.category) &&
    asset.compatibility.selector !== variantKey(c, asset.category)
  )
    return false;
  if (["Head", "Hair", "Face"].includes(asset.category)) {
    if (
      !asset.compatibility.headScalable &&
      Object.entries(asset.compatibility.referenceHead).some(
        ([k, v]) => c.head[k as "width" | "height" | "depth"] !== v,
      )
    )
      return false;
    if (asset.category === "Hair")
      for (const key of [
        "length",
        "volume",
        "thickness",
        "hairline",
        "parting",
        "strandCount",
        "curlIntensity",
        "waveIntensity",
      ] as const)
        if (c.hair[key] !== defaults.hair[key] && !c.hair.assetId) return false;
  }
  return true;
}
export function assetCompatibilityErrors(c: CharacterConfig) {
  const errors: string[] = [];
  for (const category of componentCategories) {
    const id =
      c.componentIds?.[category] ??
      (category === "Hair"
        ? c.hair.assetId
        : category === "Clothing"
          ? c.clothing.assetId
          : undefined);
    if (id) {
      const asset = componentFor(c, category);
      if (!asset) errors.push(`Component ${id} is unavailable.`);
      else if (!componentCompatible(asset, c))
        errors.push(`${asset.name} cannot be fitted to this combination.`);
    }
  }
  const chosen = componentCategories
    .map((category) => componentFor(c, category))
    .filter(Boolean) as ComponentAsset[];
  for (const a of chosen)
    for (const b of chosen)
      if (a.compatibility.conflicts.includes(b.id))
        errors.push(`${a.name} cannot be combined with ${b.name}.`);
  return errors;
}
