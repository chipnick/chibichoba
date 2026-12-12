// How much does each hairstyle's shape depend on the top it drapes over?
//   npx tsx scripts/qa/hair-drape-spread.ts
// Builds every style with every top (default face, no headwear) and reports
// the largest vertex displacement against the same style over the jacket.
import { defaults, CharacterConfig } from "../../src/types/config";
import { levels } from "../../src/geometry/body";
import { generateHair } from "../../src/geometry/hair";
import { hairAssets, topAssets } from "../../src/assets/library";
type Style = CharacterConfig["hair"]["style"];
type Top = CharacterConfig["clothing"]["style"];
const build = (style: Style, top: Top) => {
  const c = structuredClone(defaults);
  c.hair.style = style;
  c.clothing.style = top;
  const parts = generateHair({ config: c, z: levels(c).headZ, q: "preview" });
  const out = parts.map((p) => Float32Array.from(p.geometry.attributes.position.array));
  parts.forEach((p) => p.geometry.dispose());
  return out;
};
for (const style of Object.keys(hairAssets) as Style[]) {
  const ref = build(style, "jacket");
  let worst = 0,
    worstTop = "";
  for (const top of Object.keys(topAssets) as Top[]) {
    if (top === "jacket") continue;
    const other = build(style, top);
    let d = 0;
    other.forEach((a, k) => {
      const b = ref[k];
      if (!b || a.length !== b.length) {
        d = Infinity;
        return;
      }
      for (let i = 0; i < a.length; i += 3)
        d = Math.max(d, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
    });
    if (d > worst) {
      worst = d;
      worstTop = top;
    }
  }
  console.log(style.padEnd(16), worst.toFixed(2).padStart(6), "mm", worstTop);
}
