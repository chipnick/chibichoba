import { CharacterConfig } from "../types/config";
import { PresetGroup } from "./catalog";
import { palettes } from "./palettes";
import { accessoryStyle } from "../assets/library";
/**
 * The guided editor: numbered steps, each a stack of numbered sections
 * ("1.1 Skin tone", "1.2 Face shape", ...). A step also says where the camera
 * looks while it is open. Option lists still come from the catalog; this file
 * only orders them.
 */
export type Focus =
  | "full"
  | "head"
  | "hair"
  | "torso"
  | "legs"
  | "upper"
  | "companion"
  | "base"
  | "keychain"
  | "box";
type ColorGroup = "face" | "hair" | "clothing" | "accessories" | "companion" | "base" | "giftBox" | "gear";
export type Section =
  | {
      kind: "presets";
      title: string;
      group: PresetGroup;
      visible?: (c: CharacterConfig) => boolean;
    }
  | {
      kind: "color";
      title: string | ((c: CharacterConfig) => string);
      palette: keyof typeof palettes;
      group: ColorGroup;
      key: string;
      /** Shown for an unset (optional) color: the part keeps its original look. */
      auto?: string;
      visible?: (c: CharacterConfig) => boolean;
    }
  | {
      kind: "custom";
      title: string;
      control:
        | "ombre"
        | "prints"
        | "companionSide"
        | "nameplate"
        | "keychain"
        | "hardware"
        | "giftBox"
        | "boxName"
        | "boxMessage"
        | "boxDesign"
        | "gear";
      optional?: boolean;
      visible?: (c: CharacterConfig) => boolean;
    };
export type Step = {
  id: string;
  /** Short label for the step rail. */
  label: string;
  title: string;
  description: string;
  focus: Focus;
  sections: Section[];
};
const hat = (c: CharacterConfig) =>
  ["hat", "cap", "bucket hat", "beret"].includes(accessoryStyle(c));
const glasses = (c: CharacterConfig) =>
  ["glasses", "round glasses", "sunglasses"].includes(accessoryStyle(c));
const hasGear = (c: CharacterConfig) =>
  Object.values([c.gear.hand, c.gear.head, c.gear.back, c.gear.neck, c.gear.face]).some((x) => x !== "none");
const pet = (c: CharacterConfig) =>
  ["cat", "puppy", "bunny", "teddy"].includes(c.companion.kind);
