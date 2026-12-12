import { componentAssets } from "../assets/registry";
import {
  AssetMeta,
  hairAssets,
  topAssets,
  bottomAssets,
  shoeAssets,
  accessoryAssets,
  extraAssets,
  companionAssets,
  faceAsset,
  baseAsset,
} from "../assets/library";
import { CharacterConfig, defaults, parseConfig } from "../types/config";
import { faceShapes } from "./faceShapes";
import { COMPANION_MIN_DIAMETER } from "../geometry/companion";
import { palettes } from "./palettes";
export type Category =
  | "Face"
  | "Hair"
  | "Outfit"
  | "Accessories"
  | "Companion"
  | "Base";
export type PresetGroup =
  | "shape"
  | "eyes"
  | "expression"
  | "brows"
  | "nose"
  | "cheeks"
  | "marks"
  | "figure"
  | "hair"
  | "looks"
  | "tops"
  | "bottoms"
  | "shoes"
  | "accessories"
  | "extras"
  | "companion"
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
  /** Asset metadata: recipe, version, socket, attachment points, fit tags, colour slots. */
  asset?: AssetMeta;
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
      { id: "brows", name: "Brows" },
      { id: "nose", name: "Nose" },
      { id: "cheeks", name: "Cheeks" },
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
    groups: [
      { id: "accessories", name: "Finishing touches" },
      { id: "extras", name: "Something to carry" },
    ],
  },
  {
    id: "Companion",
    label: "A little companion",
    description: "Their pet, their favorite mug, the plant on their desk.",
    groups: [{ id: "companion", name: "Companions" }],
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
  ...faceShapes.map((s) =>
    make(s.id, "Face", "shape", s.name, s.description, { head: { ...s.head } }),
  ),
  ...(
    [
      ["classic", "Classic", "oval"],
      ["sparkling", "Sparkling", "sparkling"],
      ["sleepy", "Sleepy", "sleepy"],
      ["happy", "Happy", "happy"],
      ["anime", "Anime", "anime"],
      ["wink", "Wink", "wink"],
      ["almond", "Almond", "almond"],
      ["dot", "Bright Dots", "dot"],
      ["drowsy", "Drowsy", "drowsy"],
      ["wide", "Wide-Eyed", "wide"],
      ["cat", "Cat Eyes", "cat"],
      ["lashes", "Lashes", "lashes"],
      ["hearts", "Heart Eyes", "hearts"],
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
      ["tongue", "Cheeky"],
      ["cat", "Kitty"],
      ["smirk", "Smirk"],
      ["pout", "Pout"],
      ["grin", "Grin"],
      ["fang", "Fang"],
      ["small", "Tiny Mouth"],
      ["wavy", "Wobbly"],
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
      ["soft", "Soft Brows"],
      ["straight", "Straight Brows"],
      ["arched", "Arched Brows"],
      ["thick", "Bold Brows"],
      ["worried", "Worried Brows"],
      ["angry", "Fierce Brows"],
      ["thin", "Thin Brows"],
      ["raised", "Raised Brows"],
    ] as const
  ).map(([browStyle, name]) =>
    make("brows-" + browStyle, "Face", "brows", name, "Every look starts here", {
      face: { browStyle },
    }),
  ),
  ...(
    [
      ["button", "Button Nose"],
      ["rounded", "Round Nose"],
      ["sculpted", "Sculpted Nose"],
      ["tiny", "Tiny Nose"],
      ["pointed", "Pointed Nose"],
      ["wide", "Wide Nose"],
      ["snub", "Snub Nose"],
      ["triangle", "Triangle Nose"],
    ] as const
  ).map(([noseStyle, name]) =>
    make("nose-" + noseStyle, "Face", "nose", name, "A little detail that matters", {
      face: { noseStyle },
    }),
  ),
  ...(
    [
      ["blush", "Soft Blush"],
      ["none", "Clear Cheeks"],
      ["freckles", "Freckles"],
      ["rosy freckles", "Rosy Freckles"],
    ] as const
  ).map(([cheeks, name]) =>
    make("cheeks-" + cheeks.replace(" ", "-"), "Face", "cheeks", name, "A touch of warmth", {
      face: { cheeks },
    }),
  ),
  ...(
    [
      ["classic", "Classic", "Our signature proportions", { height: 22.5, shoulderWidth: 23.5, torsoWidth: 20, armLength: 21.5, legLength: 30 }],
      ["man", "Grown-up Man", "Broad shoulders, longer legs", { height: 26, shoulderWidth: 27, torsoWidth: 22.5, armLength: 22.5, legLength: 35 }],
      ["woman", "Grown-up Woman", "Slim shoulders, a long stride", { height: 23.5, shoulderWidth: 21, torsoWidth: 17.5, armLength: 20.5, legLength: 33 }],
      ["sturdy", "Sturdy", "Solid and cuddly", { height: 22, shoulderWidth: 26, torsoWidth: 23.5, armLength: 20, legLength: 26 }],
      ["kid", "Kid", "A little shorter, a lot more energy", { height: 18.5, shoulderWidth: 21, torsoWidth: 17.5, armLength: 17.5, legLength: 20 }],
      ["toddler", "Toddler", "Tiny and round", { height: 16.5, shoulderWidth: 20, torsoWidth: 16.5, armLength: 16, legLength: 14 }],
    ] as const
  ).map(([id, name, description, body]) => ({
    ...make("figure-" + id, "Face", "figure", name, description, { body: { ...body } }),
    thumbnail: "full" as const,
  })),
  ...(
    [
      ["none", "No Mark"],
      ["mole", "Mole"],
      ["beauty mark", "Beauty Mark"],
      ["scar", "Scar"],
      ["bandage", "Bandage"],
      ["star sticker", "Star Sticker"],
    ] as const
  ).map(([mark, name]) =>
    make("mark-" + mark.replace(" ", "-"), "Face", "marks", name, "A little detail with a story", {
      face: { mark },
    }),
  ),
  ...(
    [
      ["short straight", "Short Straight", "A neat, straight-cut fringe"],
      ["short messy", "Short Messy", "Tousled tufts, perfectly imperfect"],
      ["short wavy", "Soft Waves", "Shoulder-length waves, side-swept"],
      ["side parted", "Side Part", "A deep part and a sweeping fringe"],
      ["curly", "Curly", "A rounded cloud of springy curls"],
      ["bob", "Bob Cut", "Blunt bangs, ends turned under"],
      ["long straight", "Long Straight", "Curtain bangs, long sleek lengths"],
      ["ponytail", "Ponytail", "Pulled back and tied, with soft bangs"],
      ["layered", "Layered Medium", "Choppy tiers that frame the face"],
      ["buzz cut", "Buzz Cut", "Close-cropped, clean and easy"],
      ["undercut", "Undercut", "Short sides, a lifted swept-back top"],
      ["afro", "Afro", "A big, round cloud of coils"],
      ["top bun", "Top Bun", "Gathered up into one happy bun"],
      ["space buns", "Space Buns", "Two playful buns and soft bangs"],
      ["twin tails", "Twin Tails", "High pigtails that swing and bounce"],
      ["two braids", "Two Braids", "Center part and two long plaits"],
      ["wolf cut", "Wolf Cut", "Shaggy crown, longer at the nape"],
      ["long wavy", "Long Waves", "Long, loose waves with a center part"],
      ["pixie", "Pixie Cut", "Short and light, a long swept fringe"],
      ["high ponytail", "High Ponytail", "Pulled up high and swinging"],
      ["shoulder curls", "Shoulder Curls", "Springy curls down to the shoulders"],
      ["locs", "Locs", "Rope locs, swept back from the face"],
      ["slicked back", "Slicked Back", "Combed back with a soft lift"],
      ["half up", "Half-Up Bun", "Long and loose, the top tied in a little bun"],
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
      ["long-sleeve tee", "Long-Sleeve Tee"],
      ["polo", "Polo Shirt"],
      ["tank top", "Tank Top"],
      ["cardigan", "Cosy Cardigan"],
      ["bomber", "Bomber Jacket"],
      ["denim jacket", "Denim Jacket"],
      ["vest", "Puffer Vest"],
      ["turtleneck", "Turtleneck"],
      ["zip hoodie", "Zip Hoodie"],
      ["peacoat", "Peacoat"],
      ["puff blouse", "Puff Blouse"],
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
      ["cargo", "Cargo Pants"],
      ["wide-leg", "Wide-Leg Trousers"],
      ["joggers", "Comfy Joggers"],
      ["leggings", "Soft Leggings"],
      ["denim shorts", "Denim Shorts"],
      ["mini skirt", "Mini Skirt"],
      ["palazzo", "Palazzo Pants"],
      ["bermuda", "Bermuda Shorts"],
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
      ["high-tops", "High-Top Sneakers"],
      ["slip-ons", "Easy Slip-Ons"],
      ["rain boots", "Rain Boots"],
      ["platform", "Platform Sneakers"],
      ["flats", "Ballet Flats"],
      ["cowboy", "Cowboy Boots"],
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
      ["cap", "Baseball Cap"],
      ["sunglasses", "Sunglasses"],
      ["bucket hat", "Bucket Hat"],
      ["beret", "Beret"],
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
  ...(
    [
      ["none", "Hands Free", "Nothing to carry today"],
      ["scarf", "Cosy Scarf", "Wrapped twice, tails tucked in front"],
      ["backpack", "Little Backpack", "Ready for an adventure"],
      ["crossbody bag", "Crossbody Bag", "A small bag on a long strap"],
    ] as const
  ).map(([extra, name, description]) => ({
    ...make("extra-" + extra, "Accessories", "extras", name, description, {
      accessories: { extra },
    }),
    // Body accessories need the whole outfit in the thumbnail.
    thumbnail: "outfit" as const,
  })),
  ...(
    [
      ["none", "Just Them", "No companion on the base"],
      ["cat", "Kitty", "A curled-tail cat, sitting pretty"],
      ["puppy", "Puppy", "Floppy ears, waggy tail"],
      ["bunny", "Bunny", "Long ears and a cotton tail"],
      ["teddy", "Teddy Bear", "A well-loved bear"],
      ["plant", "Potted Plant", "A plump little succulent"],
      ["books", "Book Stack", "Three favorite reads"],
      ["mug", "Coffee Mug", "A big mug, a little heart"],
      ["ball", "Football", "For the one who never misses a match"],
    ] as const
  ).map(([kind, name, description]) => ({
    ...make(
      "companion-" + kind,
      "Companion",
      "companion",
      name,
      description,
      kind === "none"
        ? { companion: { kind } }
        : // A companion needs room beside the shoes: the base widens.
          {
            companion: { kind },
            base: { diameter: COMPANION_MIN_DIAMETER },
          },
    ),
    thumbnail: "full" as const,
    selectedWhen: (c: CharacterConfig) => c.companion.kind === kind,
  })),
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
// Attach asset metadata from the library to every built-in preset.
for (const p of catalog) {
  const v = p.parameters;
  p.asset =
    p.group === "hair" && v.hair?.style
      ? hairAssets[v.hair.style]
      : p.group === "tops" && v.clothing?.style
        ? topAssets[v.clothing.style]
        : p.group === "bottoms" && v.clothing?.bottom
          ? bottomAssets[v.clothing.bottom]
          : p.group === "shoes" && v.clothing?.shoes
            ? shoeAssets[v.clothing.shoes]
            : p.group === "accessories" && v.accessories?.style
              ? accessoryAssets[v.accessories.style]
              : p.group === "extras" && v.accessories?.extra
                ? extraAssets[v.accessories.extra]
              : p.group === "companion" && v.companion?.kind
                ? companionAssets[v.companion.kind]
              : p.group === "base"
                ? baseAsset
                : p.category === "Face"
                  ? faceAsset
                  : undefined;
}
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
    brows: ["Face"],
    nose: ["Face"],
    cheeks: ["Face"],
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
    brows: ["Face"],
    nose: ["Face"],
    cheeks: ["Face"],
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
export { palettes };
export function randomCuratedConfig() {
  let c = structuredClone(defaults);
  for (const group of [
    "hair",
    "shape",
    "eyes",
    "expression",
    "brows",
    "cheeks",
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
