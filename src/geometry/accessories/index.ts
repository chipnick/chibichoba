import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, lock, ellipsoid, Quality, Part } from "../primitives/solids";
import { sculpt } from "../primitives/sculpt";
import { headPoint } from "../head";
export function generateAccessories({
  config: c,
  z,
  q,
}: {
  config: CharacterConfig;
  z: number;
  q: Quality;
}) {
  const style =
    c.accessories.style === "none" && c.accessories.glasses
      ? "round glasses"
      : c.accessories.style;
  const parts: Part[] = [];
  if (style === "none") return parts;
  if (style === "hat") {
    const rx = c.head.width / 2 + 2,
      ry = c.head.depth / 2 + 2,
      rz = c.head.height / 2;
    parts.push(
      part(
        "Soft beanie crown",
        "Accessories",
        sculpt(
          [
            { z: z + rz * 0.52, rx, ry, y: 1 },
            { z: z + rz * 0.7, rx: rx + 0.5, ry: ry + 0.5, y: 1 },
            { z: z + rz + 3, rx: rx * 0.7, ry: ry * 0.75, y: 1 },
            { z: z + rz + 7, rx: 3, ry: 3, y: 1 },
            { z: z + rz + 7.4, rx: 0.5, ry: 0.5, y: 1 },
          ],
          q,
          { power: 0.95, fold: 0.018 },
        ),
        "#bb896f",
      ),
    );
    parts.push(
      part(
        "Turned hat brim",
        "Accessories",
        sculpt(
          [
            { z: z + rz * 0.48, rx: rx + 0.3, ry: ry + 0.3, y: 1 },
            { z: z + rz * 0.5 + 1, rx: rx + 1, ry: ry + 1, y: 1 },
            { z: z + rz * 0.5 + 4, rx: rx + 0.7, ry: ry + 0.7, y: 1 },
          ],
          q,
          { power: 0.95 },
        ),
        "#c99b80",
      ),
    );
    return parts;
  }
  if (style === "beard") {
    parts.push(
      part(
        "Sculpted short beard",
        "Accessories",
        ellipsoid(
          [0, -3, z - 12],
          [c.head.width * 0.32, c.head.depth * 0.43, 9.5],
          q,
          (p) => {
            p.x *= 1 - 0.15 * Math.max(0, -p.z);
            p.y *= 1 + 0.018 * Math.cos(p.x * 18);
          },
        ),
        c.hair.color,
      ),
    );
    return parts;
  }
  const y = headPoint(c.head, c.face.eyeSpacing / 2, c.face.eyeHeight) - 1.15;
  for (const s of [-1, 1]) {
    const x = (s * c.face.eyeSpacing) / 2;
    const g = new T.TorusGeometry(c.face.eyeSize + 1.2, 0.82, 10, 40);
    if (style === "glasses") {
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          y = a.getY(i);
        a.setXY(
          i,
          Math.sign(x) * Math.abs(x) ** 0.8 * 1.32,
          Math.sign(y) * Math.abs(y) ** 0.8 * 1.17,
        );
      }
      g.computeVertexNormals();
    }
    g.rotateX(Math.PI / 2);
    g.translate(x, y, z + c.face.eyeHeight);
    parts.push(
      part(
        "Glasses rim " + s,
        "Accessories",
        g,
        style === "glasses" ? "#514a43" : "#b39463",
      ),
    );
    parts.push(
      part(
        "Glasses temple " + s,
        "Accessories",
        lock(
          [
            [x + s * 4.5, y, z + c.face.eyeHeight],
            [x + s * 6, -c.head.depth * 0.35, z + c.face.eyeHeight + 1],
            [s * c.head.width * 0.47, -2, z + c.face.eyeHeight + 1],
          ],
          0.82,
          q,
        ),
        "#b39463",
      ),
    );
  }
  parts.push(
    part(
      "Glasses bridge",
      "Accessories",
      lock(
        [
          [-2.5, y, z + c.face.eyeHeight],
          [0, y - 0.15, z + c.face.eyeHeight + 1],
          [2.5, y, z + c.face.eyeHeight],
        ],
        0.82,
        q,
      ),
      "#b39463",
    ),
  );
  return parts;
}
