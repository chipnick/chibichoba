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
    ]),
    eyeSize: n(3, 5.5),
    eyeSpacing: n(10, 18),
    eyeHeight: n(-2, 4),
    eyeRotation: n(-15, 15),
    pupilSize: n(0.35, 0.8),
    eyeColor: color,
    noseStyle: z.enum(["rounded", "button", "sculpted"]),
    mouthStyle: z.enum([
      "neutral",
      "smile",
      "wide smile",
      "surprised",
      "sad",
      "shy",
    ]),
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
  }),
  body: z.object({
    height: n(20, 29),
    shoulderWidth: n(20, 28),
    torsoWidth: n(16, 24),
    armLength: n(16, 23),
    legLength: n(13, 21),
  }),
  clothing: z.object({
    assetId: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(64)
      .optional(),
    style: z.enum(["hoodie", "t-shirt", "jacket", "sweater", "shirt"]),
    primaryColor: color,
    secondaryColor: color,
    bottom: z.enum(["jeans", "pants", "shorts", "skirt"]).default("jeans"),
    shoes: z.enum(["sneakers", "boots", "casual"]).default("sneakers"),
    bottomColor: color.default("#526479"),
    shoeColor: color.default("#f4eddc"),
  }),
  accessories: z.object({
    glasses: z.boolean(),
    style: z
      .enum(["none", "glasses", "round glasses", "hat", "beard"])
      .default("none"),
  }),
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
    cheekFullness: 0.6,
    jawWidth: 0.94,
    chinRoundness: 0.6,
    foreheadSize: 0.5,
  },
  face: {
    eyeStyle: "oval",
    eyeSize: 4.0,
    eyeSpacing: 16,
    eyeHeight: 0,
    eyeRotation: 0,
    pupilSize: 0.65,
    eyeColor: "#45352d",
    noseStyle: "button",
    mouthStyle: "smile",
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
  },
  body: {
    height: 26,
    shoulderWidth: 22,
    torsoWidth: 20,
    armLength: 19,
    legLength: 19,
  },
  clothing: {
    style: "hoodie",
    primaryColor: "#82927d",
    secondaryColor: "#eee6d5",
    bottom: "jeans",
    shoes: "sneakers",
    bottomColor: "#526479",
    shoeColor: "#f4eddc",
  },
  accessories: { glasses: false, style: "none" },
  base: {
    style: "circular",
    diameter: 52,
    height: 4,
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
