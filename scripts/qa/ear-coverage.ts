// How much of each ear does every hairstyle cover, on every face shape?
//   npx tsx scripts/qa/ear-coverage.ts
// For every ear vertex a ray is cast outwards (away from the head centre);
// the vertex counts as covered if it meets hair within 12 mm. Styles with
// (almost) no coverage show their ears; fully covered styles do not need them.
import * as T from "three";
import { defaults } from "../../src/types/config";
import { catalog, applyPreset } from "../../src/presets/catalog";
import { levels } from "../../src/geometry/body";
import { generateHair } from "../../src/geometry/hair";
import { generateEars } from "../../src/geometry/head";
const faces = catalog.filter((p) => p.group === "shape"),
  hairs = catalog.filter((p) => p.group === "hair");
const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
const rows: string[] = [];
for (const hair of hairs) {
  const cells: string[] = [];
  for (const face of faces) {
    const c = applyPreset(applyPreset(structuredClone(defaults), face), hair);
    const z = levels(c).headZ;
    const hairParts = generateHair({ config: c, z, q: "preview" });
    const meshes = hairParts.map((p) => {
      const m = new T.Mesh(p.geometry, material);
      m.updateMatrixWorld();
      return m;
    });
    const ears = generateEars(c.head, z, "#fff", "preview");
    const centre = new T.Vector3(0, 0, z);
    let total = 0,
      covered = 0;
    const ray = new T.Raycaster();
    ray.far = 12;
    for (const e of ears) {
      const a = e.geometry.attributes.position;
      for (let i = 0; i < a.count; i += 3) {
        const p = new T.Vector3().fromBufferAttribute(a, i);
        const d = p.clone().sub(centre);
        d.z *= 0.3; // mostly sideways
        ray.set(p, d.normalize());
        total++;
        if (ray.intersectObjects(meshes, false).length) covered++;
      }
    }
    cells.push(((100 * covered) / total).toFixed(0).padStart(4) + "%");
    hairParts.forEach((p) => p.geometry.dispose());
    ears.forEach((p) => p.geometry.dispose());
  }
  rows.push(hair.id.padEnd(22) + cells.join(" "));
}
console.log("hair".padEnd(22) + faces.map((f) => f.id.slice(0, 5).padStart(5)).join(" "));
console.log(rows.join("\n"));
