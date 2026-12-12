/**
 * Build and import every kit hair variant (engine 8, kit phase 4).
 *
 *   npx tsx scripts/blender/build-hair.ts [filter]
 *
 * Same as `npx tsx scripts/blender/build-kit.ts hair [filter]`: see
 * build-kit.ts (resumable, one Blender process at a time, memory guard).
 */
import { buildKit } from "./build-kit";
await buildKit("hair", process.argv[2] ?? "");
