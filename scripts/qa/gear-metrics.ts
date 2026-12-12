import { defaults } from "../../src/types/config";
import { bodyFrame } from "../../src/geometry/anatomy/body";
import { recipeRadius } from "../../src/geometry/accessories/carry";
import { levels } from "../../src/geometry/body/levels";
const c = structuredClone(defaults);
c.clothing.style = "t-shirt";
const f = bodyFrame(c);
const l = levels(c);
for (const zr of [f.H - 1.5, f.H * 0.8, f.H * 0.6, f.H * 0.4]) {
  const cy = f.core(zr)[2];
  console.log("zr", zr.toFixed(1), "cy", cy.toFixed(2), "front r", recipeRadius(f, -Math.PI / 2, zr).toFixed(2), "side r", recipeRadius(f, 0, zr).toFixed(2), "back r", recipeRadius(f, Math.PI / 2, zr).toFixed(2));
}
console.log("levels", l, "H", f.H);
