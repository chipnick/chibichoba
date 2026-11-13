import { componentAssets } from "../assets/registry";
import { CharacterConfig, defaults, parseConfig } from "../types/config";
export type Category = "Face" | "Hair" | "Outfit" | "Accessories" | "Base";
export type PresetGroup =
  | "shape"
  | "eyes"
  | "expression"
  | "hair"
  | "looks"
  | "tops"
  | "bottoms"
  | "shoes"
  | "accessories"
  | "base";
export type ConfigPatch = {
  [K in Exclude<keyof CharacterConfig, "version">]?: Partial<
    CharacterConfig[K]
  >;
};
export type CharacterPreset = {
  id: string;
  category: Category;
  group: PresetGroup;
  name: string;
  description: string;
  thumbnail: "portrait" | "outfit" | "full";
  selectedWhen?: (config: CharacterConfig) => boolean;
  parameters: ConfigPatch;
  previewAdapter?: string;
  production: { generator: "sculpt-v2"; available: boolean };
  compatibleWith?: string[];
};
export const categoryInfo: {
  id: Category;
  label: string;
  description: string;
  groups: { id: PresetGroup; name: string }[];
}[] = [
  {
    id: "Face",
    label: "A face to love",
    description: "Find their expression. You’ll know it when you see it.",
    groups: [
      { id: "shape", name: "Face shape" },
      { id: "eyes", name: "Eyes" },
      { id: "expression", name: "Expression" },
    ],
  },
  {
    id: "Hair",
    label: "Good hair, little days",
    description: "A familiar silhouette. A little personality.",
    groups: [{ id: "hair", name: "Hairstyles" }],
  },
  {
    id: "Outfit",
    label: "Dressed like you",
    description: "Everyday favorites, made miniature.",
    groups: [
      { id: "looks", name: "Full looks" },
      { id: "tops", name: "Tops" },
      { id: "bottoms", name: "Bottoms" },
      { id: "shoes", name: "Shoes" },
    ],
  },
  {
    id: "Accessories",
    label: "The little details",
    description: "Sometimes one small thing says it all.",
    groups: [{ id: "accessories", name: "Finishing touches" }],
  },
  {
    id: "Base",
    label: "A place of their own",
    description: "A small stage. A name that makes it theirs.",
    groups: [{ id: "base", name: "Display bases" }],
  },
];
const make = (
  id: string,
  category: Category,
  group: PresetGroup,
  name: string,
  description: string,
  parameters: ConfigPatch,
): CharacterPreset => ({
  id,
  category,
  group,
  name,
  description,
  parameters,
  thumbnail:
    category === "Outfit"
      ? "outfit"
      : category === "Base"
        ? "full"
        : "portrait",
  production: { generator: "sculpt-v2", available: true },
});
export const catalog: CharacterPreset[] = [
  make(
    "soft-round",
    "Face",
    "shape",
    "Soft Round",
    "Full cheeks & a gentle chin",
    {
      head: {
        width: 46,
        height: 44,
        jawWidth: 0.94,
        cheekFullness: 0.8,
        chinRoundness: 0.8,
      },
    },
  ),
  make(
    "classic-chibi",
    "Face",
    "shape",
    "Classic Chibi",
    "Our signature little face",
    { head: { ...defaults.head } },
  ),
  make(
    "heart-shaped",
    "Face",
    "shape",
    "Heart-Shaped",
    "A sweet tapered silhouette",
    {
      head: {
        width: 44,
        height: 46,
        jawWidth: 0.67,
        cheekFullness: 0.35,
        chinRoundness: 0.4,
      },
    },
  ),
  make(
    "gentle-oval",
    "Face",
    "shape",
    "Gentle Oval",
    "Soft, slightly longer lines",
    {
      head: {
        width: 39,
        height: 48,
        jawWidth: 0.9,
        cheekFullness: 0.3,
        chinRoundness: 0.7,
      },
    },
  ),
  ...(
    [
      ["classic", "Classic", "oval"],
      ["sparkling", "Sparkling", "sparkling"],
      ["sleepy", "Sleepy", "sleepy"],
      ["happy", "Happy", "happy"],
      ["anime", "Anime", "anime"],
    ] as const
  ).map(([id, name, eyeStyle]) =>
    make("eyes-" + id, "Face", "eyes", name, "A different kind of twinkle", {
      face: { eyeStyle },
    }),
  ),
  ...(
    [
      ["smile", "Smile"],
      ["wide smile", "Big Smile"],
      ["neutral", "Neutral"],
      ["surprised", "Surprised"],
      ["shy", "Shy"],
    ] as const
  ).map(([mouthStyle, name]) =>
    make(
      "expression-" + mouthStyle,
      "Face",
      "expression",
      name,
      "A mood worth keeping",
      { face: { mouthStyle } },
    ),
  ),
  ...(
    [
      ["short straight", "Short Straight", "Neat, soft-edged fringe"],
      ["short messy", "Short Messy", "A little perfectly imperfect"],
      ["short wavy", "Soft Waves", "Layered waves reaching the shoulders"],
      ["side parted", "Side Part", "A sweeping fringe and tucked sides"],
      ["curly", "Curly", "Sculpted, springy texture"],
      ["bob", "Bob Cut", "A rounded, chin-length frame"],
      ["long straight", "Long Straight", "A smooth, flowing silhouette"],
      ["ponytail", "Ponytail", "Swept back, full of character"],
      ["layered", "Layered", "Softly shaped, piece by piece"],
    ] as const
  ).map(([style, name, description]) =>
    make("hair-" + style, "Hair", "hair", name, description, {
      hair: { style },
    }),
  ),
  make(
    "look-sunday",
    "Outfit",
    "looks",
    "Sunday Club",
    "The oversized everyday favorite",
    {
      clothing: {
        style: "hoodie",
        bottom: "jeans",
        shoes: "sneakers",
        primaryColor: "#82927d",
        bottomColor: "#526479",
        shoeColor: "#f4eddc",
      },
    },
  ),
  make(
    "look-weekender",
    "Outfit",
    "looks",
    "The Weekender",
    "A carefree kind of day",
    {
      clothing: {
        style: "t-shirt",
        bottom: "shorts",
        shoes: "sneakers",
        primaryColor: "#c2856b",
        bottomColor: "#b8a18b",
        shoeColor: "#f4eddc",
      },
    },
  ),
  make(
    "look-city",
    "Outfit",
    "looks",
    "City Stroll",
    "A layered little adventure",
    {
      clothing: {
        style: "jacket",
        bottom: "pants",
        shoes: "boots",
        primaryColor: "#7e869e",
        bottomColor: "#414850",
        shoeColor: "#72584a",
      },
    },
  ),
  make(
    "look-cozy",
    "Outfit",
    "looks",
    "Cozy Company",
    "Soft knits, slow mornings",
    {
      clothing: {
        style: "sweater",
        bottom: "skirt",
        shoes: "casual",
        primaryColor: "#ba9d9d",
        bottomColor: "#7b8071",
        shoeColor: "#765c4f",
      },
    },
  ),
  make(
    "look-occasion",
    "Outfit",
    "looks",
    "Little Occasion",
    "Ready for something special",
    {
      clothing: {
        style: "shirt",
        bottom: "pants",
        shoes: "casual",
        primaryColor: "#ece2d1",
        bottomColor: "#414850",
        shoeColor: "#514740",
      },
    },
  ),
  ...(
    [
      ["hoodie", "Oversized Hoodie"],
      ["t-shirt", "Classic T-Shirt"],
      ["jacket", "Casual Jacket"],
      ["sweater", "Soft Sweater"],
      ["shirt", "Formal Shirt"],
    ] as const
  ).map(([style, name]) =>
    make(
      "top-" + style,
      "Outfit",
      "tops",
      name,
      "Sculpted fabric, thoughtful details",
      { clothing: { style } },
    ),
  ),
  ...(
    [
      ["jeans", "Jeans"],
      ["pants", "Casual Pants"],
      ["shorts", "Shorts"],
      ["skirt", "Pleated Skirt"],
    ] as const
  ).map(([bottom, name]) =>
    make(
      "bottom-" + bottom,
      "Outfit",
      "bottoms",
      name,
      "A tailored little silhouette",
      { clothing: { bottom } },
    ),
  ),
  ...(
    [
      ["sneakers", "Classic Sneakers"],
      ["boots", "Ankle Boots"],
      ["casual", "Casual Shoes"],
    ] as const
  ).map(([shoes, name]) =>
    make("shoe-" + shoes, "Outfit", "shoes", name, "A perfect finishing pair", {
      clothing: { shoes },
    }),
  ),
  ...(
    [
      ["none", "Just You"],
      ["glasses", "Classic Glasses"],
      ["round glasses", "Round Glasses"],
      ["hat", "Soft Beanie"],
      ["beard", "Short Beard"],
    ] as const
  ).map(([style, name]) =>
    make(
      "accessory-" + style,
      "Accessories",
      "accessories",
      name,
      "The details that make them them",
      { accessories: { style, glasses: false } },
    ),
  ),
  make(
    "base-round",
    "Base",
    "base",
    "Classic Round",
    "Our softly beveled original",
    { base: { style: "circular", text: "" } },
  ),
  make(
    "base-square",
    "Base",
    "base",
    "Minimal Square",
    "Clean lines, rounded corners",
    { base: { style: "rounded rectangle", text: "" } },
  ),
  {
    ...make(
      "base-name",
      "Base",
      "base",
      "Make It Personal",
      "Their own little nameplate",
      { base: { text: "CHIBI", textMode: "embossed" } },
    ),
    selectedWhen: (c: CharacterConfig) => Boolean(c.base.text.trim()),
  },
];
for (const asset of componentAssets) {
  if (asset.preset && !catalog.some((p) => p.id === asset.preset!.id)) {
    const groups: Record<
      string,
      {
        category: Category;
        group: PresetGroup;
        thumbnail: CharacterPreset["thumbnail"];
      }
    > = {
      Head: { category: "Face", group: "shape", thumbnail: "portrait" },
      Face: { category: "Face", group: "eyes", thumbnail: "portrait" },
      Hair: { category: "Hair", group: "hair", thumbnail: "portrait" },
      Clothing: { category: "Outfit", group: "tops", thumbnail: "outfit" },
      Body: { category: "Outfit", group: "looks", thumbnail: "outfit" },
      Bottoms: { category: "Outfit", group: "bottoms", thumbnail: "outfit" },
      Shoes: { category: "Outfit", group: "shoes", thumbnail: "outfit" },
      Accessories: {
        category: "Accessories",
        group: "accessories",
        thumbnail: "portrait",
      },
      Base: { category: "Base", group: "base", thumbnail: "full" },
    };
    catalog.push({
      id: asset.preset.id,
      ...groups[asset.category],
      name: asset.preset.name,
      description: asset.preset.description,
      parameters: {
        componentIds: { [asset.category]: asset.id },
        ...(asset.category === "Hair"
          ? {
              hair: {
                style: asset.compatibility
                  .selector as CharacterConfig["hair"]["style"],
              },
            }
          : asset.category === "Clothing"
            ? {
                clothing: {
                  style: asset.compatibility
                    .selector as CharacterConfig["clothing"]["style"],
                },
              }
            : {}),
      },
      production: {
        generator: "sculpt-v2",
        available: asset.production.validated,
      },
    });
  }
}
export function applyPreset(config: CharacterConfig, preset: CharacterPreset) {
  const next = structuredClone(config);
  for (const [key, value] of Object.entries(preset.parameters)) {
    const group = key as Exclude<keyof CharacterConfig, "version">;
    if (group === "componentIds") {
      next.componentIds = {
        ...next.componentIds,
        ...(value as NonNullable<CharacterConfig["componentIds"]>),
      };
      continue;
    }
    Object.assign(next[group]!, value);
    if (
      (group === "hair" || group === "clothing") &&
      "style" in value &&
      !("assetId" in value)
    )
      delete next[group].assetId;
  }
  const resetCategories: Partial<Record<PresetGroup, string[]>> = {
    hair: ["Hair"],
    tops: ["Clothing"],
    looks: ["Clothing", "Body", "Bottoms", "Shoes"],
    bottoms: ["Bottoms"],
    shoes: ["Shoes"],
    shape: ["Head"],
    eyes: ["Face"],
    expression: ["Face"],
    accessories: ["Accessories"],
    base: ["Base"],
  };
  for (const category of resetCategories[preset.group] ?? [])
    if (
      next.componentIds &&
      !(
        preset.parameters.componentIds &&
        category in preset.parameters.componentIds
      )
    )
      delete next.componentIds[category as keyof typeof next.componentIds];
  return parseConfig(next);
}
export function presetSelected(c: CharacterConfig, p: CharacterPreset) {
  const categories: Partial<
    Record<
      PresetGroup,
      (
        | "Head"
        | "Face"
        | "Hair"
        | "Clothing"
        | "Body"
        | "Bottoms"
        | "Shoes"
        | "Accessories"
        | "Base"
      )[]
    >
  > = {
    hair: ["Hair"],
    tops: ["Clothing"],
    looks: ["Clothing", "Body", "Bottoms", "Shoes"],
    bottoms: ["Bottoms"],
    shoes: ["Shoes"],
    shape: ["Head"],
    eyes: ["Face"],
    expression: ["Face"],
    accessories: ["Accessories"],
    base: ["Base"],
  };
  for (const category of categories[p.group] ?? []) {
    const current = c.componentIds?.[category];
    if (current && p.parameters.componentIds?.[category] !== current)
      return false;
  }

  if (p.selectedWhen) return p.selectedWhen(c);
  return Object.entries(p.parameters).every(([g, v]) =>
    Object.entries(v).every(
      ([k, value]) =>
        (
          (c[g as Exclude<keyof CharacterConfig, "version">] ??
            {}) as unknown as Record<string, unknown>
        )[k] === value,
    ),
  );
}
export function selectedName(c: CharacterConfig, group: PresetGroup) {
  const presets = catalog.filter((p) => p.group === group);
  return (
    presets.find((p) => presetSelected(c, p))?.name ??
    (group === "looks" ? "Your own combination" : "Personalized")
  );
}
export const palettes = {
  hair: [
    ["Espresso", "#49342e"],
    ["Ink", "#29282d"],
    ["Chestnut", "#80543b"],
    ["Honey", "#c1945f"],
    ["Silver", "#b5b4b1"],
    ["Rose", "#ad7f80"],
  ],
  eyes: [
    ["Cocoa", "#45352d"],
    ["Hazel", "#82704c"],
    ["Ocean", "#607c88"],
    ["Forest", "#687a5d"],
    ["Midnight", "#30353c"],
  ],
  skin: [
    ["Porcelain", "#f7dcc3"],
    ["Warm peach", "#f3c9a6"],
    ["Golden", "#d6a57d"],
    ["Caramel", "#ad7858"],
    ["Deep warm", "#77513f"],
  ],
  fabric: [
    ["Sage", "#82927d"],
    ["Clay", "#c2856b"],
    ["Dusk", "#7e869e"],
    ["Rosewood", "#ba9d9d"],
    ["Oat", "#ece2d1"],
    ["Charcoal", "#414850"],
  ],
  bottoms: [
    ["Denim", "#526479"],
    ["Moss", "#7b8071"],
    ["Sand", "#b8a18b"],
    ["Charcoal", "#414850"],
  ],
  shoes: [
    ["Cream", "#f4eddc"],
    ["Cocoa", "#765c4f"],
    ["Ink", "#514740"],
    ["Sage", "#82927d"],
  ],
  base: [
    ["Sandstone", "#d8cbb6"],
    ["Chalk", "#eee7d9"],
    ["Sage", "#a6af99"],
    ["Rose", "#c9aea4"],
    ["Slate", "#7e8585"],
  ],
};
export function randomCuratedConfig() {
  let c = structuredClone(defaults);
  for (const group of [
    "hair",
    "shape",
    "eyes",
    "expression",
    "looks",
    "accessories",
  ] as const) {
    const options = catalog.filter(
      (p) => p.group === group && p.production.available,
    );
    c = applyPreset(c, options[Math.floor(Math.random() * options.length)]);
  }
  const colors = palettes.hair;
  c.hair.color = colors[Math.floor(Math.random() * colors.length)][1];
  return c;
}
