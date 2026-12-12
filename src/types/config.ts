import { z } from "zod";
const n = (min: number, max: number) => z.number().finite().min(min).max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const configSchema = z.object({
  version: z.literal(1),
  componentIds: z
    .partialRecord(
      z.enum([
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
      ]),
      z.string().regex(/^[a-z0-9-]+$/),
    )
    .optional(),
  head: z.object({
    width: n(34, 48),
    height: n(36, 48),
    depth: n(30, 42),
    roundness: n(0, 1),
    cheekFullness: n(0, 1),
    jawWidth: n(0.65, 1),
    chinRoundness: n(0, 1),
    foreheadSize: n(0, 1),
  }),
  face: z.object({
    eyeStyle: z.enum([
      "round",
      "oval",
      "happy",
      "sparkling",
      "sleepy",
      "anime",
      // Engine 8 (catalog expansion).
      "wink",
      "almond",
      "dot",
      "drowsy",
      // Engine 9.
      "wide",
      "cat",
      "lashes",
      "hearts",
    ]),
    eyeSize: n(3, 5.5),
    eyeSpacing: n(10, 18),
    eyeHeight: n(-2, 4),
    eyeRotation: n(-15, 15),
    pupilSize: n(0.35, 0.8),
    eyeColor: color,
    noseStyle: z.enum(["rounded", "button", "sculpted", "tiny", "pointed", "wide", "snub", "triangle"]),
    mouthStyle: z.enum([
      "neutral",
      "smile",
      "wide smile",
      "surprised",
      "sad",
      "shy",
      "tongue",
      "cat",
      "smirk",
      "pout",
      "grin",
      "fang",
      "small",
      "wavy",
    ]),
    // Engine 8 (catalog expansion): brows and cheeks as their own choices.
    browStyle: z.enum(["soft", "straight", "arched", "thick", "worried", "angry", "thin", "raised"]).default("soft"),
    cheeks: z.enum(["blush", "none", "freckles", "rosy freckles"]).default("blush"),
    mark: z.enum(["none", "mole", "scar", "bandage", "star sticker", "beauty mark"]).default("none"),
    skinColor: color,
  }),
  hair: z.object({
    assetId: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(64)
      .optional(),
    style: z.enum([
      "short straight",
      "short wavy",
      "layered",
      "long straight",
      "curly",
      "short messy",
      "bob",
      "ponytail",
      "side parted",
      "buzz cut",
      "undercut",
      "afro",
      "top bun",
      "space buns",
      "twin tails",
      "two braids",
      "wolf cut",
      "long wavy",
      // Engine 8 (catalog expansion).
      "pixie",
      "high ponytail",
      "shoulder curls",
      "locs",
      "slicked back",
      "half up",
    ]),
    length: n(4, 18),
    volume: n(1, 4),
    thickness: n(2, 4),
    hairline: n(0, 5),
    parting: n(-1, 1),
    strandCount: z.number().int().min(7).max(16),
    curlIntensity: n(0, 1),
    waveIntensity: n(0, 1),
    color: color,
    /** Ombre: the lower hair fades to tipColor. */
    ombre: z.boolean().default(false),
    tipColor: color.default("#e58fb4"),
  }),
  prints: z
    .partialRecord(
      z.enum(["torso-front", "torso-back", "chest-badge", "lower-back"]),
      z.object({
        assetId: z.string().max(60),
        scale: n(0.3, 2),
        rotation: n(-180, 180),
        offsetX: n(-1, 1),
        offsetY: n(-1, 1),
        tint: color.default("#ffffff"),
        accent: color.default("#1f2a44"),
        mirror: z.boolean().default(false),
      }),
    )
    .default({}),
  body: z.object({
    // Lower bounds stay where engine 4 had them so older saved designs still load.
    height: n(16, 29),
    shoulderWidth: n(20, 28),
    torsoWidth: n(16, 24),
    armLength: n(16, 23),
    legLength: n(13, 38),
  }),
  clothing: z.object({
    assetId: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(64)
      .optional(),
    style: z.enum([
      "hoodie",
      "t-shirt",
      "jacket",
      "sweater",
      "shirt",
      "long-sleeve tee",
      "polo",
      "tank top",
      "cardigan",
      "bomber",
      "denim jacket",
      "vest",
      // Engine 8 catalog expansion.
      "turtleneck",
      "zip hoodie",
      "peacoat",
      "puff blouse",
    ]),
    primaryColor: color,
    secondaryColor: color,
    bottom: z
      .enum([
        "jeans",
        "pants",
        "shorts",
        "skirt",
        "cargo",
        "wide-leg",
        "joggers",
        "leggings",
        "denim shorts",
        // Engine 8 catalog expansion.
        "mini skirt",
        "palazzo",
        "bermuda",
      ])
      .default("jeans"),
    shoes: z
      .enum(["sneakers", "boots", "casual", "high-tops", "slip-ons", "rain boots", "platform", "flats", "cowboy"])
      .default("sneakers"),
    bottomColor: color.default("#526479"),
    shoeColor: color.default("#f4eddc"),
  }),
  accessories: z.object({
    glasses: z.boolean(),
    style: z
      .enum(["none", "glasses", "round glasses", "hat", "beard", "cap", "sunglasses", "bucket hat", "beret"])
      .default("none"),
    /** Something to carry or wear on the body; combines with headwear/glasses. */
    extra: z
      .enum(["none", "scarf", "backpack", "crossbody bag"])
      .default("none"),
    /**
     * Own colors for worn accessories. Unset keeps the original look: hats
     * follow the outfit trim (the beanie its knit), frames their curated
     * finish, bags and scarves the outfit trim.
     */
    headwearColor: color.optional(),
    frameColor: color.optional(),
    carryColor: color.optional(),
  }),
  /** A little companion standing on the plinth beside the figure. */
  companion: z
    .object({
      kind: z
        .enum([
          "none",
          "cat",
          "puppy",
          "bunny",
          "teddy",
          "plant",
          "books",
          "mug",
          "ball",
        ])
        .default("none"),
      color: color.default("#e3a466"),
      side: z.enum(["left", "right"]).default("right"),
    })
    .default({ kind: "none", color: "#e3a466", side: "right" }),
  /**
   * Keychain version: no plinth, a printed loop on the crown and metal
   * hardware (the hardware is bought, not printed).
   */
  keychain: z
    .object({
      enabled: z.boolean().default(false),
      hardware: z
        .enum(["split ring", "lobster clasp", "carabiner"])
        .default("split ring"),
    })
    .default({ enabled: false, hardware: "split ring" }),
  /** Gift packaging: a window box printed with a name and a message. */
  giftBox: z
    .object({
      enabled: z.boolean().default(false),
      design: z
        .enum(["classic", "confetti", "stars", "hearts", "stripes"])
        .default("confetti"),
      color: color.default("#e7b7b0"),
      name: z.string().max(18).default(""),
      message: z.string().max(40).default(""),
    })
    .default({
      enabled: false,
      design: "confetti",
      color: "#e7b7b0",
      name: "",
      message: "",
    }),
  /** Hobby and work gear: one item per slot (see src/geometry/gear). */
  gear: z
    .object({
      hand: z.string().regex(/^[a-z0-9-]+$|^none$/).default("none"),
      head: z.string().regex(/^[a-z0-9-]+$|^none$/).default("none"),
      back: z.string().regex(/^[a-z0-9-]+$|^none$/).default("none"),
      neck: z.string().regex(/^[a-z0-9-]+$|^none$/).default("none"),
      face: z.string().regex(/^[a-z0-9-]+$|^none$/).default("none"),
      color: color.default("#e8242b"),
      accent: color.default("#ffd21f"),
    })
    .default({ hand: "none", head: "none", back: "none", neck: "none", face: "none", color: "#e8242b", accent: "#ffd21f" }),
  base: z.object({
    style: z.enum(["circular", "rounded rectangle"]),
    diameter: n(42, 64),
    height: n(3, 7),
    bevel: n(0.4, 1.4),
    text: z
      .string()
      .max(10)
      .regex(/^[A-Za-z0-9 .-]*$/),
    color: color.default("#d8cbb6"),
    textMode: z.enum(["embossed", "engraved"]),
  }),
});
export type CharacterConfig = z.infer<typeof configSchema>;
export const defaults: CharacterConfig = {
  version: 1,
  head: {
    width: 40,
    height: 42,
    depth: 34,
    roundness: 0.65,
    cheekFullness: 0.4,
    jawWidth: 0.8,
    chinRoundness: 0.6,
    foreheadSize: 0.5,
  },
  face: {
    eyeStyle: "oval",
    eyeSize: 4.2,
    eyeSpacing: 16,
    eyeHeight: 0,
    eyeRotation: 0,
    pupilSize: 0.65,
    eyeColor: "#45352d",
    noseStyle: "button",
    mouthStyle: "smile",
    browStyle: "soft",
    cheeks: "blush",
    mark: "none",
    skinColor: "#f3c9a6",
  },
  hair: {
    style: "short wavy",
    length: 9,
    volume: 2,
    thickness: 2.8,
    hairline: 2,
    parting: 0.3,
    strandCount: 10,
    curlIntensity: 0.6,
    waveIntensity: 0.6,
    color: "#49342e",
    ombre: false,
    tipColor: "#e58fb4",
  },
  prints: {},
  body: {
    height: 22.5,
    shoulderWidth: 23.5,
    torsoWidth: 20,
    armLength: 21.5,
    legLength: 30,
  },
  clothing: {
    style: "jacket",
    primaryColor: "#82927d",
    secondaryColor: "#eee6d5",
    bottom: "jeans",
    shoes: "sneakers",
    bottomColor: "#526479",
    shoeColor: "#f4eddc",
  },
  accessories: { glasses: false, style: "none", extra: "none" },
  companion: { kind: "none", color: "#e3a466", side: "right" },
  keychain: { enabled: false, hardware: "split ring" },
  giftBox: {
    enabled: false,
    design: "confetti",
    color: "#e7b7b0",
    name: "",
    message: "",
  },
  gear: { hand: "none", head: "none", back: "none", neck: "none", face: "none", color: "#e8242b", accent: "#ffd21f" },
  base: {
    style: "circular",
    diameter: 46,
    height: 4.5,
    bevel: 1,
    text: "",
    textMode: "embossed",
    color: "#d8cbb6",
  },
};
export function parseConfig(value: unknown) {
  return configSchema.parse(value);
}
export function serializeConfig(c: CharacterConfig) {
  return JSON.stringify(parseConfig(c), null, 2);
}
