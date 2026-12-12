import { CharacterConfig } from "../types/config";
/**
 * Built-in asset library (engine 4).
 *
 * Every customer-facing option is an asset with metadata: a stable id, a
 * recipe version, the socket/surface it attaches to, the named attachment
 * points it uses, fit tags, recolourable material slots and its colour
 * variants. Geometry comes from the recipe named here; previews, thumbnails
 * and print geometry are all produced live from that same recipe, so they
 * can never drift apart. Artist-made GLB replacements register through
 * `src/assets/registry.ts` against the same ids.
 *
 * Fit rules (bottom of this file) are declarative: each one names the tags
 * that trigger it, what it changes, and a customer-friendly note.
 */
export type Socket =
  | "HEAD_SURFACE"
  | "FACE_SURFACE"
  | "HAIR_SOCKET"
  | "NECK_SOCKET"
  | "WAIST_SOCKET"
  | "FEET"
  | "BASE_SOCKET";
export type AssetMeta = {
  recipe: string;
  version: string;
  socket: Socket;
  attachmentPoints: string[];
  tags: string[];
  colorSlots: string[];
};
type HairStyle = CharacterConfig["hair"]["style"];
type TopStyle = CharacterConfig["clothing"]["style"];
type BottomStyle = CharacterConfig["clothing"]["bottom"];
type ShoeStyle = CharacterConfig["clothing"]["shoes"];
type AccessoryStyle = CharacterConfig["accessories"]["style"];
type ExtraStyle = CharacterConfig["accessories"]["extra"];
const hair = (tags: string[], version = "4.0.0"): AssetMeta => ({
  recipe: "hair/layered-shell",
  version,
  socket: "HAIR_SOCKET",
  attachmentPoints: ["crown", "hairline", "departure"],
  tags,
  colorSlots: ["hair"],
});
/**
 * The "ears" tag (engine 8) marks hairstyles that leave the ears uncovered,
 * so the head is built with ears (`scripts/qa/ear-coverage.ts` measures how
 * much of each ear every style covers on every face shape).
 */
export const hairAssets: Record<HairStyle, AssetMeta> = {
  "short straight": hair(["short", "fringe", "ears"]),
  "short messy": hair(["short", "fringe", "crown-volume", "ears"]),
  "short wavy": hair(["medium", "fringe", "frames-face"]),
  "side parted": hair(["short", "fringe", "ears"]),
  curly: hair(["medium", "fringe", "crown-volume", "ears"]),
  bob: hair(["medium", "fringe", "frames-face"]),
  "long straight": hair(["long", "fringe", "frames-face"]),
  ponytail: hair(["tied", "fringe", "back-volume", "ears"]),
  layered: hair(["medium", "fringe", "crown-volume", "frames-face"]),
  "buzz cut": hair(["short", "cropped", "ears"], "6.0.0"),
  undercut: hair(["short", "crown-volume", "ears"], "6.0.0"),
  afro: hair(["medium", "crown-volume", "cloud", "ears"], "6.0.0"),
  "top bun": hair(["tied", "tied-high", "crown-volume", "ears"], "6.0.0"),
  "space buns": hair(["tied", "tied-high", "fringe", "ears"], "6.0.0"),
  "twin tails": hair(["tied", "tied-high", "fringe"], "6.0.0"),
  // "drapes": the braids rest on the top, so the kit bakes one per drape group.
  "two braids": hair(["tied", "long", "fringe", "frames-face", "ears", "drapes"], "6.0.0"),
  "wolf cut": hair(
    ["medium", "fringe", "crown-volume", "frames-face", "ears"],
    "6.0.0",
  ),
  "long wavy": hair(["long", "fringe", "frames-face"], "6.0.0"),
  // Engine 8 catalog expansion.
  pixie: hair(["short", "fringe", "ears"], "8.0.0"),
  "high ponytail": hair(["tied", "tied-high", "back-volume", "ears"], "8.0.0"),
  "shoulder curls": hair(["medium", "fringe", "crown-volume", "frames-face"], "8.0.0"),
  locs: hair(["medium", "crown-volume", "frames-face"], "8.0.0"),
  "slicked back": hair(["short", "ears"], "8.0.0"),
  "half up": hair(["long", "tied", "tied-high", "frames-face"], "8.0.0"),
};
const top = (tags: string[], points: string[]): AssetMeta => ({
  recipe: "clothing/top",
  version: "4.0.0",
  socket: "WAIST_SOCKET",
  attachmentPoints: ["neckline", "shoulders", "hem", ...points],
  tags,
  colorSlots: ["fabric", "trim"],
});
/**
 * Tops a draped hairstyle (tag "drapes") rests on the same way (engine 8,
 * measured with scripts/qa/hair-drape-spread.ts: 0 mm within a group, up to
 * 2.9 mm across groups). The kit bakes one hair variant per group.
 */
