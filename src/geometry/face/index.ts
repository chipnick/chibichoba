import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, Part, Quality } from "../primitives/solids";
import { slab } from "../primitives/surface";
import { eyeZ, headFrame, placeHead } from "../anatomy/head";
/**
 * Face relief (engine 5).
 *
 * Every feature is a shallow height field laid on the real head surface
 * (`relief`): it rises along the surface normal and its back is sunk into the
 * skull, so nothing overhangs and it prints without supports or paint.
 * Heights are authored in head design space (max ~0.8 design mm, i.e.
 * ≤ 0.5 mm after HEAD_SCALE). Stacked colour layers (liner, white, iris,
 * pupil, catchlight) rise in small steps so the preview reads in colour and
 * the print reads as a domed eye with a lid line.
 *
 * Layout (design mm from the head centre): eye line at `eyeZ` (~57 % down
 * from the crown), nose 42 % and mouth 60 % of the way from the eyes to
 * the chin (engine 8, nudged towards the reference statuette), blush on the
 * cheekbones, brows a thin ridge above the lid.
 */
type P = { config: CharacterConfig; z: number; q: Quality };
type Face = ReturnType<typeof faceSurface>;
const DARK = "#3a2c2b";
function faceSurface(c: CharacterConfig) {
  const F = headFrame(c.head, 0, 1);
  const cache = new Map<string, number>();
  const y = (x: number, zr: number) => {
    const k = x.toFixed(4) + "," + zr.toFixed(4);
    let v = cache.get(k);
    if (v === undefined) cache.set(k, (v = F.frontY(x, zr)));
    return v;
  };
  const point = (x: number, zr: number) => new T.Vector3(x, y(x, zr), zr);
  const normal = (x: number, zr: number) => {
    const e = 0.02;
    const dx = point(x + e, zr).sub(point(x - e, zr)),
      dz = point(x, zr + e).sub(point(x, zr - e));
    const n = dz.cross(dx).normalize();
    return n.y > 0 ? n.negate() : n;
  };
  /** A point `o` design-mm off the face surface along its normal. */
  const on = (x: number, zr: number, o: number) =>
    point(x, zr).addScaledVector(normal(x, zr), o);
  return { F, y, on };
}
/** Domed disc / ellipse relief (centre pole, wrapped rim). */
function disc(
  S: Face,
  q: Quality,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  height: number,
  opts: {
    edge?: number;
    shape?: (a: number, v: number) => [number, number];
    rotate?: number;
  } = {},
) {
  const edge = opts.edge ?? 0.06,
    rot = opts.rotate ?? 0;
  const hi = q === "export";
  return slab({
    nu: hi ? 48 : 28,
    nv: hi ? 10 : 6,
    wrapU: true,
    pole0: true,
    sample: (s, v) => {
      const a = s * Math.PI * 2;
      let [dx, dz] = opts.shape
        ? opts.shape(a, v)
        : [Math.cos(a) * rx * v, Math.sin(a) * rz * v];
      if (rot) {
        const c = Math.cos(rot),
          sn = Math.sin(rot);
        [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
      }
      const h = edge + (height - edge) * Math.sqrt(Math.max(0, 1 - v ** 4));
      return {
        outer: S.on(cx + dx, cz + dz, h),
        inner: S.on(cx + dx, cz + dz, -0.6),
      };
    },
  });
}
/** A soft ridge of relief following a curve drawn on the face (x, z pairs). */
function ridge(
  S: Face,
  q: Quality,
  pts: [number, number][],
  width: number,
  height: number,
  taper = 0.35,
) {
  const curve = new T.CatmullRomCurve3(
    pts.map(([x, zz]) => new T.Vector3(x, zz, 0)),
  );
  const hi = q === "export";
  return slab({
    nu: hi ? 28 : 16,
    nv: hi ? 6 : 4,
    sample: (s, t) => {
      const p = curve.getPointAt(s),
        tg = curve.getTangentAt(s);
      const end = taper + (1 - taper) * Math.sin(Math.PI * s) ** 0.5;
      const w = width * end,
        k = (t - 0.5) * w;
      const x = p.x - tg.y * k,
        zz = p.y + tg.x * k;
      const h = 0.04 + (height * end - 0.04) * Math.sin(Math.PI * t) ** 0.6;
      return { outer: S.on(x, zz, h), inner: S.on(x, zz, -0.6) };
    },
  });
}
/**
 * Engine 8 (catalog expansion): features drawn closer to the reference
 * statuette - thinner lid and lash lines, slimmer liners, smaller
 * catchlights and lower relief - plus new eyes (wink, almond, bright dots,
 * drowsy), brows as their own choice, new mouths and cheeks.
 */
type EyeKind = CharacterConfig["face"]["eyeStyle"];
function closedEye(S: Face, q: Quality, x: number, s: number, ez: number, size: number, kind: "happy" | "sleepy") {
  // A smiling arch (happy) or a relaxed lid line with one lash (sleepy).
  const arc = kind === "happy" ? 1.55 : -0.5;
  const pts = [-1, -0.5, 0, 0.5, 1].map(
    (t) => [x + t * size * 0.82, ez + 0.3 + (1 - t * t) * arc] as [number, number],
  );
  const parts = [part("Expression eye " + s, "Face", ridge(S, q, pts, 0.78, 0.5, 0.45), DARK)];
  if (kind === "sleepy")
    parts.push(
      part(
        "Sleepy lash " + s,
        "Face",
        ridge(
          S,
          q,
          [
            [x + s * size * 0.78, ez + 0.2],
            [x + s * size * 1.05, ez - 0.3],
            [x + s * size * 1.22, ez - 0.7],
          ],
          0.5,
          0.42,
          0.3,
        ),
        DARK,
      ),
    );
  return parts;
}
function openEye(
  S: Face,
  q: Quality,
  f: CharacterConfig["face"],
  x: number,
  s: number,
  ez: number,
  kind: EyeKind,
) {
  const size = f.eyeSize;
  const ey = kind === "anime" ? 0.86 : kind === "sparkling" ? 1.04 : kind === "wide" ? 1.2 : 1;
  const ex = kind === "anime" ? 1.12 : kind === "sparkling" ? 1.06 : kind === "wide" ? 1.15 : 1;
  const hw = size * 0.88 * ex,
    hh = size * 1.06 * ey;
  const tilt = (s * (f.eyeRotation * Math.PI)) / 180;
  // Drowsy: a heavy upper lid covers the top of the eye.
  const lidTop = kind === "drowsy" ? 0.2 : 1;
  const cut =
    (shape?: (a: number, v: number) => [number, number]) =>
    (a: number, v: number): [number, number] => {
      const [dx, dz] = shape ? shape(a, v) : [Math.cos(a) * hw * v, Math.sin(a) * hh * v];
      return [dx, Math.min(dz, lidTop * hh)];
    };
  const almond =
    kind === "anime"
      ? (a: number, v: number): [number, number] => {
          const ca = Math.cos(a),
            sa = Math.sin(a);
          // Flatter lower lid, lifted outer corner.
          const zf = sa < 0 ? 0.72 : 1;
          return [ca * hw * v, sa * hh * zf * v + s * ca * 0.12 * hw * v];
        }
      : undefined;
  const shape = kind === "drowsy" ? cut(almond) : almond;
  const scaled = (k: number) => (a: number, v: number) =>
    shape ? shape(a, v * k) : ([Math.cos(a) * hw * v * k, Math.sin(a) * hh * v * k] as [number, number]);
  const heart = (k: number) => (a: number, v: number): [number, number] => {
    const x = 16 * Math.sin(a) ** 3,
      z = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [(x / 17) * hw * k * v, (z / 17) * hh * k * v - hh * 0.05];
  };
  const pupilK = kind === "wide" ? 1.25 : 1;
  const parts = [
    part(
      "Eyeliner silhouette " + s,
      "Face",
      disc(S, q, x, ez + 0.08, hw * 1.04, hh * 1.03, 0.32, { shape: scaled(1.04), rotate: tilt }),
      DARK,
    ),
    part(
      "Ivory eye " + s,
      "Face",
      disc(S, q, x, ez, hw, hh, 0.42, { shape, rotate: tilt }),
      "#fff7e7",
    ),
    part(
      "Deep iris " + s,
      "Face",
      disc(S, q, x + s * 0.1, ez - 0.2, hw * 0.7, hh * 0.84, 0.47, {
        // Colour plates nearly flush with the white: no ring steps when unpainted.
        edge: 0.4,
        rotate: tilt,
        shape: kind === "drowsy" ? cut() : undefined,
      }),
      f.eyeColor,
    ),
    part(
      "Pupil " + s,
      "Face",
      kind === "hearts"
        ? disc(S, q, x + s * 0.1, ez - 0.12, hw * 0.7, hh * 0.84, 0.51, { rotate: tilt, edge: 0.44, shape: heart(0.7) })
        : kind === "cat"
          ? disc(S, q, x + s * 0.1, ez - 0.12, hw * 0.7 * 0.22, hh * 0.84 * 0.95, 0.51, { rotate: tilt, edge: 0.44 })
          : disc(S, q, x + s * 0.1, ez - 0.12, hw * 0.7 * f.pupilSize * pupilK, hh * 0.84 * f.pupilSize * pupilK, 0.51, {
              rotate: tilt,
              edge: 0.44,
            }),
      kind === "hearts" ? "#e8456f" : "#272329",
    ),
  ];
  if (kind !== "drowsy")
    parts.push(
      part(
        "Catchlight " + s,
        "Face",
        disc(S, q, x - hw * 0.28, ez + hh * 0.36, 0.6, 0.68, 0.54, { edge: 0.46 }),
        "#fffdf4",
      ),
    );
  // Upper lid: a lash line framing the eye (a heavy lid when drowsy).
  const lidH = kind === "drowsy" ? lidTop * hh + 0.15 : 0;
  const lid = [-1.05, -0.6, 0, 0.6, 1.08].map((t): [number, number] => {
    const a = Math.acos(Math.max(-1, Math.min(1, t)));
    return [
      x + t * hw * 1.02,
      kind === "drowsy"
        ? ez + lidH - 0.25 * t * t
        : ez + Math.sin(a) * hh * (kind === "anime" ? 0.95 : 1.02) + 0.08,
    ];
  });
  parts.push(
    part(
      "Upper lash line " + s,
      "Face",
      ridge(S, q, lid, kind === "drowsy" ? 0.95 : 0.65, 0.5, 0.4),
      DARK,
    ),
  );
  if (kind === "sparkling" || kind === "anime")
    parts.push(
      part(
        "Little sparkle " + s,
        "Face",
        disc(S, q, x + hw * 0.3, ez - hh * 0.4, 0.4, 0.45, 0.54, { edge: 0.46 }),
        "#fffdf4",
      ),
    );
  if (kind === "sparkling")
    parts.push(
      part(
        "Star catchlight " + s,
        "Face",
        disc(S, q, x - hw * 0.05, ez + hh * 0.1, 1, 1, 0.56, {
          edge: 0.46,
          shape: (a, v) => {
            const r = v * (0.4 + 0.7 * Math.abs(Math.cos(2 * a)) ** 3);
            return [Math.cos(a) * r, Math.sin(a) * r];
          },
        }),
        "#fffdf4",
      ),
    );
  if (kind === "lashes")
    for (const [i, k] of [0.55, 0.85, 1.12].entries())
      parts.push(
        part(
          "Lash " + s + i,
          "Face",
          ridge(
            S,
            q,
            [
              [x + s * hw * k * 0.8, ez + hh * (1 - k * 0.2)],
              [x + s * (hw * k + 0.5), ez + hh * 1.12 + i * 0.1],
              [x + s * (hw * k + 0.9), ez + hh * 1.4 + i * 0.25],
            ],
            0.45,
            0.45,
            0.3,
          ),
          DARK,
        ),
      );
  if (kind === "anime")
    parts.push(
      part(
        "Outer lash " + s,
        "Face",
        ridge(
          S,
          q,
          [
            [x + s * hw * 0.85, ez + hh * 0.55],
            [x + s * (hw + 0.8), ez + hh * 0.78],
            [x + s * (hw + 1.4), ez + hh * 0.95],
          ],
          0.55,
          0.45,
          0.3,
        ),
        DARK,
      ),
    );
  return { parts, top: kind === "drowsy" ? lidH : hh };
}
/** A dark glossy almond, no white: the simplest statuette eye. */
function almondEye(S: Face, q: Quality, f: CharacterConfig["face"], x: number, s: number, ez: number) {
  const hw = f.eyeSize * 0.78,
    hh = f.eyeSize * 0.62;
  const tilt = (s * (f.eyeRotation * Math.PI)) / 180;
  const lens = (k: number) => (a: number, v: number): [number, number] => {
    const ca = Math.cos(a),
      sa = Math.sin(a);
    // Pointed corners, the outer one lifted a little.
    return [ca * hw * v * k, sa * hh * v * k * (1 - 0.38 * Math.abs(ca) ** 1.5) + s * ca * 0.18 * hh * v * k];
  };
  return {
    parts: [
      part("Almond eye " + s, "Face", disc(S, q, x, ez, hw, hh, 0.46, { shape: lens(1), rotate: tilt }), DARK),
      part(
        "Almond iris " + s,
        "Face",
        disc(S, q, x + s * 0.1, ez - 0.1, hw * 0.55, hh * 0.7, 0.5, { edge: 0.42, rotate: tilt }),
        f.eyeColor,
      ),
      part(
        "Catchlight " + s,
        "Face",
        disc(S, q, x - hw * 0.25, ez + hh * 0.25, 0.5, 0.55, 0.54, { edge: 0.46 }),
        "#fffdf4",
      ),
    ],
    top: hh,
  };
}
/** Bright dots: small glossy beads with one catchlight. */
function dotEye(S: Face, q: Quality, f: CharacterConfig["face"], x: number, s: number, ez: number) {
  const r = f.eyeSize * 0.42;
  return {
    parts: [
      part("Dot eye " + s, "Face", disc(S, q, x, ez - 0.2, r, r * 1.12, 0.5), DARK),
      part(
        "Catchlight " + s,
        "Face",
        disc(S, q, x - r * 0.32, ez - 0.2 + r * 0.4, 0.42, 0.46, 0.54, { edge: 0.46 }),
        "#fffdf4",
      ),
    ],
    top: r * 1.12,
  };
}
function browDesign(
  c: CharacterConfig,
  q: Quality,
  S: Face,
  x: number,
  s: number,
  b: number,
) {
  const style = c.face.browStyle;
  // x - s * k is the inner end (towards the nose), x + s * k the outer one.
  const shapes: Record<typeof style, { pts: [number, number][]; width: number; height: number; taper: number }> = {
    soft: { pts: [[x - s * 2.4, b - 0.05], [x, b + 0.42], [x + s * 2.5, b + 0.1]], width: 0.62, height: 0.3, taper: 0.35 },
    straight: { pts: [[x - s * 2.5, b + 0.15], [x, b + 0.25], [x + s * 2.5, b + 0.05]], width: 0.62, height: 0.3, taper: 0.4 },
    arched: { pts: [[x - s * 2.3, b - 0.25], [x - s * 0.3, b + 0.75], [x + s * 2.4, b + 0.05]], width: 0.55, height: 0.3, taper: 0.3 },
    thick: { pts: [[x - s * 2.5, b], [x, b + 0.4], [x + s * 2.5, b + 0.05]], width: 1.1, height: 0.38, taper: 0.55 },
    angry: { pts: [[x - s * 2.4, b - 0.35], [x, b + 0.25], [x + s * 2.5, b + 0.85]], width: 0.7, height: 0.34, taper: 0.4 },
    thin: { pts: [[x - s * 2.4, b], [x, b + 0.3], [x + s * 2.5, b + 0.05]], width: 0.34, height: 0.26, taper: 0.4 },
    raised: { pts: [[x - s * 2.3, b + 0.5], [x - s * 0.3, b + 1.35], [x + s * 2.4, b + 0.75]], width: 0.55, height: 0.3, taper: 0.3 },
    worried: { pts: [[x - s * 2.4, b + 0.65], [x, b + 0.35], [x + s * 2.5, b - 0.3]], width: 0.6, height: 0.3, taper: 0.35 },
  };
  const k = shapes[style];
  return part("Soft eyebrow " + s, "Face", ridge(S, q, k.pts, k.width, k.height, k.taper), c.hair.color);
}
function eyesDesign(c: CharacterConfig, q: Quality, S: Face) {
  const f = c.face,
    parts: Part[] = [];
  const ez = eyeZ(f);
  for (const s of [-1, 1]) {
    const x = (s * f.eyeSpacing) / 2,
      size = f.eyeSize;
    // A wink: the character's left eye (screen right) closes in a smile.
    const kind: EyeKind = f.eyeStyle === "wink" ? (s > 0 ? "happy" : "oval") : f.eyeStyle;
    let top = size * 1.06;
    if (kind === "happy" || kind === "sleepy") parts.push(...closedEye(S, q, x, s, ez, size, kind));
    else if (kind === "almond") {
      const e = almondEye(S, q, f, x, s, ez);
      parts.push(...e.parts);
      top = e.top + 0.6;
    } else if (kind === "dot") {
      const e = dotEye(S, q, f, x, s, ez);
      parts.push(...e.parts);
      top = e.top + 0.9;
    } else {
      const e = openEye(S, q, f, x, s, ez, kind);
      parts.push(...e.parts);
      top = e.top;
    }
    parts.push(browDesign(c, q, S, x, s, ez + top + 2.1));
  }
  return parts;
}

/** Design-space heights of the nose and mouth. */
export function faceLandmarks(c: CharacterConfig) {
  const ez = eyeZ(c.face),
    chin = -(c.head.height / 2) * 0.95;
  // Engine 8: nose 42 % and mouth 60 % of the way from the eye line to the
  // chin (engine 7: a third / nose - 3.1 mm). The reference statuette has
  // them at ~52 % / ~70 %, but with our large eyes that read as a long,
  // animal-like lower face, so the layout moves only part of the way.
  const nose = ez + (chin - ez) * 0.42;
  return {
    eye: ez,
    nose,
    mouth: ez + (chin - ez) * 0.6,
    chin,
    /** Cheekbones (blush): a third of the way down, where the nose used to be. */
    cheek: ez + (chin - ez) / 3,
  };
}
function noseDesign(c: CharacterConfig, q: Quality, S: Face) {
  const { nose } = faceLandmarks(c);
  // Engine 8: a little smaller and lower, like the reference's soft button;
  // "tiny" is the statuette's own near-dot.
  const st = c.face.noseStyle;
  const r = { sculpted: 1.25, rounded: 1.15, button: 0.9, tiny: 0.62, pointed: 0.95, wide: 1.7, snub: 1.0, triangle: 1.3 }[st];
  const h = { sculpted: 0.7, rounded: 0.58, button: 0.55, tiny: 0.42, pointed: 0.75, wide: 0.5, snub: 0.8, triangle: 0.65 }[st];
  const zk = { pointed: 1.25, wide: 0.55, snub: 0.9, triangle: 1.0 }[st as "pointed"] ?? 0.78;
  const tri =
    st === "triangle"
      ? (a: number, v: number): [number, number] => {
          const k = (Math.sin(a) + 1) / 2; // wider at the bottom
          return [Math.cos(a) * r * v * (0.45 + 0.55 * (1 - k)), Math.sin(a) * r * 0.9 * v];
        }
      : undefined;
  return [
    part(
      "Sculpted button nose",
      "Face",
      disc(S, q, 0, nose, r, r * zk, h, { edge: 0.03, shape: tri }),
      c.face.skinColor,
    ),
  ];
}
function mouthDesign(c: CharacterConfig, q: Quality, S: Face) {
  const style = c.face.mouthStyle,
    { mouth: zz } = faceLandmarks(c);
  const MOUTH = "#a25f57";
  if (style === "surprised")
    return [
      part("Surprised mouth rim", "Face", disc(S, q, 0, zz, 1.25, 1.5, 0.36), c.face.skinColor),
      part("Surprised mouth", "Face", disc(S, q, 0, zz, 0.88, 1.12, 0.2), "#8a4e4a"),
    ];
  if (style === "small")
    return [part("Small mouth", "Face", disc(S, q, 0, zz, 0.7, 0.85, 0.3), "#8a4e4a")];
  if (style === "wavy") {
    const pts = [-1, -0.5, 0, 0.5, 1].map((t, i): [number, number] => [t * 2.1, zz + (i % 2 ? -0.35 : 0.3)]);
    return [part("Wavy mouth", "Face", ridge(S, q, pts, 0.5, 0.16, 0.5), MOUTH)];
  }
  if (style === "fang") {
    const line: [number, number][] = [-1, -0.5, 0, 0.5, 1].map((t) => [t * 1.9, zz - 0.8 * (1 - t * t)]);
    return [
      part("Little smile", "Face", ridge(S, q, line, 0.5, 0.14, 0.5), MOUTH),
      part("Fang", "Face", disc(S, q, 0.9, zz - 0.55, 0.38, 0.55, 0.32, { edge: 0.2 }), "#fff4dd"),
    ];
  }
  if (style === "wide smile" || style === "tongue" || style === "grin") {
    // A "D": flat upper lip, round lower curve (smaller for the cheeky one).
    const w = style === "tongue" ? 1.9 : style === "grin" ? 2.9 : 2.4,
      d = style === "tongue" ? 1.35 : style === "grin" ? 1.0 : 1.4;
    const parts = [
      part(
        "Open smile",
        "Face",
        disc(S, q, 0, zz + 0.2, w, d, 0.26, {
          shape: (a, v) => [
            Math.cos(a) * w * v,
            Math.sin(a) > 0 ? Math.sin(a) * 0.32 * v : Math.sin(a) * d * v,
          ],
        }),
        "#92514e",
      ),
    ];
    if (style === "wide smile" || style === "grin")
      parts.push(
        part(
          "Smile teeth",
          "Face",
          ridge(S, q, [[-1.55, zz + 0.25], [0, zz + 0.07], [1.55, zz + 0.25]], 0.5, 0.36, 0.5),
          "#fff4dd",
        ),
      );
    else
      parts.push(
        part("Little tongue", "Face", disc(S, q, 0.25, zz - 0.6, 0.85, 0.6, 0.36, { edge: 0.28 }), "#d98181"),
      );
    return parts;
  }
  if (style === "pout")
    return [
      part("Pouting lips", "Face", disc(S, q, 0, zz + 0.05, 0.95, 0.72, 0.4), "#c98a80"),
      part(
        "Pout line",
        "Face",
        ridge(S, q, [[-0.55, zz + 0.05], [0, zz + 0.12], [0.55, zz + 0.05]], 0.28, 0.46, 0.5),
        MOUTH,
      ),
    ];
  // Line mouths: a single soft groove (the reference's small smile), with a
  // faint lower lip under the wider ones. Engine 7 drew two lip ridges as
  // well, which read as three stacked arcs.
  const lines: Record<string, [number, number][]> = {
    cat: [[-1.55, zz + 0.3], [-0.78, zz - 0.32], [0, zz + 0.12], [0.78, zz - 0.32], [1.55, zz + 0.3]],
    smirk: [[-1.25, zz + 0.05], [-0.2, zz - 0.18], [0.8, zz + 0.05], [1.4, zz + 0.5]],
  };
  const wide = style === "shy" ? 1.3 : 2.0;
  const bend = style === "sad" ? 0.55 : style === "neutral" ? 0 : -0.8;
  const line =
    lines[style] ??
    [-1, -0.5, 0, 0.5, 1].map((t): [number, number] => [t * wide, zz + bend * (1 - t * t)]);
  const parts = [part("Little smile", "Face", ridge(S, q, line, 0.5, 0.14, 0.5), MOUTH)];
  if (style === "smile" || style === "sad")
    parts.push(
      part(
        "Smile lower lip",
        "Face",
        ridge(
          S,
          q,
          line.slice(1, -1).map(([x, z]): [number, number] => [x * 0.8, z - 0.55]),
          0.45,
          0.22,
          0.3,
        ),
        c.face.skinColor,
      ),
    );
  return parts;
}
function blushDesign(c: CharacterConfig, q: Quality, S: Face) {
  const { cheek } = faceLandmarks(c);
  const style = c.face.cheeks;
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const cx = s * (c.face.eyeSpacing / 2 + 2.6),
      cz = cheek + 0.6;
    if (style === "blush" || style === "rosy freckles")
      parts.push(
        part(
          "Cheek tint " + s,
          "Face",
          disc(S, q, cx, cz, 2.4, 1.25, 0.06, { edge: 0.02 }),
          style === "rosy freckles" ? "#e39a88" : c.face.mouthStyle === "shy" ? "#d99285" : "#e6ac98",
        ),
      );
    if (style === "freckles" || style === "rosy freckles")
      // A loose cluster of seven freckles over the cheekbone.
      [
        [-1.5, 0.35],
        [-0.6, 0.75],
        [0.4, 0.55],
        [1.3, 0.85],
        [-1.0, -0.35],
        [0.1, -0.2],
        [1.0, -0.45],
      ].forEach(([dx, dz], i) =>
        parts.push(
          part(
            "Freckle " + s + i,
            "Face",
            disc(S, q, cx - s * 0.6 + dx, cz + dz, 0.3, 0.3, 0.12, { edge: 0.04 }),
            "#b5785c",
          ),
        ),
      );
  }
  return parts;
}
function markDesign(c: CharacterConfig, q: Quality, S: Face) {
  const m = c.face.mark;
  if (m === "none") return [];
  const { mouth, nose, eye } = faceLandmarks(c);
  const sx = c.face.eyeSpacing / 2;
  if (m === "mole" || m === "beauty mark")
    return [part("Mole", "Face", disc(S, q, m === "mole" ? sx + 1.2 : 3.3, m === "mole" ? nose + 0.4 : mouth + 0.2, 0.34, 0.34, 0.3, { edge: 0.1 }), "#6b4332")];
  if (m === "scar")
    return [
      part("Scar", "Face", ridge(S, q, [[sx + 1.2, eye + 3.6], [sx + 2.2, eye + 1.6], [sx + 3.3, eye - 0.9]], 0.4, 0.2, 0.5), "#d58f86"),
      part("Scar stitch", "Face", ridge(S, q, [[sx + 0.5, eye + 1.9], [sx + 3.4, eye + 1.0]], 0.25, 0.2, 0.5), "#d58f86"),
    ];
  if (m === "bandage")
    return [
      part("Bandage", "Face", disc(S, q, sx + 2.4, nose + 0.3, 1, 1, 0.34, {
        edge: 0.2,
        rotate: 0.6,
        shape: (a, v) => [Math.max(-1, Math.min(1, Math.cos(a) * 1.6)) * 2.4 * v, Math.max(-1, Math.min(1, Math.sin(a) * 1.6)) * 0.95 * v],
      }), "#f0c9a0"),
    ];
  return [
    part("Star sticker", "Face", disc(S, q, sx + 2.6, nose + 0.8, 1, 1, 0.3, {
      edge: 0.1,
      shape: (a, v) => {
        const r = v * (1.2 + 0.7 * Math.cos(5 * a) ** 2 * 0.9);
        return [Math.cos(a) * r, Math.sin(a) * r];
      },
    }), "#ffd21f"),
  ];
}
const build =
  (fn: (c: CharacterConfig, q: Quality, S: Face) => Part[]) => (p: P) =>
    placeHead(fn(p.config, p.q, faceSurface(p.config)), p.z);
export const generateEyes = build(eyesDesign);
export const generateNose = build(noseDesign);
export const generateMouth = build(mouthDesign);
export function generateFace(p: P) {
  const S = faceSurface(p.config),
    c = p.config;
  return placeHead(
    [
      ...eyesDesign(c, p.q, S),
      ...noseDesign(c, p.q, S),
      ...mouthDesign(c, p.q, S),
      ...blushDesign(c, p.q, S),
      ...markDesign(c, p.q, S),
    ],
    p.z,
  );
}
