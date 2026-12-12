/**
 * Build and import kit variants through their Blender pass (engine 8).
 *
 *   npx tsx scripts/blender/build-kit.ts <hair|bottoms|shoes|accessories|extras|base> [filter]
 *
 * For each template in assets/blender/<kind> (written by scripts/export-hair.ts
 * or scripts/export-lower.ts) and its descriptor: run the kind's Blender pass
 * to exports/<kind>/<id>.glb, then import it as a component (production
 * container v2). Resumable: a variant already in the manifest at its
 * descriptor's version is skipped. A failing variant is logged and skipped;
 * the run ends with the list of failures and a non-zero exit, and a re-run
 * retries only those. One Blender process at a time; below 2.5 GB free memory
 * it waits (up to 30 minutes) before starting the next pass.
 */
import { readdir, readFile, mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { freemem } from "node:os";
type Kind = "hair" | "bottoms" | "shoes" | "accessories" | "extras" | "base" | "tops";
const KINDS: Record<
  Kind,
  { descriptor: (id: string) => string; pass: (src: string, out: string, style: string) => string[] }
> = {
  hair: {
    descriptor: (id) => `hair-${id}`,
    pass: (src, out) => [
      "scripts/blender/sculpt_hair.py", "--", src, out,
      "--groove", "0", "--inflate", "0", "--tris", "60000",
    ],
  },
  bottoms: {
    descriptor: (id) => `bottom-${id}`,
    pass: (src, out, style) => ["scripts/blender/sculpt_bottom.py", "--", src, out, style],
  },
  shoes: {
    descriptor: (id) => `shoes-${id}`,
    pass: (src, out, style) => ["scripts/blender/sculpt_shoe.py", "--", src, out, style],
  },
  accessories: {
    descriptor: (id) => `acc-${id}`,
    pass: (src, out, style) => ["scripts/blender/kit_pass.py", "--", src, out, style],
  },
  extras: {
    descriptor: (id) => `extra-${id}`,
    pass: (src, out, style) => ["scripts/blender/kit_pass.py", "--", src, out, style],
  },
  tops: {
    descriptor: (id) => `sculpted-${id}`,
    pass: (src, out, style) => ["scripts/blender/sculpt_top.py", "--", src, out, style],
  },
  base: {
    descriptor: (id) => `base-${id}`,
    pass: (src, out, style) => ["scripts/blender/kit_pass.py", "--", src, out, style],
  },
};
export async function buildKit(kind: Kind, filter = "") {
  const spec = KINDS[kind];
  if (!spec) throw Error(`Unknown kit kind ${kind}: use ${Object.keys(KINDS).join(", ")}`);
  const windows = "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe";
  const blender = process.env.BLENDER ?? (existsSync(windows) ? windows : "blender");
  await mkdir(`exports/${kind}`, { recursive: true });
  const manifest = JSON.parse(await readFile("src/assets/manifest.json", "utf8")) as {
    components: { id: string; version: string }[];
  };
  const have = new Map(manifest.components.map((c) => [c.id, c.version]));
  const ids = (await readdir(`assets/blender/${kind}`))
    .filter((f) => f.endsWith(".glb") && f.includes(filter))
    .map((f) => f.replace(/\.glb$/, ""))
    .sort();
  let done = 0,
    skipped = 0;
  const failed: string[] = [];
  const started = Date.now();
  for (const id of ids) {
    const descriptorFile = `scripts/blender/descriptors/${spec.descriptor(id)}.json`;
    const descriptor = JSON.parse(await readFile(descriptorFile, "utf8"));
    if (have.get(descriptor.id) === descriptor.version) {
      skipped++;
      continue;
    }
    // Never start a Blender pass below 2.5 GB free: wait for other programs
    // to give memory back (up to 30 minutes), then stop.
    for (let waited = 0; freemem() < 2.5 * 2 ** 30; waited += 30) {
      if (waited >= 1800) {
        console.error(`Stopping: only ${(freemem() / 2 ** 30).toFixed(1)} GB free after 30 min`);
        process.exit(2);
      }
      if (waited === 0) console.error(`Waiting for memory: ${(freemem() / 2 ** 30).toFixed(1)} GB free`);
      await new Promise((r) => setTimeout(r, 30_000));
    }
    const out = `exports/${kind}/${id}.glb`;
    const style = String(descriptor.compatibility.selector).split("|")[0];
    const sculpt = spawnSync(
      blender,
      ["--background", "--factory-startup", "--python", ...spec.pass(`assets/blender/${kind}/${id}.glb`, out, style)],
      { encoding: "utf8", timeout: 300_000 },
    );
    if (sculpt.status !== 0) {
      console.error(`${id}: Blender pass failed\n${(sculpt.stdout + sculpt.stderr).slice(-1500)}`);
      failed.push(id);
      continue;
    }
    const imp = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/import-component.ts", out, descriptorFile],
      { encoding: "utf8", timeout: 300_000 },
    );
    if (imp.status !== 0) {
      console.error(`${id}: import failed\n${(imp.stdout + imp.stderr).slice(-1500)}`);
      failed.push(id);
      continue;
    }
    done++;
    const line = imp.stdout.trim().split("\n").pop();
    console.log(`[${done + skipped}/${ids.length}] ${line} (${((Date.now() - started) / 60000).toFixed(1)} min)`);
  }
  console.log(
    `Kit ${kind}: ${done} built, ${skipped} already present, ${failed.length} failed, ${ids.length} total.`,
  );
  if (failed.length) {
    console.error("Failed: " + failed.join(", "));
    process.exit(1);
  }
}
if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/blender/build-kit.ts"))
  await buildKit(process.argv[2] as Kind, process.argv[3] ?? "");