export const topDrapeGroup: Record<TopStyle, string> = {
  hoodie: "hoodie",
  "t-shirt": "tee",
  "long-sleeve tee": "tee",
  polo: "tee",
  "tank top": "tee",
  jacket: "jacket",
  bomber: "jacket",
  "denim jacket": "denim",
  vest: "vest",
  turtleneck: "sweater",
  "zip hoodie": "hoodie",
  peacoat: "jacket",
  "puff blouse": "tee",
  sweater: "sweater",
  cardigan: "sweater",
  shirt: "shirt",
};
/**
 * Selector of the Blender-built hair for a configuration (engine 8):
 * "<style>|<face shape>|<plain|hat|glasses>", plus "|top:<drape group>" for
 * styles that rest on the top. `faceShape` is the catalog face shape (the
 * registry resolves it); undefined means the head is not a catalog shape.
 */
export function hairVariantKey(c: CharacterConfig, faceShape: string | undefined) {
  if (!faceShape) return undefined;
  const rules = activeFitRules(c).map((r) => r.id);
  const fit = rules.includes("hat-compresses-hair")
    ? "hat"
    : rules.includes("glasses-trim-fringe")
      ? "glasses"
      : "plain";
  const key = `${c.hair.style}|${faceShape}|${fit}`;
  return hairAssets[c.hair.style].tags.includes("drapes")
    ? `${key}|top:${topDrapeGroup[c.clothing.style]}`
    : key;
}
export const topAssets: Record<TopStyle, AssetMeta> = {
  hoodie: top(["pocket-pose", "hood", "untucked"], ["kangaroo-pocket", "hood"]),
  "t-shirt": top(["short-sleeve", "untucked"], ["crew-neck"]),
  jacket: top(
    ["pocket-pose", "collar", "untucked"],
    ["zipper", "slash-pockets", "stand-collar"],
  ),
  sweater: top(["untucked"], ["crew-neck", "cables"]),
  shirt: top(["tucked", "collar"], ["placket", "breast-pocket", "collar"]),
  "long-sleeve tee": top(["untucked"], ["crew-neck", "chest-pocket"]),
  polo: top(["short-sleeve", "untucked", "collar"], ["polo-collar", "placket"]),
  "tank top": top(["sleeveless", "untucked"], ["scoop-neck", "armholes"]),
  cardigan: top(["untucked", "open-front"], ["v-neck", "button-band"]),
  bomber: top(
    ["pocket-pose", "collar", "untucked"],
    ["zipper", "rib-collar", "sleeve-pocket"],
  ),
  "denim jacket": top(
    ["collar", "untucked"],
    ["shirt-collar", "button-front", "flap-pockets"],
  ),
  vest: top(
    ["sleeveless", "layered", "collar", "untucked"],
    ["zipper", "stand-collar", "quilting", "inner-sleeves"],
  ),
  // Engine 8 catalog expansion.
  turtleneck: top(["untucked", "collar"], ["roll-neck", "cables"]),
  "zip hoodie": top(["pocket-pose", "hood", "untucked"], ["zipper", "hood", "slash-pockets"]),
  peacoat: top(["pocket-pose", "collar", "untucked"], ["lapels", "double-breasted"]),
  "puff blouse": top(["short-sleeve", "untucked", "collar"], ["puff-sleeves", "peter-pan-collar"]),
};
const bottom = (tags: string[]): AssetMeta => ({
  recipe: "clothing/bottoms",
  version: "4.0.0",
  socket: "WAIST_SOCKET",
  attachmentPoints: ["waistband", "hips", "knees", "ankles"],
  tags,
  colorSlots: ["bottom", "bottomHem"],
});
export const bottomAssets: Record<BottomStyle, AssetMeta> = {
  jeans: bottom(["covers-ankle", "cuffed"]),
  pants: bottom(["covers-ankle", "belted"]),
  shorts: bottom(["bare-legs"]),
  skirt: bottom(["bare-legs"]),
  cargo: bottom(["covers-ankle", "cargo-pockets"]),
  "wide-leg": bottom(["covers-ankle", "wide"]),
  joggers: bottom(["ankle-cuff", "drawstring"]),
  leggings: bottom(["close-fit"]),
  "denim shorts": bottom(["bare-legs", "raw-hem"]),
  // Engine 8 catalog expansion.
  "mini skirt": bottom(["bare-legs"]),
  palazzo: bottom(["covers-ankle", "wide"]),
  bermuda: bottom(["bare-legs"]),
};
const shoe = (tags: string[]): AssetMeta => ({
  recipe: "clothing/footwear",
  version: "4.0.0",
  socket: "FEET",
  attachmentPoints: ["ankle", "sole"],
  tags,
  colorSlots: ["shoes", "trim"],
});
export const shoeAssets: Record<ShoeStyle, AssetMeta> = {
  sneakers: shoe(["laced"]),
  boots: shoe(["laced", "shaft"]),
  casual: shoe(["low"]),
  "high-tops": shoe(["laced", "shaft"]),
  "slip-ons": shoe(["low", "elastic-gores"]),
  "rain boots": shoe(["shaft", "pull-loops"]),
  platform: shoe(["low"]),
  flats: shoe(["low"]),
  cowboy: shoe(["shaft"]),
};
const accessory = (
  socket: Socket,
  tags: string[],
  slots: string[] = [],
): AssetMeta => ({
  recipe: "accessories",
  version: "4.0.0",
  socket,
  attachmentPoints:
    socket === "FACE_SURFACE" ? ["eyes", "temples"] : ["crown", "brim"],
  tags,
  colorSlots: slots,
});
export const accessoryAssets: Record<AccessoryStyle, AssetMeta> = {
  none: accessory("HEAD_SURFACE", []),
  glasses: accessory("FACE_SURFACE", ["glasses"]),
  "round glasses": accessory("FACE_SURFACE", ["glasses"]),
  hat: accessory("HEAD_SURFACE", ["hat"]),
  beard: accessory("FACE_SURFACE", ["beard", "jaw"], ["hair"]),
  // A cap compresses the hair exactly like the beanie (it carries the hat tag).
  cap: accessory("HEAD_SURFACE", ["hat", "cap", "brim"]),
  // Engine 8 catalog expansion: the glasses and headwear fit rules apply.
  sunglasses: accessory("FACE_SURFACE", ["glasses", "sunglasses"]),
  "bucket hat": accessory("HEAD_SURFACE", ["hat", "brim"]),
  beret: accessory("HEAD_SURFACE", ["hat"]),
};
const extra = (tags: string[], points: string[]): AssetMeta => ({
  recipe: "accessories/carry",
  version: "6.0.0",
  socket: "NECK_SOCKET",
  attachmentPoints: points,
  tags,
  colorSlots: ["trim"],
});
/** Body accessories: a second slot that combines with headwear and glasses. */
export const extraAssets: Record<ExtraStyle, AssetMeta> = {
  none: extra([], ["neckline"]),
  scarf: extra(["neck", "wrap"], ["neckline", "chest"]),
  backpack: extra(["back", "straps"], ["shoulders", "back"]),
  "crossbody bag": extra(["strap", "hip"], ["shoulders", "hip"]),
};
type CompanionKind = CharacterConfig["companion"]["kind"];
const companion = (tags: string[]): AssetMeta => ({
  recipe: "companion/plinth-side",
  version: "9.0.0",
  socket: "BASE_SOCKET",
  attachmentPoints: ["plinth-side"],
  tags,
  colorSlots: ["companion", "companionAccent"],
});
/** Companions stand on the plinth beside the shoes (engine 9). */
export const companionAssets: Record<CompanionKind, AssetMeta> = {
  none: companion([]),
  cat: companion(["pet"]),
  puppy: companion(["pet"]),
  bunny: companion(["pet"]),
  teddy: companion(["toy"]),
  plant: companion(["keepsake"]),
  books: companion(["keepsake"]),
  mug: companion(["keepsake"]),
  ball: companion(["keepsake"]),
};
export const faceAsset: AssetMeta = {
  recipe: "head/face",
  version: "4.0.0",
  socket: "HEAD_SURFACE",
  attachmentPoints: ["eyes", "brows", "nose", "mouth", "cheeks"],
  tags: [],
  colorSlots: ["skin", "eyes"],
};
export const baseAsset: AssetMeta = {
  recipe: "base/plinth",
  version: "4.0.0",
  socket: "BASE_SOCKET",
  attachmentPoints: ["nameplate"],
  tags: [],
  colorSlots: ["base"],
};
export function accessoryStyle(c: CharacterConfig): AccessoryStyle {
  return c.accessories.style === "none" && c.accessories.glasses
    ? "round glasses"
    : c.accessories.style;
}
/** Tags of everything currently worn, prefixed by part: "hair:long", "top:hood", ... */
export function selectedTags(c: CharacterConfig) {
  const tags = new Set<string>([
    "hair=" + c.hair.style,
    "top=" + c.clothing.style,
    "bottom=" + c.clothing.bottom,
    "shoes=" + c.clothing.shoes,
    "accessory=" + accessoryStyle(c),
    "extra=" + c.accessories.extra,
    "mouth=" + c.face.mouthStyle,
  ]);
  const add = (prefix: string, meta: AssetMeta) =>
    meta.tags.forEach((t) => tags.add(prefix + ":" + t));
  add("hair", hairAssets[c.hair.style]);
  add("top", topAssets[c.clothing.style]);
  add("bottom", bottomAssets[c.clothing.bottom]);
  add("shoes", shoeAssets[c.clothing.shoes]);
  add("accessory", accessoryAssets[accessoryStyle(c)]);
  add("extra", extraAssets[c.accessories.extra]);
  return tags;
}
export type FitRule = {
  id: string;
  /** All of these tags must be present. */
  when: string[];
  /** And none of these. */
  unless?: string[];
  /** adapt = an automatic variant is used; prevent = the combination is refused. */
  effect: "adapt" | "prevent";
  /** Which part changes. */
  target: "hair" | "accessory" | "arms" | "top" | "bottoms" | "shoes";
  note: string;
};
export const fitRules: FitRule[] = [
  {
    id: "hat-compresses-hair",
    when: ["accessory:hat"],
    effect: "adapt",
    target: "hair",
    note: "Hair tucked under the beanie.",
  },
  {
    id: "scarf-covers-hood",
    when: ["extra:wrap", "top:hood"],
    effect: "adapt",
    target: "top",
    note: "Hood folded away under the scarf.",
  },
  {
    id: "hat-lowers-ponytail",
    when: ["accessory:hat", "hair=ponytail"],
    effect: "adapt",
    target: "hair",
    note: "Ponytail tied low, below the beanie cuff.",
  },
  {
    id: "hat-lowers-high-ties",
    when: ["accessory:hat", "hair:tied-high"],
    effect: "adapt",
    target: "hair",
    note: "Buns and tails tied low, below the beanie cuff.",
  },
  {
    id: "glasses-trim-fringe",
    when: ["accessory:glasses", "hair:fringe"],
    effect: "adapt",
    target: "hair",
    note: "Fringe trimmed to sit just above the glasses.",
  },
  {
    id: "beard-clears-open-mouth",
    when: ["accessory:beard"],
    unless: [
      "mouth=smile",
      "mouth=neutral",
      "mouth=sad",
      "mouth=shy",
      "mouth=cat",
      "mouth=smirk",
      "mouth=pout",
    ],
    effect: "adapt",
    target: "accessory",
    note: "Moustache left off so the open smile shows.",
  },
  {
    id: "hands-in-pockets",
    when: ["top:pocket-pose"],
    effect: "adapt",
    target: "arms",
    note: "Hands tucked into the pockets.",
  },
  {
    id: "shirt-tucked-and-belted",
    when: ["top:tucked"],
    unless: ["bottom=skirt", "bottom=mini skirt"],
    effect: "adapt",
    target: "bottoms",
    note: "Shirt tucked in with a belt.",
  },
  {
    id: "boot-shaft-under-trousers",
    when: ["shoes:shaft", "bottom:covers-ankle"],
    effect: "adapt",
    target: "shoes",
    note: "Boots worn under the trouser legs.",
  },
];
export function activeFitRules(c: CharacterConfig) {
  const tags = selectedTags(c);
  return fitRules.filter(
    (r) =>
      r.when.every((t) => tags.has(t)) &&
      !(r.unless ?? []).some((t) => tags.has(t)),
  );
}
export function fitNotes(c: CharacterConfig) {
  return activeFitRules(c)
    .filter((r) => r.target !== "arms" && r.target !== "bottoms")
    .map((r) => r.note);
}
/**
 * Selector of the Blender-built bottoms (engine 8, kit phase 6): the style and
 * whether a tucked top shows the waist (belt, buckle, drawstrings), e.g.
 * "jeans|loose". Nothing else about the top changes the bottoms.
 */
