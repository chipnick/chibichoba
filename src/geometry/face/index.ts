import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { ellipsoid, lock, part, Part, Quality } from "../primitives/solids";
import { headPoint } from "../head";
type P = { config: CharacterConfig; z: number; q: Quality };
export function generateEyes({ config: c, z, q }: P) {
  const f = c.face,
    parts: Part[] = [];
  for (const s of [-1, 1]) {
    const x = (s * f.eyeSpacing) / 2,
      zz = f.eyeHeight,
      y = headPoint(c.head, x, zz),
      size = f.eyeSize;
    if (f.eyeStyle === "happy" || f.eyeStyle === "sleepy") {
      const arc = f.eyeStyle === "happy" ? 1.9 : -0.25;
      const points = [-1, 0, 1].map((t) => [
        x + t * size * 0.8,
        headPoint(c.head, x + t * size * 0.8, zz + (1 - t * t) * arc) - 0.2,
        z + zz + (1 - t * t) * arc,
      ]);
      parts.push(
        part("Expression eye " + s, "Face", lock(points, 0.85, q), "#3a2c2b"),
      );
      continue;
    }
    const ey =
      f.eyeStyle === "anime" ? 0.82 : f.eyeStyle === "sparkling" ? 1.06 : 1;
    const ex =
      f.eyeStyle === "anime" ? 1.18 : f.eyeStyle === "sparkling" ? 1.1 : 1;
    const almond = (p: T.Vector3) => {
      if (f.eyeStyle === "anime") {
        p.z *= 1 - 0.3 * Math.abs(p.x);
        p.z += s * p.x * 0.1;
      }
    };
    parts.push(
      part(
        "Eyeliner silhouette " + s,
        "Face",
        ellipsoid(
          [x, y + 0.3, z + zz + 0.2],
          [size * 0.92 * ex, 0.95, size * 1.13 * ey],
          q,
          almond,
        ),
        "#3a2c2b",
      ),
    );
    parts.push(
      part(
        "Ivory eye " + s,
        "Face",
        ellipsoid(
          [x, y - 0.18, z + zz],
          [size * 0.84 * ex, 0.88, size * 1.02 * ey],
          q,
          almond,
        ),
        "#fff7e7",
      ),
    );
    parts.push(
      part(
        "Deep iris " + s,
        "Face",
        ellipsoid(
          [x + s * 0.12, y - 0.85, z + zz - 0.25],
          [size * 0.61 * ex, 0.53, size * 0.85 * ey],
          q,
        ),
        f.eyeColor,
      ),
    );
    parts.push(
      part(
        "Pupil " + s,
        "Face",
        ellipsoid(
          [x + s * 0.12, y - 1.2, z + zz - 0.15],
          [
            size * f.pupilSize * 0.62 * ex,
            0.28,
            size * f.pupilSize * 0.96 * ey,
          ],
          q,
        ),
        "#272329",
      ),
    );
    parts.push(
      part(
        "Catchlight " + s,
        "Face",
        ellipsoid([x - 0.85, y - 1.43, z + zz + 1.25], [0.86, 0.25, 1], q),
        "#fffdf4",
      ),
    );
    if (f.eyeStyle === "sparkling" || f.eyeStyle === "anime")
      parts.push(
        part(
          "Little sparkle " + s,
          "Face",
          ellipsoid([x + 1, y - 1.4, z + zz - 1.45], [0.5, 0.25, 0.55], q),
          "#fffdf4",
        ),
      );
    if (f.eyeStyle === "sparkling") {
      const shape = new T.Shape();
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4,
          r = i % 2 === 0 ? 1.2 : 0.43,
          px = Math.cos(angle) * r,
          pz = Math.sin(angle) * r;
        if (!i) shape.moveTo(px, pz);
        else shape.lineTo(px, pz);
      }
      shape.closePath();
      const star = new T.ExtrudeGeometry(shape, {
        depth: 0.4,
        bevelEnabled: false,
      });
      star.rotateX(Math.PI / 2);
      star.translate(x - 0.5, y - 1.3, z + zz + 0.7);
      parts.push(part("Star catchlight " + s, "Face", star, "#fffdf4"));
    }
    if (f.eyeStyle === "anime") {
      parts.push(
        part(
          "Outer lash " + s,
          "Face",
          lock(
            [
              [x + s * 2.5, y - 0.15, z + zz + 1.7],
              [x + s * 4, y + 0.5, z + zz + 2.6],
              [x + s * 4.8, y + 1, z + zz + 3],
            ],
            0.65,
            q,
          ),
          "#3a2c2b",
        ),
      );
    }
    const browZ = zz + size * 1.55;
    parts.push(
      part(
        "Soft eyebrow " + s,
        "Face",
        lock(
          [
            [-2.7, 0],
            [0, 0.55],
            [2.7, 0.2],
          ].map(([dx, dz]) => [
            x + dx,
            headPoint(c.head, x + dx, browZ + dz) - 0.1,
            z + browZ + dz,
          ]),
          0.6,
          q,
        ),
        c.hair.color,
      ),
    );
  }
  return parts;
}
export function generateNose({ config: c, z, q }: P) {
  const r =
    c.face.noseStyle === "sculpted"
      ? 1.5
      : c.face.noseStyle === "rounded"
        ? 1.4
        : 1.05;
  return [
    part(
      "Sculpted button nose",
      "Face",
      ellipsoid(
        [0, headPoint(c.head, 0, -4) - 0.05, z - 4],
        [r, 1.15, r * 0.75],
        q,
      ),
      c.face.skinColor,
    ),
  ];
}
export function generateMouth({ config: c, z, q }: P) {
  const style = c.face.mouthStyle,
    zz = -8.2,
    wide = style === "wide smile" ? 3.5 : style === "shy" ? 1.7 : 2.5;
  const y = headPoint(c.head, 0, zz);
  if (style === "surprised")
    return [
      part(
        "Surprised mouth",
        "Face",
        ellipsoid([0, y - 0.15, z + zz], [1.4, 0.9, 1.8], q),
        "#8a4e4a",
      ),
    ];
  if (style === "wide smile")
    return [
      part(
        "Open smile",
        "Face",
        ellipsoid([0, y - 0.15, z + zz], [3.4, 0.8, 1.85], q),
        "#92514e",
      ),
      part(
        "Smile teeth",
        "Face",
        ellipsoid([0, y - 0.65, z + zz + 0.7], [2.6, 0.5, 0.65], q),
        "#fff4dd",
      ),
    ];
  const bend = style === "sad" ? 0.8 : style === "neutral" ? 0 : -1.2;
  return [
    part(
      "Little smile",
      "Face",
      lock(
        [
          [-wide, y + 0.1, z + zz],
          [0, y - 0.3, z + zz + bend],
          [wide, y + 0.1, z + zz],
        ],
        0.62,
        q,
      ),
      "#a25f57",
    ),
  ];
}
export function generateFace(p: P) {
  const { config: c, z, q } = p;
  const blush = [-1, 1].map((s) => {
    const x = s * 11.5,
      zz = -5.6;
    return part(
      "Cheek tint " + s,
      "Face",
      ellipsoid(
        [x, headPoint(c.head, x, zz) + 0.15, z + zz],
        [2.5, 0.7, 1.2],
        q,
      ),
      c.face.mouthStyle === "shy" ? "#d99285" : "#e6ac98",
    );
  });
  return [
    ...generateEyes(p),
    ...generateNose(p),
    ...generateMouth(p),
    ...blush,
  ];
}
