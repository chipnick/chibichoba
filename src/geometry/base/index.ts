import * as T from "three";
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import fontData from "three/examples/fonts/helvetiker_bold.typeface.json";
import { CharacterConfig } from "../../types/config";
import { part, Quality } from "../primitives/solids";
const font = new FontLoader().parse(fontData);
export function nameplateMetrics(b: CharacterConfig["base"]) {
  if (!b.text.trim())
    return { width: 0, scale: 1, height: 3.4, estimatedStroke: 0.578 };
  const g = new T.ShapeGeometry(font.generateShapes(b.text.toUpperCase(), 3.4));
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const width = box.max.x - box.min.x;
  g.dispose();
  const available =
    b.style === "circular" ? b.diameter * 0.62 : b.diameter - 10;
  const scale = Math.min(1, available / Math.max(width, 0.001));
  return {
    width,
    scale,
    height: 3.4 * scale,
    estimatedStroke: 3.4 * scale * 0.17,
  };
}
export function generateBase({
  base: b,
  q,
}: {
  base: CharacterConfig["base"];
  q: Quality;
}) {
  const shape = new T.Shape(),
    r = b.diameter / 2;
  if (b.style === "circular")
    shape.absarc(0, 0, r - b.bevel, 0, Math.PI * 2, false);
  else {
    const x = r - b.bevel,
      y = r * 0.72 - b.bevel,
      k = 5;
    shape.moveTo(-x + k, -y);
    shape.lineTo(x - k, -y);
    shape.quadraticCurveTo(x, -y, x, -y + k);
    shape.lineTo(x, y - k);
    shape.quadraticCurveTo(x, y, x - k, y);
    shape.lineTo(-x + k, y);
    shape.quadraticCurveTo(-x, y, -x, y - k);
    shape.lineTo(-x, -y + k);
    shape.quadraticCurveTo(-x, -y, -x + k, -y);
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth: b.height - 2 * b.bevel,
    bevelEnabled: true,
    bevelSize: b.bevel,
    bevelThickness: b.bevel,
    bevelSegments: 3,
    steps: 1,
    curveSegments: q === "export" ? 48 : 32,
  });
  g.translate(0, 0, b.bevel);
  const parts = [part("Display plinth", "Base", g, b.color)];
  if (b.text.trim()) {
    const text = new T.ExtrudeGeometry(
      font.generateShapes(b.text.toUpperCase(), 3.4),
      { depth: 1, bevelEnabled: false, curveSegments: 5 },
    );
    text.computeBoundingBox();
    const box = text.boundingBox!;
    const width = box.max.x - box.min.x;
    const { scale } = nameplateMetrics(b);
    text.scale(scale, scale, 1);
    text.translate(
      (-width * scale) / 2,
      b.style === "circular" ? -r * 0.68 : -r * 0.72 + 3,
      b.height - (b.textMode === "engraved" ? 0.7 : 0.25),
    );
    parts.push({
      ...part("Nameplate", "Base", text, "#6b5b48"),
      operation: b.textMode === "engraved" ? ("subtract" as const) : undefined,
    });
  }
  return parts;
}
