import { it, expect } from "vitest";
import { defaults } from "../types/config";
import { productionCharacter } from "../assets/runtime";
import { splitByColor, preparePartsExport, build3MF, buildStlZip } from "../printing/exporters/parts";
import { crc32 } from "../printing/exporters/zip";

it("crc32 matches the reference value", () => {
  expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
});

it("splits the default figurine into closed single-color bodies", async () => {
  const r = await preparePartsExport(structuredClone(defaults));
  expect(r.parts.length).toBeGreaterThanOrEqual(4);
  expect(r.colors).toBeGreaterThanOrEqual(4);
  for (const p of r.parts) {
    expect(p.volume).toBeGreaterThan(0);
    expect(p.stl.byteLength).toBe(84 + 50 * p.triangles);
  }
  // Colors stay unique per (role, color), and volumes are sane against a ~92 mm figure.
  expect(new Set(r.parts.map((p) => p.id)).size).toBe(r.parts.length);
  expect(r.totalVolume).toBeGreaterThan(5000);
  const objects = (build3MF(r.parts), new TextDecoder().decode(build3MF(r.parts)));
  expect((objects.match(/<object /g) ?? []).length).toBe(r.parts.length);
  const zipBytes = buildStlZip(r.parts);
  const text = new TextDecoder().decode(zipBytes);
  expect(text).toContain("manifest.json");
  for (const p of r.parts) expect(text).toContain(p.id + ".stl");
}, 170000);

it("part volumes add up to the fused figurine (within 3 %)", async () => {
  const { preparePrint } = await import("../printing/boolean");
  const c = structuredClone(defaults);
  const [split, whole] = await Promise.all([
    preparePartsExport(c),
    preparePrint(c),
  ]);
  console.table(
    split.parts.map((p) => ({
      part: p.name,
      color: p.color,
      cm3: +(p.volume / 1000).toFixed(2),
      pieces: p.pieces,
      warn: p.warnings.length,
    })),
  );
  console.log("sum", split.totalVolume, "fused", whole.report.volume);
  expect(Math.abs(split.totalVolume / whole.report.volume - 1)).toBeLessThan(0.03);
}, 170000);

it("leaves a 0.15 mm gap between colors when asked", async () => {
  const c = structuredClone(defaults);
  const raw = await productionCharacter(c, "export");
  const t0 = Date.now();
  const a = await splitByColor(c, raw);
  const t1 = Date.now();
  const b = await splitByColor(c, raw, undefined, () => {}, 0.15);
  console.log("split ms", t1 - t0, "gap split ms", Date.now() - t1);
  expect(b.parts.length).toBe(a.parts.length);
  expect(b.totalVolume).toBeLessThan(a.totalVolume);
}, 170000);

it("splits ombre hair into root and tip bodies", async () => {
  const c = structuredClone(defaults);
  c.hair.ombre = true;
  c.hair.tipColor = "#e58fb4";
  const raw = await productionCharacter(c, "export");
  const r = await splitByColor(c, raw);
  const tip = r.parts.find((p) => p.role === "hairTip");
  const root = r.parts.find((p) => p.role === "hair");
  expect(tip && root).toBeTruthy();
  expect(tip!.volume).toBeGreaterThan(5);
}, 120000);
