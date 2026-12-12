import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, Part, Quality } from "../primitives/solids";
import { tube, lerp, smooth } from "../primitives/surface";
import { bodyFrame, BodyFrame } from "../anatomy/body";
import { Fit } from "../fit";
import { levels } from "./levels";
import { HEAD_SCALE } from "../anatomy/head";
import { generateBottoms } from "../clothing/bottoms";
import { generateFootwear } from "../clothing/shoes";
export { levels };
export type BodyParams = {
  config: CharacterConfig;
  q: Quality;
  fit?: Fit;
  frame?: BodyFrame;
};
const frameOf = (p: BodyParams) => p.frame ?? bodyFrame(p.config, p.fit);
const skin = (name: string, g: T.BufferGeometry, c: CharacterConfig): Part => ({
  ...part(name, "Body", g, c.face.skinColor),
  materialSlot: "skin",
});
/**
 * Only skin that can be seen is generated. Everything under a garment is the
 * garment's own solid, so hidden anatomy can never poke through fabric.
 */
export function generateTorso(p: BodyParams) {
  const f = frameOf(p),
    { c, l } = f,
    r = 3.9 * f.sx;
  const neck = tube(
    [
      new T.Vector3(0, 0.5, l.neck - 4),
      new T.Vector3(0, 0.4, l.neck + 1),
      // Ends inside the (scaled) head, well above the chin.
      new T.Vector3(0, 0.6, l.headZ - (c.head.height / 2) * HEAD_SCALE + 4),
    ],
    {
      sides: p.q === "export" ? 28 : 18,
      steps: 10,
      radius: (t) => r * lerp(1.12, 0.96, smooth(0, 0.5, t)),
    },
  );
  return [skin("Neck", neck, c)];
}
/** Posed arm path (shoulder -> elbow -> wrist) shared by sleeves and skin. */
export function armPose(c: CharacterConfig, s: number, frame?: BodyFrame) {
  const a = (frame ?? bodyFrame(c)).arm(s < 0 ? -1 : 1);
  return {
    pocket: a.pocket,
    shoulder: a.shoulder.toArray(),
    elbow: a.elbow.toArray(),
    wrist: a.wrist.toArray(),
  };
}
export function armCurve(f: BodyFrame, side: -1 | 1) {
  const a = f.arm(side);
  return new T.CatmullRomCurve3(
    [a.shoulder, a.elbow, a.mid, a.wrist],
    false,
    "centripetal",
  );
}
export function generateArms(p: BodyParams) {
  const f = frameOf(p),
    parts: Part[] = [];
  if (f.fit.pocketPose) return parts;
  for (const side of [-1, 1] as const) {
    const curve = armCurve(f, side);
    // Sleeveless tops expose the whole arm, short sleeves the upper arm,
    // long sleeves only the wrist.
    const bare = f.sleeves === "none" || f.sleeves === "short";
    const from = f.sleeves === "none" ? 0.02 : f.sleeves === "short" ? 0.18 : 0.86;
    const pts = Array.from({ length: 7 }, (_, i) =>
      curve.getPointAt(lerp(from, 1, i / 6)),
    );
    parts.push(
      skin(
        "Arm " + side,
        tube(pts, {
          sides: p.q === "export" ? 24 : 16,
          steps: 20,
          radius: (t) =>
            bare
              ? lerp(2.75, 2.05, t) + 0.25 * Math.exp(-(((t - 0.3) / 0.2) ** 2))
              : 2.1,
          roundStart: 0.05,
        }),
        p.config,
      ),
    );
  }
  return parts;
}
export function generateHands(p: BodyParams) {
  const f = frameOf(p),
    parts: Part[] = [];
  if (f.fit.pocketPose) return parts;
  for (const side of [-1, 1] as const) {
    const a = f.arm(side),
      dir = a.wrist
        .clone()
        .sub(a.mid)
        .normalize()
        .lerp(new T.Vector3(0, -0.12, -1), 0.55)
        .normalize();
    const w = a.wrist.clone().addScaledVector(dir, -0.6);
    const pts = [0, 0.35, 0.7, 1].map((t) =>
      w
        .clone()
        .addScaledVector(dir, t * 5.6)
        .add(new T.Vector3(side * 0.25 * t * t, 0, 0)),
    );
    // A relaxed mitten hand: flattened palm, grouped fingers, separate thumb.
    const palm = tube(pts, {
      sides: p.q === "export" ? 28 : 18,
      steps: 22,
      up: new T.Vector3(side, 0, 0),
      aspect: (t) => lerp(0.82, 0.62, smooth(0.1, 0.6, t)),
      radius: (t, ang) =>
        (lerp(1.95, 2.55, smooth(0, 0.45, t)) - 0.25 * smooth(0.6, 1, t)) *
        (1 - 0.045 * Math.max(0, Math.cos(3 * ang)) * smooth(0.55, 0.8, t)),
      roundStart: 0.08,
      roundEnd: 0.32,
    });
    parts.push(skin("Sculpted palm " + side, palm, p.config));
    const thumbBase = w
      .clone()
      .addScaledVector(dir, 1.8)
      .add(new T.Vector3(-side * 0.4, -1.3, 0));
    const thumb = tube(
      [
        thumbBase,
        thumbBase.clone().add(new T.Vector3(-side * 0.2, -1.1, -1.1)),
        thumbBase.clone().add(new T.Vector3(-side * 0.5, -1.4, -2.6)),
      ],
      {
        sides: 16,
        steps: 10,
        radius: (t) => lerp(1.05, 0.8, t),
        roundStart: 0.2,
        roundEnd: 0.4,
      },
    );
    parts.push(skin("Thumb " + side, thumb, p.config));
  }
  return parts;
}
export function generateLegs(p: BodyParams) {
  return generateBottoms(frameOf(p), p.q);
}
export function generateShoes(p: BodyParams) {
  return generateFootwear(frameOf(p), p.q);
}
