import { readFile, writeFile } from "node:fs/promises";
import { decompressGLB } from "./glb-compress";
/**
 * QA helper: writes an uncompressed copy of a meshopt-compressed component
 * GLB so Blender can import it (e.g. for scripts/blender/render_compare.py).
 *
 *   npx tsx scripts/glb-decompress.ts in.glb out.glb [in2.glb out2.glb ...]
 */
const args = process.argv.slice(2);
if (!args.length || args.length % 2)
  throw Error("Usage: npx tsx scripts/glb-decompress.ts in.glb out.glb [...]");
for (let i = 0; i < args.length; i += 2) {
  await writeFile(args[i + 1], await decompressGLB(await readFile(args[i])));
  console.log("Decompressed " + args[i] + " -> " + args[i + 1]);
}
