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