export function bottomVariantKey(c: CharacterConfig) {
  const tucked = topAssets[c.clothing.style].tags.includes("tucked");
  return `${c.clothing.bottom}|${tucked ? "tucked" : "loose"}`;
}
/**
 * Selector of the Blender-built footwear: the style, whether the bottoms leave
 * the ankle on show (collar, tongue, pull tab and full shafts) or hide it
 * (short shafts under the trouser leg), and for shafted styles whether
 * joggers are tucked in (a wider shaft), e.g. "boots|shown|tuck".
 */
export function shoeVariantKey(c: CharacterConfig) {
  const shown = !bottomAssets[c.clothing.bottom].tags.includes("covers-ankle");
  const tuck =
    c.clothing.bottom === "joggers" && shoeAssets[c.clothing.shoes].tags.includes("shaft");
  return `${c.clothing.shoes}|${shown ? "shown" : "hidden"}${tuck ? "|tuck" : ""}`;
}
/**
 * Selector of a Blender-built head accessory (engine 8, kit phase 7): the
 * style per catalog face shape, and for the beard whether the moustache is
 * left off for an open smile, e.g. "round glasses|heart-shaped" or
 * "beard|soft-round|clean". Undefined without a catalog face shape.
 */
export function accessoryVariantKey(c: CharacterConfig, faceShape: string | undefined) {
  const style = accessoryStyle(c);
  if (style === "none" || !faceShape) return undefined;
  if (style === "beard") {
    const clean = activeFitRules(c).some((r) => r.id === "beard-clears-open-mouth");
    return `beard|${faceShape}|${clean ? "clean" : "moustache"}`;
  }
  return `${style}|${faceShape}`;
}
/**
 * Selector of a Blender-built carried extra: per top, because straps, bags
 * and scarf tails lie on that top's shipped surface; the scarf also clears
 * the chin of each face shape, e.g. "backpack|top:hoodie" or
 * "scarf|top:jacket|gentle-oval".
 */
export function extraVariantKey(c: CharacterConfig, faceShape: string | undefined) {
  const extra = c.accessories.extra;
  if (extra === "none") return undefined;
  const key = `${extra}|top:${c.clothing.style}`;
  if (extra !== "scarf") return key;
  return faceShape ? `${key}|${faceShape}` : undefined;
}
/** Selector of a Blender-built top: the style, and "|nohood" when a scarf folds a hood away. */
export function topVariantKey(c: CharacterConfig) {
  return activeFitRules(c).some((r) => r.id === "scarf-covers-hood")
    ? `${c.clothing.style}|nohood`
    : c.clothing.style;
}
