import { it, expect } from "vitest";
import { defaults, parseConfig } from "../types/config";
import { printLibrary, printSvg, textId } from "../prints/library";
import { printZones, zoneSize } from "../prints/zones";
import { buildDecalFiles, decalEntries, decalSheetSvg } from "../prints/export";
import { geometrySignature } from "../preview/model";
import { crc32 } from "../printing/exporters/zip";
import { readFileSync } from "node:fs";

const withPrint = (zone: "torso-front" | "chest-badge", assetId: string) => {
  const c = structuredClone(defaults);
  c.prints[zone] = { assetId, scale: 1, rotation: 0, offsetX: 0, offsetY: 0, tint: "#e8242b", accent: "#1f2a44", mirror: false };
  return c;
};
it("ships at least 40 unique prints, each a valid SVG that fits a zone", () => {
  expect(printLibrary.length).toBeGreaterThanOrEqual(40);
  expect(new Set(printLibrary.map((p) => p.id)).size).toBe(printLibrary.length);
  const zones = new Set(printZones.map((z) => z.id));
  for (const p of printLibrary) {
    expect(p.zones.length).toBeGreaterThan(0);
    for (const z of p.zones) expect(zones.has(z)).toBe(true);
    const svg = printSvg(p.id, { tint: "#112233", accent: "#445566" })!;
    expect(svg).toMatch(/^<svg[^>]*viewBox="0 0 100 100"/);
    expect(svg).not.toMatch(/\{[ca]\}/);
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  }
});
it("round-trips prints through the config and ignores them in the geometry signature", () => {
  const c = withPrint("torso-front", "stars");
  const back = parseConfig(JSON.parse(JSON.stringify(c)));
  expect(back.prints["torso-front"]?.assetId).toBe("stars");
  expect(parseConfig(JSON.parse(JSON.stringify(defaults))).prints).toEqual({});
  expect(geometrySignature(c)).toBe(geometrySignature(defaults));
});
it("sizes decals in millimetres that match the zone (±0.05)", () => {
  for (const z of printZones) {
    const c = structuredClone(defaults);
    c.prints[z.id] = { assetId: "stars", scale: 1, rotation: 0, offsetX: 0, offsetY: 0, tint: "#fff", accent: "#000", mirror: false } as never;
    const [w, h] = zoneSize(z, c);
    const [e] = decalEntries(c);
    expect(Math.abs(e.sizeMm - Math.min(w, h))).toBeLessThanOrEqual(0.05);
  }
});
it("builds a decal ZIP payload with sheet, templates and manifest", async () => {
  const c = withPrint("torso-front", "stars");
  c.prints["chest-badge"] = { ...c.prints["torso-front"]!, assetId: textId(0, "Anna") };
  const files = await buildDecalFiles(c, { mirror: true, rasterize: async () => new Uint8Array([137, 80, 78, 71]) });
  const names = files.map((f) => f.name).sort();
  expect(names).toEqual(["chest-badge-600dpi.png", "decal-sheet.svg", "manifest.json", "template-chest-badge.svg", "template-torso-front.svg", "torso-front-600dpi.png"]);
  const manifest = JSON.parse(new TextDecoder().decode(files.find((f) => f.name === "manifest.json")!.data));
  expect(manifest.mirrorForWaterSlide).toBe(true);
  expect(manifest.decals).toHaveLength(2);
  expect(decalSheetSvg(decalEntries(c))).toContain('width="210mm"');
  expect(crc32(new Uint8Array([1]))).toBeTypeOf("number");
});
it("never fetches anything and has no upload path", () => {
  for (const f of ["library", "source", "export", "decal", "PrintLayer", "../components/editor/PrintsPicker"]) {
    const path = f === "PrintLayer" ? "src/prints/PrintLayer.tsx" : f.startsWith("..") ? "src/components/editor/PrintsPicker.tsx" : `src/prints/${f}.ts`;
    const src = readFileSync(path, "utf8");
    expect(src).not.toMatch(/XMLHttpRequest|WebSocket|type="file"|[^a-zA-Z]fetch[(]/);
  }
});
