// Run a Blender script headless from npm scripts:
//   npx tsx scripts/blender/run.ts scripts/blender/<script>.py [args...]
// Blender is found through $BLENDER, then the default Windows install, then PATH.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
const [script, ...args] = process.argv.slice(2);
if (!script) throw Error("Usage: npx tsx scripts/blender/run.ts script.py [args...]");
const windows = "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe";
const blender = process.env.BLENDER ?? (existsSync(windows) ? windows : "blender");
const result = spawnSync(
  blender,
  ["--background", "--factory-startup", "--python", script, "--", ...args],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
