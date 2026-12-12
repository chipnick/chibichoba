// Generation timing and triangle budget for every catalog preset.
import { generateCharacter, disposeParts } from "../src/geometry/assembly";
import { defaults } from "../src/types/config";
import { catalog, applyPreset } from "../src/presets/catalog";
for (const q of ["preview", "export"] as const) {
  let worst = 0,
    total = 0,
    tris = 0,
    name = "";
  for (const p of catalog) {
    const t = performance.now();
    const parts = generateCharacter(applyPreset(defaults, p), q);
    const dt = performance.now() - t;
    total += dt;
    if (dt > worst) {
      worst = dt;
      name = p.id;
    }
    tris = Math.max(
      tris,
      parts.reduce((s, x) => s + (x.geometry.index?.count ?? 0) / 3, 0),
    );
    disposeParts(parts);
  }
  console.log(
    q,
    "avg ms",
    (total / catalog.length).toFixed(1),
    "worst",
    worst.toFixed(1),
    name,
    "max tris",
    tris,
  );
}
