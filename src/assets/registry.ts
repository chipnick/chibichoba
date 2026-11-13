import manifest from "./manifest.json";
import { componentSchema, ComponentAsset, ComponentCategory } from "./schema";
import { CharacterConfig, defaults } from "../types/config";
export const componentAssets: ComponentAsset[] = manifest.components.map((c) =>
  componentSchema.parse(c),
);
export const componentCategories: ComponentCategory[] = [
  "Head",
  "Face",
  "Hair",
  "Clothing",
  "Body",
  "Bottoms",
  "Shoes",
  "Accessories",
  "Base",
];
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
  const style =
    category === "Hair"
      ? c.hair.style
      : category === "Clothing"
        ? c.clothing.style
        : undefined;
  return style
    ? componentAssets.find(
        (a) => a.category === category && a.compatibility.selector === style,
      )
    : undefined;
}
export function componentCompatible(asset: ComponentAsset, c: CharacterConfig) {
  if (!asset.production.validated) return false;
  if (asset.category === "Base" && c.base.text.trim()) return false;
  const body = asset.compatibility.referenceBody;
  if (
    !["Head", "Hair", "Face", "Base"].includes(asset.category) &&
    Object.entries(body).some(([k, v]) => c.body[k as keyof typeof body] !== v)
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
        errors.push(`${asset.name} is incompatible with these proportions.`);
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
