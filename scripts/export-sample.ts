import { mkdir, writeFile } from "node:fs/promises";
import { preparePrint } from "../src/printing/boolean";
import { defaults, serializeConfig } from "../src/types/config";
const result = await preparePrint(defaults, undefined, (message) =>
  process.stdout.write(message + "\n"),
);
await mkdir("examples", { recursive: true });
await writeFile("examples/sunday.stl", Buffer.from(result.stl));
await writeFile("examples/sunday.json", serializeConfig(defaults) + "\n");
await writeFile(
  "examples/validation.json",
  JSON.stringify(result.report, null, 2) + "\n",
);
console.log("Wrote examples/sunday.stl, sunday.json, validation.json");
