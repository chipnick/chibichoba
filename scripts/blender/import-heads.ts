// Import every built kit head (exports/heads/*.glb) with its descriptor
// (scripts/blender/descriptors/head-*.json), one component at a time.
import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const files = (await readdir("exports/heads")).filter((f) => f.endsWith(".glb")).sort();
if (!files.length) throw Error("No heads in exports/heads: run build_heads.py first");
for (const f of files) {
  const id = f.replace(/\.glb$/, "");
  const r = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/import-component.ts",
      "exports/heads/" + f,
      `scripts/blender/descriptors/head-${id}.json`,
      ...process.argv.slice(2),
    ],
    { stdio: "inherit" },
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
}
