// Run the real print pipeline and print its validation report.
import { preparePartSet } from "../../src/printing/boolean";
import { productionCharacter } from "../../src/assets/runtime";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
import { validateMesh } from "../../src/printing/validation";
const ids = process.argv
  .slice(2)
  .join(" ")
  .split("+")
  .map((s) => s.trim())
  .filter(Boolean);
const c = ids.reduce(
  (c, id) =>
    applyPreset(
      c,
      catalog.find((p) => p.id === id)!,
    ),
  structuredClone(defaults),
);
try {
  const r = await preparePartSet(await productionCharacter(c, "export"));
  console.log("OK", r.report.triangles, r.report.dimensions, "volume", r.report.volume.toFixed(0), "components", r.report.components, "open", r.report.openEdges);
} catch (e) {
  console.log("FAIL", (e as Error).message);
}
void validateMesh;
