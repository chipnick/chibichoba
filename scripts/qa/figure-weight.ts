/**
 * Download weight of whole figures (engine 8, kit phase 8).
 *
 *   npx tsx scripts/qa/figure-weight.ts [randomCount]
 *
 * For every "looks" preset and for randomCount curated random figures
 * (default 200): the kit components the figure selects and the bytes the
 * preview downloads (full GLBs), the thumbnail LODs and the production
 * containers the print export reads. Also the heaviest single component.
 * Budgets: <= 1.5 MB preview per component, <= 8 MB preview per figure.
 */
import { statSync } from "node:fs";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset, randomCuratedConfig } from "../../src/presets/catalog";
import { selectedAssets } from "../../src/assets/runtime";
import { componentAssets } from "../../src/assets/registry";
const size = (url: string) => statSync("public" + url).size;
const MB = (b: number) => (b / 2 ** 20).toFixed(2) + " MB";
const weigh = (c: typeof defaults) => {
  const assets = selectedAssets(c);
  return {
    n: assets.length,
    preview: assets.reduce((s, a) => s + size(a.preview.url), 0),
    lod: assets.reduce((s, a) => s + (a.preview.lod ? size(a.preview.lod.url) : 0), 0),
    production: assets.reduce((s, a) => s + size(a.production.url), 0),
  };
};
console.log("Looks:");
for (const p of catalog.filter((p) => p.group === "looks")) {
  const w = weigh(applyPreset(defaults, p));
  console.log(
    `  ${p.id.padEnd(24)} ${w.n} components, preview ${MB(w.preview)}, LOD ${MB(w.lod)}, production ${MB(w.production)}`,
  );
}
const runs = Number(process.argv[2] ?? 200),
  all: ReturnType<typeof weigh>[] = [];
for (let i = 0; i < runs; i++) all.push(weigh(randomCuratedConfig()));
all.sort((a, b) => a.preview - b.preview);
const pick = (q: number) => all[Math.min(all.length - 1, Math.floor(q * all.length))];
console.log(
  `Random figures (${runs}): preview median ${MB(pick(0.5).preview)}, p95 ${MB(pick(0.95).preview)}, max ${MB(all[all.length - 1].preview)}; ` +
    `production median ${MB(pick(0.5).production)}, max ${MB(Math.max(...all.map((w) => w.production)))}`,
);
const heaviest = [...componentAssets].sort((a, b) => size(b.preview.url) - size(a.preview.url)).slice(0, 5);
console.log("Heaviest previews: " + heaviest.map((a) => `${a.id} ${MB(size(a.preview.url))}`).join(", "));
const total = componentAssets.reduce(
  (s, a) => s + size(a.preview.url) + (a.preview.lod ? size(a.preview.lod.url) : 0) + size(a.production.url),
  0,
);
console.log(`Kit on disk: ${componentAssets.length} components, ${MB(total)} (preview + LOD + production)`);
