/**
 * Re-encode production containers still in chibi-mesh-v1 to chibi-mesh-v2
 * (engine 8, kit phase 8).
 *
 *   npx tsx scripts/reencode-v2.ts [--dry-run]
 *
 * For every v1 component: decode its production solids, encode them as v2
 * (16-bit positions per part, meshopt streams), check that the decoded v2
 * solids match the v1 ones within the quantisation step and still print as
 * one body, then register it under the next patch version (components are
 * only ever changed with a new version). The preview GLBs are unchanged.
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { decodeProduction } from "../src/assets/codec";
import { preparePartSet } from "../src/printing/boolean";
import { encodeMeshPartsV2 } from "./mesh-v2";
const dry = process.argv.includes("--dry-run");
const manifestPath = resolve("src/assets/manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const bump = (v: string) => v.replace(/(\d+)$/, (n) => String(Number(n) + 1));
const hash = (b: ArrayBuffer | Uint8Array) =>
  createHash("sha256").update(new Uint8Array(b as ArrayBuffer)).digest("hex");
let done = 0,
  before = 0,
  after = 0;
for (const c of manifest.components) {
  if (c.production.format === "chibi-mesh-v2") continue;
  const file = "public" + c.production.url;
  const bytes = await readFile(file);
  const v1 = await decodeProduction(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const v2 = await encodeMeshPartsV2(v1);
  const back = await decodeProduction(v2);
  // Same parts, same vertex counts, positions within the 16-bit step.
  if (back.length !== v1.length) throw Error(`${c.id}: part count changed`);
  let worst = 0;
  back.forEach((p, i) => {
    const a = v1[i].geometry.attributes.position.array,
      b = p.geometry.attributes.position.array;
    if (a.length !== b.length) throw Error(`${c.id}: ${v1[i].name} vertex count changed`);
    for (let k = 0; k < a.length; k++) worst = Math.max(worst, Math.abs(a[k] - b[k]));
  });
  if (worst > 0.002) throw Error(`${c.id}: v2 positions differ by ${worst.toFixed(4)} mm`);
  const report = await preparePartSet(back);
  if (!report.report.valid || report.report.components !== 1)
    throw Error(`${c.id}: v2 solids do not print as one body`);
  v1.forEach((p) => p.geometry.dispose());
  before += bytes.byteLength;
  after += v2.byteLength;
  const version = bump(c.version);
  console.log(
    `${c.id} ${c.version} -> ${version}: ${(bytes.byteLength / 1024).toFixed(0)} KB -> ${(v2.byteLength / 1024).toFixed(0)} KB, max ${(worst * 1000).toFixed(2)} um`,
  );
  if (!dry) {
    await writeFile(file, new Uint8Array(v2));
    c.version = version;
    c.production.sha256 = hash(v2);
    c.production.format = "chibi-mesh-v2";
    c.production.report = {
      triangles: report.report.triangles,
      components: report.report.components,
      volume: report.report.volume,
    };
  }
  done++;
}
if (!dry) await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(
  `${dry ? "Would re-encode" : "Re-encoded"} ${done} components: ${(before / 2 ** 20).toFixed(1)} MB -> ${(after / 2 ** 20).toFixed(1)} MB.`,
);
