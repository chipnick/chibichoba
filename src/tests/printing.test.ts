import { it, expect } from "vitest";
import { defaults, CharacterConfig, configSchema } from "../types/config";
import { preparePrint } from "../printing/boolean";
import { presets } from "../presets";
const cases: { name: string; config: CharacterConfig }[] = [
  ...presets,
  ...["short straight", "layered"].map((style) => ({
    name: style,
    config: {
      ...structuredClone(defaults),
      hair: {
        ...defaults.hair,
        style: style as CharacterConfig["hair"]["style"],
      },
    },
  })),
  ...["embossed", "engraved"].map((mode) => ({
    name: mode + " nameplate",
    config: {
      ...structuredClone(defaults),
      base: {
        ...defaults.base,
        text: "CHIBI",
        textMode: mode as "embossed" | "engraved",
        style: "rounded rectangle" as const,
      },
    },
  })),
];
for (const fixture of cases)
  it("prints " + fixture.name + " as one watertight solid", async () => {
    const r = await preparePrint(fixture.config);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  });
for (const edge of ["min", "max"] as const)
  it("prints all numeric parameters at " + edge + " bounds", async () => {
    const c = structuredClone(defaults);
    for (const [group, schema] of Object.entries(configSchema.shape)) {
      if (group === "version" || !("shape" in schema)) continue;
      for (const [key, field] of Object.entries(
        (schema as typeof configSchema.shape.head).shape,
      )) {
        const n = field as unknown as { minValue?: number; maxValue?: number };
        const value = edge === "min" ? n.minValue : n.maxValue;
        if (typeof value === "number")
          (
            c[group as keyof CharacterConfig] as unknown as Record<
              string,
              unknown
            >
          )[key] = value;
      }
    }
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
  });
for (const mouthStyle of ["neutral", "wide smile", "surprised", "sad"] as const)
  it("prints " + mouthStyle + " expression", async () => {
    const c = structuredClone(defaults);
    c.face.mouthStyle = mouthStyle;
    c.face.eyeStyle = "happy";
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
  });
// Engine 8 catalog expansion: the new eyes, mouths, brows, noses and cheeks
// print as part of one solid figure.
for (const [eyeStyle, mouthStyle, browStyle, noseStyle, cheeks, mark] of [
  ["wide", "grin", "angry", "pointed", "blush", "mole"],
  ["cat", "fang", "thin", "wide", "none", "scar"],
  ["lashes", "small", "raised", "snub", "blush", "bandage"],
  ["hearts", "wavy", "soft", "triangle", "none", "star sticker"],
  ["almond", "tongue", "thick", "tiny", "rosy freckles", "none"],
  ["dot", "cat", "worried", "rounded", "freckles", "none"],
  ["drowsy", "smirk", "straight", "sculpted", "none", "none"],
  ["wink", "pout", "arched", "button", "blush", "none"],
] as const)
  it(`prints ${eyeStyle} eyes, ${mouthStyle} mouth, ${browStyle} brows, ${noseStyle} nose, ${cheeks}`, async () => {
    const c = structuredClone(defaults);
    Object.assign(c.face, { eyeStyle, mouthStyle, browStyle, noseStyle, cheeks, mark });
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  });
it("rejects undersized name lettering before Boolean work", async () => {
  const c = structuredClone(defaults);
  c.base.diameter = 42;
  c.base.text = "WWWWWWWWWW";
  await expect(preparePrint(c)).rejects.toThrow(
    "Nameplate lettering is too small",
  );
});
it("keeps small punctuation attached to rectangular base", async () => {
  const c = structuredClone(defaults);
  c.base.style = "rounded rectangle";
  c.base.text = "I.O-A";
  const r = await preparePrint(c);
  expect(r.report.valid).toBe(true);
});
for (const [name, body] of [
  ["man", { height: 26, shoulderWidth: 27, torsoWidth: 22.5, armLength: 22.5, legLength: 35 }],
  ["toddler", { height: 16.5, shoulderWidth: 20, torsoWidth: 16.5, armLength: 16, legLength: 14 }],
  ["sturdy", { height: 22, shoulderWidth: 26, torsoWidth: 23.5, armLength: 20, legLength: 26 }],
] as const)
  it(`prints the ${name} figure type as one solid`, async () => {
    const c = structuredClone(defaults);
    Object.assign(c.body, body);
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  }, 120000);

for (const shoes of ["platform", "flats", "cowboy"] as const)
  it(`prints ${shoes} shoes as one solid`, async () => {
    const c = structuredClone(defaults);
    c.clothing.shoes = shoes;
    const r = await preparePrint(c);
    expect(r.report.valid).toBe(true);
    expect(r.report.components).toBe(1);
  }, 120000);