export const steps: Step[] = [
  {
    id: "face",
    label: "Face",
    title: "A face to love",
    description: "Skin, eyes and the little expression you know by heart.",
    focus: "head",
    sections: [
      { kind: "color", title: "Skin tone", palette: "skin", group: "face", key: "skinColor" },
      { kind: "presets", title: "Figure type", group: "figure" },
      { kind: "presets", title: "Face shape", group: "shape" },
      { kind: "presets", title: "Eyes", group: "eyes" },
      { kind: "color", title: "Eye color", palette: "eyes", group: "face", key: "eyeColor" },
      { kind: "presets", title: "Brows", group: "brows" },
      { kind: "presets", title: "Expression", group: "expression" },
      { kind: "presets", title: "Nose", group: "nose" },
      { kind: "presets", title: "Cheeks & freckles", group: "cheeks" },
      { kind: "presets", title: "Marks", group: "marks" },
    ],
  },
  {
    id: "hair",
    label: "Hair",
    title: "Good hair, little days",
    description: "Pick the color first: every style below is shown in it.",
    focus: "hair",
    sections: [
      { kind: "color", title: "Hair color", palette: "hair", group: "hair", key: "color" },
      { kind: "custom", title: "Ombre", control: "ombre" },
      {
        kind: "color",
        title: "Ombre tip color",
        palette: "hair",
        group: "hair",
        key: "tipColor",
        visible: (c) => c.hair.ombre,
      },
      { kind: "presets", title: "Hairstyle", group: "hair" },
    ],
  },
  {
    id: "top",
    label: "Top",
    title: "Dressed like you",
    description: "Start from a look or build it piece by piece.",
    focus: "torso",
    sections: [
      { kind: "presets", title: "Ready-made looks", group: "looks" },
      { kind: "color", title: "Top color", palette: "fabric", group: "clothing", key: "primaryColor" },
      {
        kind: "color",
        title: "Trim, collar & buttons",
        palette: "fabric",
        group: "clothing",
        key: "secondaryColor",
      },
      { kind: "presets", title: "Top", group: "tops" },
    ],
  },
  {
    id: "bottoms",
    label: "Legs",
    title: "From the waist down",
    description: "Trousers, skirts and the shoes they actually wear.",
    focus: "legs",
    sections: [
      { kind: "color", title: "Bottoms color", palette: "bottoms", group: "clothing", key: "bottomColor" },
      { kind: "presets", title: "Bottoms", group: "bottoms" },
      { kind: "color", title: "Shoe color", palette: "shoes", group: "clothing", key: "shoeColor" },
      { kind: "presets", title: "Shoes", group: "shoes" },
    ],
  },
  {
    id: "accessories",
    label: "Extras",
    title: "The little details",
    description: "Sometimes one small thing says it all.",
    focus: "upper",
    sections: [
      { kind: "presets", title: "Hats, glasses & beards", group: "accessories" },
      {
        kind: "color",
        title: "Hat color",
        palette: "headwear",
        group: "accessories",
        key: "headwearColor",
        auto: "Original",
        visible: hat,
      },
      {
        kind: "color",
        title: "Frame color",
        palette: "frames",
        group: "accessories",
        key: "frameColor",
        auto: "Original",
        visible: glasses,
      },
      { kind: "presets", title: "Something to carry", group: "extras" },
      {
        kind: "color",
        title: (c) => (c.accessories.extra === "scarf" ? "Scarf color" : "Bag color"),
        palette: "carry",
        group: "accessories",
        key: "carryColor",
        auto: "Matches trim",
        visible: (c) => c.accessories.extra !== "none",
      },
    ],
  },
  {
    id: "prints",
    label: "Prints",
    title: "Prints & decals",
    description: "Stripes, numbers, badges or your own artwork on the top.",
    focus: "torso",
    sections: [{ kind: "custom", title: "Print", control: "prints" }],
  },
  {
    id: "gear",
    label: "Hobby",
    title: "Hobbies & work",
    description: "What they do and love: a tool in hand, a hat, something on the back.",
    focus: "upper",
    sections: [
      { kind: "custom", title: "Gear", control: "gear" },
      {
        kind: "color",
        title: "Gear color",
        palette: "fabric",
        group: "gear",
        key: "color",
        visible: hasGear,
      },
      {
        kind: "color",
        title: "Accent color",
        palette: "fabric",
        group: "gear",
        key: "accent",
        visible: hasGear,
      },
    ],
  },
  {
    id: "companion",
    label: "Buddy",
    title: "A little companion",
    description: "Their pet, their favorite mug, the plant on their desk — right beside them.",
    focus: "companion",
    sections: [
      { kind: "presets", title: "Companion", group: "companion" },
      {
        kind: "color",
        title: (c) => (pet(c) ? "Fur color" : "Color"),
        palette: "companion",
        group: "companion",
        key: "color",
        visible: (c) => c.companion.kind !== "none",
      },
      {
        kind: "custom",
        title: "Which side",
        control: "companionSide",
        visible: (c) => c.companion.kind !== "none",
      },
    ],
  },
  {
    id: "base",
    label: "Base",
    title: "A place of their own",
    description: "A small stage, and a name that makes it theirs.",
    focus: "base",
    sections: [
      { kind: "presets", title: "Base shape", group: "base" },
      { kind: "color", title: "Base color", palette: "base", group: "base", key: "color" },
      { kind: "custom", title: "Nameplate", control: "nameplate", optional: true },
    ],
  },
  {
    id: "keychain",
    label: "Keychain",
    title: "Take them everywhere",
    description: "Turn the figure into a keychain: a loop on the crown, no base.",
    focus: "keychain",
    sections: [
      { kind: "custom", title: "Display or keychain", control: "keychain" },
      {
        kind: "custom",
        title: "Hardware",
        control: "hardware",
        visible: (c) => c.keychain.enabled,
      },
    ],
  },
  {
    id: "box",
    label: "Gift box",
    title: "Wrapped and ready",
    description: "A window box with their name on it. Made to be opened.",
    focus: "box",
    sections: [
      { kind: "custom", title: "Gift box", control: "giftBox" },
      {
        kind: "custom",
        title: "Name on the box",
        control: "boxName",
        visible: (c) => c.giftBox.enabled,
      },
      {
        kind: "custom",
        title: "A little message",
        control: "boxMessage",
        optional: true,
        visible: (c) => c.giftBox.enabled,
      },
      {
        kind: "custom",
        title: "Design",
        control: "boxDesign",
        visible: (c) => c.giftBox.enabled,
      },
      {
        kind: "color",
        title: "Box color",
        palette: "box",
        group: "giftBox",
        key: "color",
        visible: (c) => c.giftBox.enabled,
      },
    ],
  },
];
export function sectionTitle(s: Section, c: CharacterConfig) {
  return typeof s.title === "function" ? s.title(c) : s.title;
}
export function colorValue(
  c: CharacterConfig,
  s: Extract<Section, { kind: "color" }>,
): string | undefined {
  return (c[s.group] as Record<string, unknown>)[s.key] as string | undefined;
}
