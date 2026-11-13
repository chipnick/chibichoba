import * as T from "three";
import { BodyParams, levels, armPose } from "../body";
import { lock, part, Part } from "../primitives/solids";
import { sculpt, Section } from "../primitives/sculpt";
import { ribbon, drape } from "../primitives/organic";
// Each garment owns its silhouette and tension/fold map, rather than recoloring one body.
export function generateClothing({ config: c, q }: BodyParams) {
  const l = levels(c),
    style = c.clothing.style,
    H = c.body.height,
    w = c.body.torsoWidth / 2,
    primary = c.clothing.primaryColor,
    trim = c.clothing.secondaryColor;
  const parts: Part[] = [];
  const profiles: Record<typeof style, Section[]> = {
    hoodie: [
      { z: 0, rx: w + 1.6, ry: 7.4 },
      { z: 2, rx: w + 2.8, ry: 8.6 },
      { z: 7, rx: w + 3.1, ry: 9.1 },
      { z: H * 0.62, rx: w + 1.8, ry: 8.2 },
      { z: H - 4, rx: c.body.shoulderWidth / 2 - 0.2, ry: 6.8 },
      { z: H, rx: 4.4, ry: 3.8 },
    ],
    "t-shirt": [
      { z: 0, rx: w + 0.9, ry: 6.5 },
      { z: 2, rx: w + 1.2, ry: 7 },
      { z: H * 0.5, rx: w + 0.4, ry: 6.9 },
      { z: H - 4, rx: c.body.shoulderWidth / 2 - 0.6, ry: 6.1 },
      { z: H, rx: 4.2, ry: 3.4 },
    ],
    jacket: [
      { z: -1, rx: w + 1, ry: 6.6 },
      { z: 3, rx: w + 1.4, ry: 7.6 },
      { z: H * 0.65, rx: w + 1.2, ry: 7.7 },
      { z: H - 3, rx: c.body.shoulderWidth / 2 + 0.1, ry: 6.9 },
      { z: H + 0.2, rx: 4.6, ry: 4.3 },
    ],
    sweater: [
      { z: -0.5, rx: w + 1.2, ry: 7 },
      { z: 3, rx: w + 2.1, ry: 8 },
      { z: H * 0.5, rx: w + 1.7, ry: 7.8 },
      { z: H - 5, rx: c.body.shoulderWidth / 2 + 0.8, ry: 7.1 },
      { z: H, rx: 4.8, ry: 4.2 },
    ],
    shirt: [
      { z: -2, rx: w - 0.4, ry: 6 },
      { z: 3, rx: w + 0.4, ry: 6.6 },
      { z: H * 0.55, rx: w - 0.1, ry: 6.5 },
      { z: H - 3, rx: c.body.shoulderWidth / 2 - 0.3, ry: 6.1 },
      { z: H + 0.4, rx: 4.1, ry: 3.6 },
    ],
  };
  const profile = profiles[style].map((s) => ({
    ...s,
    z: s.z + l.waist,
    x: 0.35 * Math.sin((s.z / H) * Math.PI),
  }));
  const folds =
    style === "hoodie"
      ? [
          { height: 3, angle: -1.5, slope: 1.1, width: 1, amplitude: 0.7 },
          {
            height: 6.5,
            angle: -1.7,
            slope: -0.8,
            width: 1.1,
            amplitude: 0.45,
          },
          {
            height: H * 0.55,
            angle: 0,
            slope: -1,
            width: 1.1,
            amplitude: 0.35,
          },
        ]
      : style === "shirt"
        ? [
            { height: 5, angle: -1, slope: 1.3, width: 0.8, amplitude: 0.3 },
            { height: 7, angle: -2.4, slope: -1.1, width: 0.7, amplitude: 0.3 },
          ]
        : [
            {
              height: 3.5,
              angle: -1.6,
              slope: -0.9,
              width: 1.2,
              amplitude: 0.55,
            },
            { height: 6.4, angle: -1.7, slope: 1.4, width: 1, amplitude: 0.4 },
          ];
  parts.push(
    part(
      "Tailored " + style + " body",
      "Clothing",
      drape(
        sculpt(profile, q, {
          power: style === "shirt" ? 0.95 : 1,
          fold: 0.004,
        }),
        { x: 0, y: 0, z: l.waist },
        folds,
        1,
      ),
      primary,
    ),
  );
  const hem = profile[0];
  parts.push(
    part(
      "Ribbed hem",
      "Clothing",
      sculpt(
        [
          { ...hem, z: hem.z - 0.3, rx: hem.rx - 0.15, ry: hem.ry - 0.1 },
          { ...hem, z: hem.z + 0.3, rx: hem.rx + 0.15, ry: hem.ry + 0.3 },
          { ...hem, z: hem.z + 1.5, rx: hem.rx + 0.15, ry: hem.ry + 0.3 },
        ],
        q,
        { power: 1, fold: style === "sweater" ? 0.015 : 0.004 },
      ),
      style === "sweater" ? trim : primary,
    ),
  );
  for (const s of [-1, 1]) {
    const pose = armPose(c, s),
      short = style === "t-shirt";
    const shoulder = new T.Vector3(
        ...(pose.shoulder as [number, number, number]),
      ),
      elbow = new T.Vector3(...(pose.elbow as [number, number, number])),
      wrist = new T.Vector3(...(pose.wrist as [number, number, number]));
    const end = short ? shoulder.clone().lerp(elbow, 0.63) : wrist;
    const mid = short ? shoulder.clone().lerp(elbow, 0.34) : elbow;
    const width =
      style === "hoodie"
        ? 4.7
        : style === "sweater"
          ? 4.8
          : style === "jacket"
            ? 4.2
            : 3.8;
    parts.push(
      part(
        "Draped sleeve " + s,
        "Clothing",
        ribbon(
          [shoulder.toArray(), mid.toArray(), end.toArray()],
          width,
          width * 0.97,
          q,
          {
            taper: short ? [0.75, 1, 1, 0.86] : [0.75, 1.07, 1.08, 0.71],
            groove: 0,
            creases: short
              ? []
              : [
                  {
                    at: 0.55,
                    amplitude: 0.6,
                    width: 0.055,
                    angle: 1.5,
                    slope: 0.02,
                  },
                  {
                    at: 0.69,
                    amplitude: 0.5,
                    width: 0.045,
                    angle: 1.2,
                    slope: -0.02,
                  },
                  {
                    at: 0.8,
                    amplitude: 0.35,
                    width: 0.04,
                    angle: 1.8,
                    slope: 0.025,
                  },
                ],
          },
        ),
        primary,
      ),
    );
    const inward = end.clone().lerp(mid, 0.15),
      outward = end
        .clone()
        .addScaledVector(end.clone().sub(mid).normalize(), 0.65);
    parts.push(
      part(
        "Sleeve cuff " + s,
        "Clothing",
        ribbon(
          [inward.toArray(), end.toArray(), outward.toArray()],
          short ? 3.6 : 3.35,
          short ? 3.6 : 3.25,
          q,
          { taper: [1, 1.04, 1], groove: style === "sweater" ? 0.02 : 0 },
        ),
        short ? primary : trim,
      ),
    );
  }
  if (style === "hoodie") {
    parts.push(
      part(
        "Folded hood",
        "Clothing",
        ribbon(
          [
            [-6, -2, l.neck - 1],
            [-7, 4, l.neck + 2],
            [0, 7, l.neck + 3],
            [7, 4, l.neck + 2],
            [6, -2, l.neck - 1],
          ],
          3.4,
          2.6,
          q,
          { taper: [0.65, 1, 1, 1, 0.65] },
        ),
        primary,
      ),
    );
    parts.push(
      part(
        "Hood opening rim",
        "Clothing",
        lock(
          [
            [-5.3, -3, l.neck - 1],
            [-5, 2, l.neck + 2],
            [0, 5, l.neck + 3],
            [5, 2, l.neck + 2],
            [5.3, -3, l.neck - 1],
          ],
          0.8,
          q,
        ),
        trim,
      ),
    );
    const pocket = sculpt(
      [
        { z: l.waist + 2.3, rx: 6.1, ry: 0.7, y: -8 },
        { z: l.waist + 3.3, rx: 7.6, ry: 1.15, y: -8 },
        { z: l.waist + 7.8, rx: 6, ry: 1.5, y: -8 },
        { z: l.waist + 9, rx: 4.5, ry: 0.7, y: -8 },
      ],
      q,
      { power: 1 },
    );
    parts.push(part("Sewn kangaroo pocket", "Clothing", pocket, primary));
    for (const s of [-1, 1]) {
      parts.push(
        part(
          "Pocket welt " + s,
          "Clothing",
          lock(
            [
              [s * 4.7, -8.7, l.waist + 8.6],
              [s * 6.5, -9, l.waist + 6],
              [s * 7, -8.5, l.waist + 3.7],
            ],
            0.55,
            q,
          ),
          primary,
        ),
      );
      parts.push(
        part(
          "Supported drawstring " + s,
          "Clothing",
          lock(
            [
              [s * 3, -3.8, l.neck - 1],
              [s * 3.5, -6.8, l.neck - 5],
              [s * 3, -8, l.neck - 9],
            ],
            0.65,
            q,
          ),
          trim,
        ),
      );
    }
  } else if (style === "jacket" || style === "shirt") {
    for (const s of [-1, 1]) {
      parts.push(
        part(
          "Folded collar " + s,
          "Clothing",
          ribbon(
            [
              [s * 2, -2.8, l.neck + 0.3],
              [s * 5.5, -4.5, l.neck - 2],
              [s * 3.4, -6.3, l.neck - 5.5],
            ],
            2.6,
            0.85,
            q,
            { taper: [0.8, 1, 0.1] },
          ),
          trim,
        ),
      );
      if (style === "jacket")
        parts.push(
          part(
            "Chest pocket " + s,
            "Clothing",
            sculpt(
              [
                { z: l.waist + 8, rx: 2.5, ry: 0.7, x: s * 5.5, y: -6.7 },
                { z: l.waist + 12, rx: 2.8, ry: 0.9, x: s * 5.5, y: -6.7 },
              ],
              q,
              { power: 0.8 },
            ),
            primary,
          ),
        );
    }
    parts.push(
      part(
        "Front placket",
        "Clothing",
        lock(
          [
            [0, -6.3, l.waist],
            [0, -7.6, l.waist + H * 0.5],
            [0, -4.3, l.neck - 2],
          ],
          0.6,
          q,
        ),
        trim,
      ),
    );
    for (let i = 0; i < 3; i++)
      parts.push(
        part(
          "Button " + i,
          "Clothing",
          sculpt(
            [
              { z: l.waist + 4 + i * 4, rx: 0.7, ry: 0.5, y: -7.3 },
              { z: l.waist + 4.8 + i * 4, rx: 0.7, ry: 0.5, y: -7.3 },
            ],
            q,
          ),
          trim,
        ),
      );
  } else {
    parts.push(
      part(
        "Soft collar",
        "Clothing",
        lock(
          [
            [-4.4, -2.6, l.neck],
            [0, -4.7, l.neck - 2],
            [4.4, -2.6, l.neck],
          ],
          style === "sweater" ? 1.6 : 0.9,
          q,
        ),
        trim,
      ),
    );
    if (style === "sweater")
      for (const s of [-1, 1])
        parts.push(
          part(
            "Knit cable " + s,
            "Clothing",
            lock(
              [
                [s * 3.5, -7.1, l.waist + 2],
                [s * 3.8, -7.8, l.waist + H * 0.42],
                [s * 3.5, -6.6, l.waist + H * 0.72],
              ],
              0.42,
              q,
            ),
            trim,
          ),
        );
  }
  return parts;
}
