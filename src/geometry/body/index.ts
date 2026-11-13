import { CharacterConfig } from "../../types/config";
import { ellipsoid, lock, part, Quality } from "../primitives/solids";
import { ribbon, drape } from "../primitives/organic";
import { sculpt } from "../primitives/sculpt";
export type BodyParams = { config: CharacterConfig; q: Quality };
export function levels(c: CharacterConfig) {
  const floor = c.base.height,
    waist = floor + 5 + c.body.legLength,
    shoulder = waist + c.body.height - 4,
    neck = waist + c.body.height;
  return { floor, waist, shoulder, neck, headZ: neck + c.head.height / 2 - 2 };
}
export function generateTorso({ config: c, q }: BodyParams) {
  const l = levels(c);
  return [
    part(
      "Sewn body core",
      "Body",
      sculpt(
        [
          { z: l.waist, rx: 7, ry: 5 },
          { z: l.waist + 4, rx: c.body.torsoWidth / 2, ry: 6.5 },
          { z: l.shoulder - 3, rx: c.body.shoulderWidth / 2 - 2, ry: 6 },
          { z: l.neck, rx: 4.2, ry: 4 },
        ],
        q,
      ),
      c.face.skinColor,
    ),
    part(
      "Neck",
      "Body",
      ellipsoid([0, 0, l.neck], [4.2, 4, 4], q),
      c.face.skinColor,
    ),
  ];
}
export function armPose(c: CharacterConfig, s: number) {
  const l = levels(c),
    pocket = c.clothing.style === "hoodie" || c.clothing.style === "jacket";
  return {
    pocket,
    shoulder: [s * (c.body.shoulderWidth / 2 - 4), 0.7, l.shoulder],
    elbow: [
      s * (c.body.shoulderWidth / 2 + 2),
      1.2,
      l.shoulder - c.body.armLength * 0.62,
    ],
    wrist: pocket
      ? [s * 7.7, -6.7, l.shoulder - c.body.armLength * 0.7]
      : [
          s * (c.body.shoulderWidth / 2 + 1.5),
          -1.7,
          l.shoulder - c.body.armLength + 1,
        ],
  };
}
export function generateArms({ config: c, q }: BodyParams) {
  return [-1, 1].map((s) => {
    const p = armPose(c, s);
    return part(
      "Arm " + s,
      "Body",
      ribbon([p.shoulder, p.elbow, p.wrist], 2.7, 2.9, q, {
        taper: [0.8, 1, 1, 0.85],
      }),
      c.face.skinColor,
    );
  });
}
export function generateHands({ config: c, q }: BodyParams) {
  return [-1, 1].flatMap((s) => {
    const p = armPose(c, s),
      [x, y, z] = p.wrist;
    const g = sculpt(
      [
        { z: z - 2.4, rx: 1.6, ry: 1.8, x, y: y - 0.2 },
        { z: z - 1.5, rx: 2.4, ry: 2.2, x, y: y - 0.3 },
        { z: z + 1.5, rx: 2.5, ry: 2.1, x, y },
        { z: z + 2.5, rx: 2.1, ry: 1.9, x, y },
      ],
      q,
      { power: 0.95 },
    );
    return [
      part("Sculpted palm " + s, "Body", g, c.face.skinColor),
      part(
        "Thumb " + s,
        "Body",
        ellipsoid([x - s * 1.7, y - 1.6, z + 0.6], [1.05, 1.25, 1.7], q),
        c.face.skinColor,
      ),
    ];
  });
}
export function generateLegs({ config: c, q }: BodyParams) {
  const l = levels(c),
    style = c.clothing.bottom,
    color = c.clothing.bottomColor;
  const p = [];
  for (const s of [-1, 1]) {
    const x = s * 4.8;
    const top = l.waist + 3;
    const bottom =
      style === "shorts" ? l.floor + c.body.legLength * 0.62 : l.floor + 4.5;
    p.push(
      part(
        "Leg foundation " + s,
        "Bottoms",
        sculpt(
          [
            { z: l.floor + 3.5, rx: 3.2, ry: 3.5, x },
            { z: l.waist + 2, rx: 4.2, ry: 4.5, x },
          ],
          q,
        ),
        c.face.skinColor,
      ),
    );
    if (style !== "skirt") {
      p.push(
        part(
          "Tailored " + style + " " + s,
          "Bottoms",
          drape(
            sculpt(
              [
                { z: bottom, rx: 3.5, ry: 3.8, x },
                { z: bottom + 1, rx: 4, ry: 4.3, x },
                { z: (bottom + top) / 2, rx: 4.1, ry: 4.6, x, y: 0.3 },
                { z: top - 3, rx: 4.8, ry: 5.1, x },
                { z: top, rx: 4.9, ry: 5.1, x },
              ],
              q,
              { power: style === "jeans" ? 0.88 : 0.8, fold: 0.008 },
            ),
            { x, y: 0, z: bottom },
            [
              {
                height: 2.8,
                angle: -1.4,
                slope: 0.7,
                width: 0.65,
                amplitude: 0.7,
              },
              {
                height: 5.2,
                angle: -1.6,
                slope: -0.6,
                width: 0.8,
                amplitude: 0.5,
              },
              {
                height: (top - bottom) * 0.5,
                angle: -1.5,
                slope: 0.8,
                width: 0.95,
                amplitude: 0.45,
              },
            ],
            1,
          ),
          color,
        ),
      );
      p.push(
        part(
          "Hem turn " + s,
          "Bottoms",
          sculpt(
            [
              { z: bottom, rx: 3.65, ry: 4, x },
              { z: bottom + 0.7, rx: 4.1, ry: 4.4, x },
              { z: bottom + 1.4, rx: 3.95, ry: 4.3, x },
            ],
            q,
          ),
          style === "jeans" ? "#718298" : color,
        ),
      );
    }
  }
  if (style !== "skirt") {
    p.push(
      part(
        "Tailored pelvic yoke",
        "Bottoms",
        sculpt(
          [
            { z: l.waist - 4, rx: 7.8, ry: 4.8 },
            { z: l.waist - 1, rx: 9.2, ry: 5.3 },
            { z: l.waist + 3, rx: 9.5, ry: 5.3 },
          ],
          q,
          { power: 0.95 },
        ),
        color,
      ),
    );
    for (const s of [-1, 1])
      p.push(
        part(
          "Tailored pocket seam " + s,
          "Bottoms",
          lock(
            [
              [s * 3.8, -5, l.waist + 2],
              [s * 5.6, -4.5, l.waist],
              [s * 7.3, -3.2, l.waist - 1.5],
            ],
            0.42,
            q,
          ),
          color,
        ),
      );
    p.push(
      part(
        "Tailored fly seam",
        "Bottoms",
        lock(
          [
            [0, -5.25, l.waist + 1],
            [0.4, -5.4, l.waist - 1],
            [0, -4.8, l.waist - 3],
          ],
          0.38,
          q,
        ),
        color,
      ),
    );
  }
  if (style === "skirt")
    p.push(
      part(
        "Pleated A-line skirt",
        "Bottoms",
        sculpt(
          [
            { z: l.floor + 7, rx: 13, ry: 8.3 },
            { z: l.floor + 8, rx: 13.2, ry: 8.5 },
            { z: l.waist - 3, rx: 10.7, ry: 7 },
            { z: l.waist + 3, rx: 8.7, ry: 6 },
          ],
          q,
          { power: 0.9, fold: 0.04 },
        ),
        color,
      ),
    );
  return p;
}
export function generateShoes({ config: c, q }: BodyParams) {
  const l = levels(c),
    style = c.clothing.shoes,
    parts = [],
    color = c.clothing.shoeColor;
  for (const s of [-1, 1]) {
    const x = s * 4.8;
    parts.push(
      part(
        "Molded sole " + s,
        "Shoes",
        sculpt(
          [
            { z: l.floor - 0.18, rx: 4.4, ry: 6.7, x, y: -2 },
            { z: l.floor + 0.35, rx: 4.9, ry: 7.3, x, y: -2 },
            { z: l.floor + 1.6, rx: 4.9, ry: 7.2, x, y: -2 },
            { z: l.floor + 2, rx: 4.5, ry: 6.6, x, y: -2 },
          ],
          q,
          { power: 0.65 },
        ),
        c.clothing.secondaryColor,
      ),
    );
    parts.push(
      part(
        "Shoe last " + s,
        "Shoes",
        sculpt(
          [
            { z: l.floor + 1.3, rx: 4.5, ry: 6.8, x, y: -2 },
            { z: l.floor + 2.4, rx: 4.65, ry: 6.9, x, y: -2 },
            { z: l.floor + 4.7, rx: 4.15, ry: 5.6, x, y: -1.5 },
            { z: l.floor + 6, rx: 3.3, ry: 3.9, x },
            {
              z: l.floor + (style === "boots" ? 10 : 6.6),
              rx: 3.2,
              ry: 3.6,
              x,
            },
          ],
          q,
          { power: 0.7 },
        ),
        color,
      ),
    );
    parts.push(
      part(
        "Shoe last vamp seam " + s,
        "Shoes",
        lock(
          [
            [x - 3, -5.8, l.floor + 4.1],
            [x, -7.6, l.floor + 3.5],
            [x + 3, -5.8, l.floor + 4.1],
          ],
          0.42,
          q,
        ),
        color,
      ),
    );
    if (style === "sneakers" || style === "boots") {
      for (let i = 0; i < 3; i++) {
        const y = -4 + i * 1.6,
          z = l.floor + 4.5 + i * 0.48;
        parts.push(
          part(
            "Lace relief " + s + i,
            "Shoes",
            lock(
              [
                [x - 2.4, y, z - 0.2],
                [x, y - 0.3, z + 0.5],
                [x + 2.4, y, z - 0.2],
              ],
              0.48,
              q,
            ),
            c.clothing.secondaryColor,
          ),
        );
      }
    } else
      parts.push(
        part(
          "Loafer strap " + s,
          "Shoes",
          lock(
            [
              [x - 3.1, -1, l.floor + 4.2],
              [x, -2, l.floor + 5.3],
              [x + 3.1, -1, l.floor + 4.2],
            ],
            0.85,
            q,
          ),
          c.clothing.secondaryColor,
        ),
      );
  }
  return parts;
}
