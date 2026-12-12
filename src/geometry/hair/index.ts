import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { part, Part, Quality } from "../primitives/solids";
import {
  slab,
  tube,
  smooth,
  clamp,
  lerp,
  hash,
  wrapAngle,
} from "../primitives/surface";
import { headFrame, hairlinePhi, HeadFrame, placeHead } from "../anatomy/head";
import { Fit, resolveFit, fitInHeadSpace } from "../fit";
import { HEAD_SCALE } from "../anatomy/head";
import { bodyFrame } from "../anatomy/body";
import { levels } from "../body/levels";
import { generateTop } from "../clothing";
/**
 * Hair library (engine 4).
 *
 * A hairstyle is a stack of designed *layers*. Each layer is a thick sheet
 * that is an offset of the real head surface, split into sculpted locks:
 * every lock has a rounded cross-section, grooves at its borders, an authored
 * tip shape (pointed, rounded or blunt) and its own flow (sweep, waves,
 * flicks, tuck). Layers are stacked by offset (fringe over base, top tier
 * over lower tiers) exactly like the grouped sheets of a hand-sculpted figure.
 *
 * Straight-hanging parts leave the head where it is widest and fall
 * vertically, so long hair never cuts through cheeks. Because every layer is
 * expressed in the head's own (theta, phi) coordinates it adapts to every
 * face shape, and the fit context can compress it under hats or trim it
 * above glasses without new art.
 */
export type HairParams = {
  config: CharacterConfig;
  z: number;
  q: Quality;
  fit?: Fit;
};
export type HairPlugin = (p: HairParams) => Part[];
type Lock = { k: number; x: number; n: number; seed: number };
type Ctx = {
  head: HeadFrame;
  fit: Fit;
  /** Mm-per-radian of hair flow; converts hang lengths to t. */
  R: number;
  /** t at which a strand that has hung `mm` below its departure ends. */
  drop: (theta: number, mm: number) => number;
  volume: number;
  /** Displacement (design mm) that lifts a hanging point clear of the clothed shoulders. */
  drape: (p: T.Vector3) => T.Vector3;
};
type Layer = {
  name: string;
  /** Azimuth range; omitted = a full shell rooted at the crown pole. */
  span?: [number, number];
  /** Rotated pole for pulled-back styles (world theta/phi of the gathering point). */
  pole?: { theta: number; phi: number };
  root?: (theta: number) => number;
  end: (theta: number, c: Ctx) => number;
  locks: number;
  phase?: number;
  tip: { depth: number; shape: number };
  vary?: number;
  offset: (theta: number, t: number, c: Ctx) => number;
  bulge: number;
  /**
   * Lock cross-section exponent (default 0.65). 0.5 gives round "tube"
   * locks meeting in deep V grooves, the lock language of the reference
   * statuette (engine 8).
   */
  profile?: number;
  /** Strength of the fine ripple lines inside a lock (default 1; 0 = smooth locks). */
  ripple?: number;
  /** false: keep this layer out of the reference lock language (cropped textures). */
  lang?: false;
  thickness?: number;
  sweep?: (theta: number, t: number, L: Lock, c: Ctx) => number;
  push?: (theta: number, t: number, L: Lock, c: Ctx, v: number) => number;
  rise?: (theta: number, t: number, L: Lock, c: Ctx, v: number) => number;
  lift?: (theta: number, t: number, L: Lock, c: Ctx, v: number) => number;
  /** Tips sink into the scalp, forming a natural hairline instead of a ledge. */
  hairline?: boolean;
  hang?: boolean;
  /** Carve a centre parting through this layer. */
  offsetPart?: boolean;
  /** Build every lock as its own solid (needed when locks flow independently and overlap). */
  separateLocks?: boolean;
};
const TAU = Math.PI * 2;
const tipShape = (x: number, shape: number) => 1 - Math.abs(x) ** shape;
function buildLayer(layer: Layer, c: Ctx, q: Quality): T.BufferGeometry[] {
  if (layer.separateLocks) {
    // Each lock becomes a non-wrapping patch over its own slice of the layer.
    const full = !layer.span;
    const a0 = layer.span
      ? layer.span[0]
      : -Math.PI + ((layer.phase ?? 0) * TAU) / layer.locks;
    const a1 = layer.span ? layer.span[1] : a0 + TAU;
    const w = (a1 - a0) / layer.locks;
    return Array.from({ length: layer.locks }, (_, k) =>
      buildSheet(
        {
          ...layer,
          span: [
            a0 + k * w - (full ? 0.02 : 0),
            a0 + (k + 1) * w + (full ? 0.02 : 0),
          ],
          locks: 1,
          root: full ? () => 0.06 : layer.root,
          // Keep per-lock identity (seed/index) of the original layer.
          lockOffset: k,
          lockCount: layer.locks,
        } as Layer & { lockOffset: number; lockCount: number },
        c,
        q,
      ),
    );
  }
  return [buildSheet(layer, c, q)];
}
function buildSheet(
  layer: Layer & { lockOffset?: number; lockCount?: number },
  c: Ctx,
  q: Quality,
) {
  const { head, fit } = c;
  const full = !layer.span;
  const perLock = q === "export" ? 10 : 6;
  const nu = layer.locks * perLock;
  const nv = q === "export" ? 56 : 30;
  const a0 = layer.span
    ? layer.span[0]
    : -Math.PI + ((layer.phase ?? 0) * TAU) / layer.locks;
  const a1 = layer.span ? layer.span[1] : a0 + TAU;
  const pole = layer.pole
    ? head.rotated(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          head.dir(layer.pole.theta, layer.pole.phi),
        ),
      )
    : undefined;
  const hang = layer.hang ?? !pole;
  const fringeFloor =
    fit.fringeFloorZ !== undefined ? head.phiAtZ(fit.fringeFloorZ) : undefined;
  // Per-column data: lock membership and the authored tip boundary.
  const columns = Array.from({ length: full ? nu : nu + 1 }, (_, i) => {
    const s = i / nu,
      theta = a0 + s * (a1 - a0),
      pos = Math.min(layer.locks - 1e-6, s * layer.locks),
      k = Math.floor(pos) + (layer.lockOffset ?? 0),
      n = layer.lockCount ?? layer.locks,
      seed = hash(k, layer.name.length + n),
      L: Lock = { k, x: 2 * (pos - Math.floor(pos)) - 1, n, seed };
    const root = full ? 0 : (layer.root?.(theta) ?? 0.15);
    let end =
      layer.end(theta, c) +
      (layer.vary ?? 0) * (seed - 0.5) +
      layer.tip.depth * (tipShape(L.x, layer.tip.shape) - 1);
    if (
      fringeFloor !== undefined &&
      !pole &&
      Math.abs(wrapAngle(theta)) < 1.15 &&
      end < head.departure(theta) + 0.05
    )
      end = Math.min(end, fringeFloor - 0.03 * (1 - Math.abs(L.x)));
    return { theta, L, root, end: Math.max(root + 0.08, end) };
  });
  const scale = head.radii.z / 21;
  const sample = (s: number, v: number) => {
    const col =
      columns[
        Math.min(columns.length - 1, Math.round(s * nu)) % columns.length
      ];
    const { theta, L } = col;
    const t = lerp(col.root, col.end, v);
    const th = theta + (layer.sweep?.(theta, t, L, c) ?? 0);
    let P: T.Vector3,
      N: T.Vector3,
      worldPhi: number,
      hanging = 0;
    if (pole) {
      P = pole.point(th, t);
      N = pole.normal(th, t);
      worldPhi = pole.world(th, t).phi;
    } else {
      const d = head.departure(th);
      worldPhi = Math.min(t, d);
      if (!hang || t <= d) {
        P = head.at(th, t);
        N = head.normal(th, t);
      } else {
        P = head.at(th, d);
        N = head.normal(th, d);
        N.z = Math.min(0, N.z) * 0.3;
        N.normalize();
        hanging = (t - d) * c.R;
        P.z -= hanging;
      }
    }
    // Lock cross-section: rounded crown, grooves where locks meet.
    const fade = full ? smooth(0.08, 0.55, t) : smooth(0, 0.18, v);
    const prof = Math.max(0, 1 - L.x * L.x) ** (layer.profile ?? 0.65);
    let o =
      layer.offset(theta, t, c) * c.volume +
      layer.bulge * scale * fade * (prof - 0.35) +
      (layer.ripple ?? 1) * 0.08 * layer.bulge * Math.cos(3 * Math.PI * L.x) * fade;
    const push = layer.push?.(theta, t, L, c, v) ?? 0;
    const base = o;
    let lift = layer.lift?.(theta, t, L, c, v) ?? 0;
    let rise = layer.rise?.(theta, t, L, c, v) ?? 0;
    o += push;
    if (layer.offsetPart) o += parting(theta, t, 0, 1.4, 1.3);
    const tipZone = smooth(0.8, 1, v);
    if (layer.hairline) o = lerp(o, -0.45, smooth(0.62, 1, v));
    else if (!hanging) o = lerp(o, Math.min(o, 1.15 + lift), tipZone * 0.85);
    if (fit.hat && worldPhi < fit.brimPhi(th) + 0.02) {
      // Compress everything that would be inside the beanie.
      const k =
        1 - smooth(fit.brimPhi(th) - 0.14, fit.brimPhi(th) + 0.02, worldPhi);
      o = lerp(o, Math.min(o, fit.capOffset), k);
      lift *= 1 - k;
      rise *= 1 - k;
    }
    let inner: number;
    const scalp = -0.9 + lift;
    // Engine 8: no free edge or tip thinner than 1.45 design mm (~0.93 mm
    // printed). The old 0.7 / 0.95 mm design minimums left 0.45-0.6 mm
    // edges, below the 0.9 mm print minimum, which a voxel remesh also tears.
    const MIN_T = 1.45;
    if (!hanging)
      // Free fringe tips taper to a sculpted edge resting just off the skin.
      inner = layer.hairline
        ? Math.min(scalp, o - MIN_T)
        : Math.min(lerp(scalp, o - MIN_T, tipZone), o - MIN_T);
    else {
      const th2 = (layer.thickness ?? 2.4) * (1 - 0.62 * tipZone);
      // The inner skin follows a damped copy of waves/curls so tight bends never fold it.
      inner = lerp(scalp, base + 0.5 * push - th2, smooth(0, 4, hanging));
      inner = Math.min(inner, o - MIN_T);
    }
    const outer = P.clone().addScaledVector(N, o),
      innerP = P.clone().addScaledVector(N, inner);
    outer.z += rise;
    innerP.z += rise;
    if (hanging > 0) {
      // Rest on the shoulders: inner and outer move together, so the lock keeps its thickness.
      const d = c.drape(innerP.clone().lerp(outer, 0.15));
      outer.add(d);
      innerP.add(d);
    }
    return { outer, inner: innerP };
  };
  return slab({
    nu,
    nv,
    wrapU: full,
    pole0: full,
    sample,
  });
}
/**
 * Radial envelope of the clothed upper body (top garment, sleeves, collar,
 * hood) around the vertical axis, binned by height and azimuth from the real
 * garment mesh. Hanging hair is pushed out of it so long styles drape over the
 * shoulders instead of cutting into them.
 */
const envelopes = new WeakMap<CharacterConfig, ReturnType<typeof envelopeOf>>();
function envelopeOf(c: CharacterConfig) {
  const f = bodyFrame(c),
    l = f.l;
  const z0 = l.waist + f.hemZ - 1,
    z1 = l.neck + 9,
    STEP = 0.5,
    NZ = Math.ceil((z1 - z0) / STEP) + 1,
    NA = 120;
  const R = new Float32Array(NZ * NA);
  const parts = generateTop(f, "preview");
  const v = new T.Vector3();
  for (const part of parts) {
    const a = part.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      const iz = Math.round((v.z - z0) / STEP);
      if (iz < 0 || iz >= NZ) continue;
      const ang = Math.atan2(v.y, v.x),
        ia = (Math.round(((ang + Math.PI) / TAU) * NA) + NA) % NA,
        r = Math.hypot(v.x, v.y);
      if (r > R[iz * NA + ia]) R[iz * NA + ia] = r;
    }
    part.geometry.dispose();
  }
  // Close sampling gaps (dilate), then add a soft lead-in above every obstacle
  // so strands curve over the shoulder rather than stepping out.
  const dil = new Float32Array(R.length);
  for (let iz = 0; iz < NZ; iz++)
    for (let ia = 0; ia < NA; ia++) {
      let m = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let da = -2; da <= 2; da++) {
          const jz = iz + dz;
          if (jz < 0 || jz >= NZ) continue;
          m = Math.max(m, R[jz * NA + ((ia + da + NA) % NA)]);
        }
      dil[iz * NA + ia] = m;
    }
  const soft = new Float32Array(R.length);
  for (let iz = 0; iz < NZ; iz++)
    for (let ia = 0; ia < NA; ia++) {
      let m = 0;
      for (let k = 0; k <= 10 && iz - k >= 0; k++)
        m = Math.max(m, dil[(iz - k) * NA + ia] - k * STEP * 1.1);
      soft[iz * NA + ia] = m;
    }
  const radius = (x: number, y: number, z: number) => {
    const fz = (z - z0) / STEP;
    if (fz < 0 || fz > NZ - 1) return 0;
    const fa = ((Math.atan2(y, x) + Math.PI) / TAU) * NA;
    const iz = Math.min(NZ - 2, Math.floor(fz)),
      tz = fz - iz,
      ia = Math.floor(fa),
      ta = fa - ia;
    const g = (jz: number, ja: number) =>
      soft[jz * NA + (((ja % NA) + NA) % NA)];
    return (
      (1 - tz) * ((1 - ta) * g(iz, ia) + ta * g(iz, ia + 1)) +
      tz * ((1 - ta) * g(iz + 1, ia) + ta * g(iz + 1, ia + 1))
    );
  };
  return { radius, headZ: l.headZ };
}
function drapeFor(c: CharacterConfig) {
  let env = envelopes.get(c);
  if (!env) envelopes.set(c, (env = envelopeOf(c)));
  const { radius, headZ } = env,
    S = HEAD_SCALE,
    clearance = 0.5;
  return (p: T.Vector3) => {
    // Design space -> world (relative to the body this config builds).
    const x = p.x * S,
      y = p.y * S,
      z = headZ + p.z * S;
    const r = Math.hypot(x, y),
      need = radius(x, y, z) + clearance;
    if (r >= need || r < 1e-6) return new T.Vector3();
    const k = (need - r) / r / S;
    return new T.Vector3(x * k, y * k, 0);
  };
}
/**
 * Engine 8 (kit 1.1): fuller hair. Every layer stands 80 % further off the
 * scalp at the default volume. Compression under headwear (capOffset) and the
 * fringe trim above glasses are absolute, so they are unaffected.
 */
export const HAIR_VOLUME = 1.8;
/**
 * Long Straight was already as full as the reference statuette's own long
 * hair (phase 5): it stays sleeker, which also keeps it distinct from the
 * billowing Long Waves.
 */
const STYLE_VOLUME: Partial<Record<string, number>> = { "long straight": 1.25 };
function ctxFor(p: HairParams): Ctx {
  // Recipes run in head design space (centre at p.z, unscaled); see generateHair.
  const head = headFrame(p.config.head, p.z, 1);
  const R = 19 * (p.config.head.height / 42);
  return {
    head,
    fit: p.fit ?? resolveFit(p.config),
    R,
    drop: (theta, mm) => head.departure(theta) + mm / R,
    volume:
      (0.8 + p.config.hair.volume * 0.1) * (STYLE_VOLUME[p.config.hair.style] ?? HAIR_VOLUME),
    drape: drapeFor(p.config),
  };
}
const A = (theta: number) => Math.abs(wrapAngle(theta));
/** Blend between a front value and a side/back value around the face opening. */
const around = (
  theta: number,
  front: number,
  side: number,
  edge = 0.95,
  soft = 0.18,
) => lerp(front, side, smooth(edge - soft, edge + soft, A(theta)));
/** Curtain flow: strands near the face swing aside before they hang, keeping eyes clear. */
const curtain = (
  theta: number,
  t: number,
  clearTo = 1.08,
  from = 0.55,
  until = 1.45,
  minA = 0,
) => {
  const a = A(theta);
  if (a >= clearTo || a < minA) return 0;
  // Continuous, monotone contraction toward clearTo: strands never cross.
  const target = clearTo + (a - clearTo) * 0.35;
  return (
    Math.sign(wrapAngle(theta) || 1) * (target - a) * smooth(from, until, t)
  );
};
/** A visible parting groove along a meridian. */
const parting = (
  theta: number,
  t: number,
  at: number,
  depth = 0.9,
  reach = 0.95,
) =>
  -depth *
  Math.exp(-((wrapAngle(theta - at) / 0.07) ** 2)) *
  (1 - smooth(reach - 0.3, reach, t));
/**
 * Engine 8: the lock language of the reference statuette, applied to every
 * layer: fewer, wider locks (x0.62), round "tube" cross-sections meeting in
 * deep V grooves (profile 0.5, bulge x1.6), no fine ripple lines inside a
 * lock, and rounder tips. Layers that set their own `profile` are already
 * hand-tuned (Long Straight); `lang: false` opts out (cropped textures).
 */
function referenceLanguage(layer: Layer): Layer {
  if (layer.lang === false || layer.profile !== undefined) return layer;
  // Short caps and pulled-back shells radiate from a pole: deep grooves there
  // read as a pumpkin, so they get a milder version.
  const capped = !!layer.pole || !!layer.hairline;
  return {
    ...layer,
    locks: layer.separateLocks
      ? layer.locks
      : Math.max(2, Math.round(layer.locks * (capped ? 0.8 : 0.62))),
    profile: 0.5,
    ripple: 0,
    bulge: Math.min(2.4, layer.bulge * (capped ? 1.15 : 1.6)),
    // Rounder, shorter points: pointed tips on round locks read as scales.
    tip: { depth: layer.tip.depth * 0.7, shape: Math.max(layer.tip.shape, 2) },
  };
}
function make(p: HairParams, layers: Layer[]) {
  const c = ctxFor(p);
  return layers.map(referenceLanguage).flatMap((layer, i) =>
    buildLayer(layer, c, p.q).map((g, k) =>
      part(
        i === 0 && k === 0
          ? "Sculpted hair silhouette"
          : "Hair " + layer.name + (k ? " " + k : ""),
        "Hair",
        g,
        p.config.hair.color,
      ),
    ),
  );
}
const baseCap = (offset: number, locks = 16): Layer => ({
  name: "close-cropped base",
  end: (th) => hairlinePhi(th) + 0.06,
  locks,
  tip: { depth: 0.07, shape: 1.4 },
  offset: (th, t) => offset * (0.75 + 0.25 * (1 - smooth(0.4, 1.8, t))),
  bulge: 0.45,
  hairline: true,
});
function shortStraight(p: HairParams) {
  return make(p, [
    baseCap(2.2),
    {
      name: "straight fringe",
      span: [-1.2, 1.2],
      root: () => 0.22,
      end: (th) =>
        1.2 + 0.05 * Math.cos(th * 2.4) - 0.1 * smooth(0.8, 1.2, A(th)),
      locks: 7,
      tip: { depth: 0.1, shape: 1.7 },
      vary: 0.04,
      offset: (th, t) => 2.75 - 0.5 * smooth(0.6, 1.2, t),
      bulge: 0.75,
      push: (th, t, L, c, v) => 0.5 * Math.sin(Math.PI * v),
    },
    ...[-1, 1].map((s): Layer => ({
      name: "tidy sideburn " + s,
      span: s < 0 ? [-2.05, -1.05] : [1.05, 2.05],
      root: () => 0.55,
      end: (th) => 1.6 - 0.22 * smooth(1.5, 2.05, A(th)),
      locks: 3,
      tip: { depth: 0.14, shape: 1.3 },
      offset: () => 2.35,
      bulge: 0.6,
      hang: false,
    })),
  ]);
}
function shortMessy(p: HairParams) {
  return make(p, [
    baseCap(2.3, 14),
    {
      name: "tousled crown tufts",
      separateLocks: true,
      end: (th) => around(th, 1.1, 1.38) + 0.12 * Math.sin(th * 3),
      locks: 9,
      phase: 0.3,
      tip: { depth: 0.34, shape: 1.05 },
      vary: 0.22,
      offset: (th, t) => 3.4 - 0.9 * smooth(0.6, 1.4, t),
      bulge: 1.15,
      sweep: (th, t, L) => (L.seed - 0.5) * 0.55 * smooth(0.3, 1.2, t),
      lift: (th, t, L, c, v) => (0.6 + 1.6 * L.seed) * smooth(0.55, 1, v),
      push: (th, t, L, c, v) => (0.8 + 1.4 * L.seed) * smooth(0.5, 1, v),
      rise: (th, t, L, c, v) => (L.k % 2 ? 1.6 : 0.5) * smooth(0.7, 1, v),
    },
    {
      name: "piecey fringe",
      separateLocks: true,
      span: [-1.15, 1.15],
      root: () => 0.3,
      end: (th) => 1.24 + 0.06 * Math.sin(th * 5),
      locks: 6,
      tip: { depth: 0.24, shape: 1.0 },
      vary: 0.16,
      offset: () => 3.1,
      bulge: 0.95,
      sweep: (th, t, L) => (L.k % 2 ? 0.14 : -0.1) * smooth(0.5, 1.2, t),
      lift: (th, t, L, c, v) => 0.5 * smooth(0.6, 1, v) * L.seed,
    },
  ]);
}
function softWaves(p: HairParams) {
  const partAt = 0.42;
  const wave = (th: number, t: number, c: Ctx) => {
    const d = Math.max(0, t - c.head.departure(th)) * c.R;
    return { d, w: Math.sin((d / 11) * TAU + 0.6), on: smooth(1, 6, d) };
  };
  return make(p, [
    {
      name: "wavy shell",
      end: (th, c) =>
        around(
          th,
          1.24 + 0.1 * smooth(-0.6, 0.6, -wrapAngle(th)),
          c.drop(th, 22),
          0.88,
          0.16,
        ),
      locks: 14,
      phase: 0.5,
      tip: { depth: 0.24, shape: 1.3 },
      vary: 0.08,
      offset: (th, t) => 2.7 + parting(th, t, partAt, 1.2),
      bulge: 1.05,
      thickness: 2.6,
      sweep: (th, t, L, c) => {
        // Side-swept fringe away from the part, then the hanging waves sway.
        const a = wrapAngle(th);
        // Bangs sweep away from the part; longer side hair swings clear of the face.
        const swept =
          (a < partAt ? -0.3 : 0.16) *
          (1 - smooth(0.45, 1.35, A(th))) *
          smooth(0.3, 1.25, t);
        const { w, on } = wave(th, t, c);
        // Compose monotone maps (sweep, then curtain) so strands never cross.
        return (
          swept + curtain(th + swept, t, 1.2, 0.75, 1.5, 0.8) + 0.07 * w * on
        );
      },
      push: (th, t, L, c, v) => {
        const { w, on } = wave(th, t, c);
        return 1.15 * w * on + 2.1 * smooth(0.82, 1, v) * on;
      },
      rise: (th, t, L, c, v) => 1.2 * smooth(0.88, 1, v) * wave(th, t, c).on,
    },
    ...[-1, 1].map((s): Layer => ({
      name: "wavy face frame " + s,
      span: s < 0 ? [-1.42, -1.13] : [1.13, 1.42],
      root: () => 0.5,
      end: (th, c) => c.drop(th, 18),
      locks: 2,
      tip: { depth: 0.25, shape: 1.2 },
      // Rides parallel to the shell (same wave) with a clear gap, so the two
      // sheets never graze each other.
      offset: () => 4.4,
      bulge: 0.8,
      thickness: 2.8,
      sweep: (th, t, L, c) => 0.07 * wave(th, t, c).w * wave(th, t, c).on,
      push: (th, t, L, c, v) => {
        const { w, on } = wave(th, t, c);
        return 1.15 * w * on + 1.6 * smooth(0.8, 1, v) * on;
      },
    })),
  ]);
}
function sideParted(p: HairParams) {
  const partAt = 0.62;
  return make(p, [
    {
      ...baseCap(2.3, 14),
      offset: (th, t) =>
        2.3 * (0.8 + 0.2 * (1 - smooth(0.4, 1.8, t))) +
        parting(th, t, partAt, 1.1, 1.1),
    },
    {
      name: "swept side fringe",
      span: [-1.35, partAt - 0.05],
      root: (th) => 0.16 + 0.1 * smooth(-1.3, 0.5, -th),
      end: (th) => lerp(1.1, 1.5, smooth(-0.4, 1.3, -th)),
      locks: 5,
      tip: { depth: 0.26, shape: 1.15 },
      vary: 0.05,
      // A lifted quiff rising off the part, sweeping down to the far temple.
      offset: (th, t) =>
        2.9 +
        // Engine 8: a fuller quiff keeps the silhouette distinct from Short
        // Straight now that both have round, blunter locks.
        5.4 * Math.exp(-(((t - 0.45) / 0.34) ** 2)) * smooth(-1.0, 0.5, th),
      bulge: 1.05,
      sweep: (th, t) => -0.62 * smooth(0.25, 1.25, t),
      push: (th, t, L, c, v) => 0.8 * Math.sin(Math.PI * v),
    },
    {
      name: "tucked short side",
      span: [partAt + 0.05, 1.9],
      root: () => 0.3,
      end: () => 1.42,
      locks: 4,
      tip: { depth: 0.12, shape: 1.4 },
      offset: () => 2.6,
      bulge: 0.7,
      hang: false,
      sweep: (th, t) => 0.18 * smooth(0.4, 1.3, t),
    },
  ]);
}
function curly(p: HairParams) {
  const coil = (th: number, t: number, L: Lock, c: Ctx) => {
    const s = t * c.R,
      phase = (L.k % 2) * Math.PI + L.seed;
    const bump = (0.5 + 0.5 * Math.cos((s / 4.6) * TAU + phase)) ** 1.6;
    return bump * (1 - L.x * L.x) ** 0.8 * smooth(0.12, 0.45, t);
  };
  return make(p, [
    {
      name: "curl cloud",
      end: (th, c) => around(th, 1.12, c.drop(th, 9), 0.85, 0.25),
      locks: 18,
      phase: 0.5,
      tip: { depth: 0.12, shape: 2.2 },
      vary: 0.1,
      offset: (th, t) => 3.8 + 1.4 * smooth(0.7, 1.9, t),
      bulge: 1.5,
      thickness: 4.2,
      sweep: (th, t) => curtain(th, t, 1.05, 0.9, 1.55),
      push: (th, t, L, c, v) =>
        1.9 * coil(th, t, L, c) +
        1.2 * smooth(0.85, 1, v) * smooth(1.6, 2.2, t),
    },
    {
      name: "curly fringe",
      span: [-1.05, 1.05],
      root: () => 0.35,
      end: (th) => 1.2 + 0.05 * Math.cos(th * 6),
      locks: 6,
      tip: { depth: 0.12, shape: 2.4 },
      offset: () => 4.7,
      bulge: 1.4,
      push: (th, t, L, c, v) =>
        1.6 * coil(th, t + 0.4, L, c) + 0.6 * smooth(0.75, 1, v),
      rise: (th, t, L, c, v) => 1.1 * smooth(0.82, 1, v),
    },
  ]);
}
function bob(p: HairParams) {
  return make(p, [
    {
      name: "bob shell",
      end: (th, c) =>
        around(
          th,
          1.22 + 0.02 * Math.cos(th * 9),
          c.drop(th, 17 - 3 * smooth(1.6, 3.1, A(th))),
          0.98,
          0.07,
        ),
      locks: 22,
      tip: { depth: 0.035, shape: 5 },
      offset: (th, t, c) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return (
          2.6 +
          1.6 * Math.sin(Math.PI * clamp(d / 18)) * smooth(0, 3, d) +
          0.6 * smooth(0.6, 1.6, t)
        );
      },
      bulge: 0.4,
      thickness: 3.2,
      sweep: (th, t) =>
        0.08 *
        Math.sign(wrapAngle(th)) *
        smooth(0.98, 1.1, A(th)) *
        smooth(0.8, 1.6, t),
      push: (th, t, L, c, v) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return -2.6 * smooth(0.72, 1, v) * smooth(4, 10, d);
      },
      rise: (th, t, L, c, v) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return 1.4 * smooth(0.86, 1, v) * smooth(4, 10, d);
      },
    },
  ]);
}
function longStraight(p: HairParams) {
  return make(p, [
    {
      name: "long straight shell",
      end: (th, c) =>
        around(
          th,
          1.38,
          // Rests on the shoulders at the sides, longer down the back.
          c.drop(th, 31 + 6 * smooth(1.7, 2.8, A(th))),
          0.6,
          0.12,
        ),
      // Engine 8, reference lock language: ten big round locks with deep
      // grooves, more volume, blunt ends turned under (was: 16 thin locks,
      // pointed zigzag tips, sleek lengths pulled in).
      locks: 10,
      tip: { depth: 0.1, shape: 2 },
      vary: 0.09,
      offset: (th, t, c) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return (
          2.9 +
          parting(th, t, 0, 1.1, 0.75) +
          0.5 * smooth(1.2, 2, t) +
          0.7 * smooth(2, 12, d)
        );
      },
      bulge: 2.4,
      profile: 0.5,
      ripple: 0,
      thickness: 2.8,
      // A gentle S below the head. It must vary smoothly with the azimuth:
      // alternating it per lock made neighbouring columns cross at every
      // lock boundary, folding the sheet (the remesh turned the folds into
      // lace).
      sweep: (th, t, L, c) =>
        curtain(th, t, 1.06, 0.45, 1.42) +
        0.05 *
          Math.sin(th * 5) *
          Math.sin(Math.max(0, t - c.head.departure(th)) * 2.2) *
          smooth(1.2, 1.8, t),
      push: (th, t, L, c, v) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return -1.4 * smooth(0.8, 1, v) * smooth(4, 10, d);
      },
      rise: (th, t, L, c, v) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return 1.0 * smooth(0.88, 1, v) * smooth(4, 10, d);
      },
    },
    {
      name: "curtain bangs",
      span: [-1.0, 1.0],
      root: () => 0.3,
      // Longer at the temples: the swoop ends beside the eyes, not above them.
      end: (th) => 1.32 + 0.32 * smooth(0.1, 0.9, A(th)),
      // Two big swooping locks per side (was six thin ones), each ending in
      // a rounded point at the temple instead of a straight-cut band.
      locks: 4,
      tip: { depth: 0.26, shape: 1.6 },
      offset: () => 3.4,
      bulge: 2.0,
      profile: 0.5,
      ripple: 0,
      sweep: (th, t) =>
        Math.sign(wrapAngle(th) || 1) *
        0.8 *
        smooth(0.3, 1.25, t) *
        smooth(0, 0.25, A(th)),
      offsetPart: true,
    } as Layer,
    ...[-1, 1].map((s): Layer => ({
      name: "long face frame " + s,
      span: s < 0 ? [-1.25, -0.95] : [0.95, 1.25],
      root: () => 0.6,
      end: (th, c) => c.drop(th, 27),
      locks: 2,
      tip: { depth: 0.08, shape: 2.5 },
      offset: () => 3.4,
      bulge: 1.4,
      profile: 0.5,
      ripple: 0,
      thickness: 2.4,
      sweep: (th, t) => s * 0.06 * smooth(0.8, 1.5, t),
      push: (th, t, L, c, v) => -1.4 * smooth(0.8, 1, v),
    })),
  ]);
}
function ponytail(p: HairParams) {
  const c0 = ctxFor(p);
  const lowered = c0.fit.lowPonytail;
  const tiePhi = lowered ? 2.02 : 1.62;
  const parts = make(p, [
    {
      name: "pulled-back shell",
      pole: { theta: Math.PI, phi: tiePhi },
      end: (th, c) => {
        // March outward from the tie until the strand reaches the hairline.
        const rot = c.head.rotated(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 0, 1),
            c.head.dir(Math.PI, tiePhi),
          ),
        );
        let t = 0.05;
        while (t < 3) {
          const w = rot.world(th, t);
          if (w.phi > hairlinePhi(w.theta) + 0.05) break;
          t += 0.02;
        }
        return t;
      },
      locks: 16,
      tip: { depth: 0.05, shape: 1.4 },
      offset: (th, t) => 1.5 + 1.6 * Math.exp(-t / 0.22),
      bulge: 0.55,
      hairline: true,
    },
    {
      name: "side-swept bangs",
      span: [-1.1, 0.9],
      root: () => 0.42,
      end: (th) => 1.2 + 0.08 * smooth(-0.5, 0.9, th),
      locks: 5,
      tip: { depth: 0.22, shape: 1.2 },
      offset: () => 2.3,
      bulge: 0.8,
      sweep: (th, t) => -0.45 * smooth(0.5, 1.2, t),
      push: (th, t, L, c, v) => 0.4 * Math.sin(Math.PI * v),
    },
    ...[-1, 1].map((s): Layer => ({
      name: "loose face wisp " + s,
      span: s < 0 ? [-1.12, -0.96] : [0.96, 1.12],
      root: () => 0.85,
      end: (th, c) => c.drop(th, 7),
      locks: 1,
      tip: { depth: 0.2, shape: 1.1 },
      offset: () => 1.9,
      bulge: 0.6,
      thickness: 1.6,
      push: (th, t, L, c, v) => 0.5 * Math.sin(Math.PI * v),
    })),
  ]);
  // The gathered tail: a swept volume with lock grooves that split at the tip.
  const h = c0.head,
    n = h.normal(Math.PI, tiePhi),
    base = h.at(Math.PI, tiePhi);
  const s = p.config.head.height / 42;
  const pts = [
    base.clone().addScaledVector(n, -1.5),
    base
      .clone()
      .addScaledVector(n, 2.6)
      .add(new T.Vector3(0, 0, 1.4 * s)),
    base
      .clone()
      .addScaledVector(n, 7.5)
      .add(new T.Vector3(0, 1.5, -3 * s)),
    base
      .clone()
      .addScaledVector(n, 9)
      .add(new T.Vector3(0.8, 1, -12 * s)),
    base
      .clone()
      .addScaledVector(n, 7.2)
      .add(new T.Vector3(1.8, -0.5, -21 * s)),
    base
      .clone()
      .addScaledVector(n, 8.6)
      .add(new T.Vector3(1.2, 0.5, -29 * s)),
  ];
  const tail = tube(pts, {
    sides: p.q === "export" ? 40 : 24,
    steps: p.q === "export" ? 60 : 32,
    up: new T.Vector3(1, 0, 0),
    radius: (t, a) => {
      const r =
        s *
        (t < 0.1
          ? lerp(3.2, 3.9, t / 0.1)
          : lerp(3.9, 5.6, smooth(0.1, 0.32, t)) *
            // Engine 8: a fuller tail ending in a rounded tip (was 22 %).
            (1 - 0.55 * smooth(0.35, 1, t) ** 1.3));
      // Three big locks with deep grooves (was five shallow ones).
      const locks = 0.17 * Math.cos(3 * a + t * 4) * smooth(0.12, 0.3, t);
      const split =
        0.14 * Math.max(0, Math.cos(3 * a + t * 4)) * smooth(0.65, 1, t);
      return r * (1 + locks + split);
    },
    roundStart: 0.04,
    roundEnd: 0.26,
  });
  parts.push(part("Hair gathered ponytail", "Hair", tail, p.config.hair.color));
  const tieCurve = new T.CatmullRomCurve3(pts);
  const tieAt = tieCurve.getPointAt(0.08),
    tieDir = tieCurve.getTangentAt(0.08);
  const tie = new T.TorusGeometry(3.6 * s, 1.0 * s, 12, 40);
  tie.lookAt(tieDir);
  tie.translate(tieAt.x, tieAt.y, tieAt.z);
  parts.push({
    ...part("Hair tie", "Hair", tie, "#c06c5c"),
    materialSlot: "trim",
  });
  return parts;
}
function layeredMedium(p: HairParams) {
  const tier = (
    name: string,
    off: number,
    end: (th: number, c: Ctx) => number,
    locks: number,
    phase: number,
    flick: number,
  ): Layer => ({
    name,
    separateLocks: true,
    end,
    locks,
    phase,
    tip: { depth: 0.3, shape: 1.2 },
    vary: 0.2,
    offset: (th, t) => off + parting(th, t, -0.3, 0.8, 0.8),
    bulge: 1.05,
    thickness: 2.3,
    sweep: (th, t, L) =>
      curtain(th, t, 1.05, 0.55, 1.42) +
      (L.seed - 0.5) * 0.12 * smooth(1, 2, t),
    push: (th, t, L, c, v) => flick * smooth(0.6, 1, v) * (0.7 + 0.6 * L.seed),
    rise: (th, t, L, c, v) => 0.6 * flick * smooth(0.8, 1, v),
  });
  return make(p, [
    tier(
      "lower tier",
      1.9,
      (th, c) => around(th, 1.3, c.drop(th, 21), 0.75),
      14,
      0.25,
      1.6,
    ),
    tier(
      "middle tier",
      2.8,
      (th, c) => around(th, 1.3, c.drop(th, 9), 0.85),
      13,
      0.5,
      1.9,
    ),
    tier(
      "top tier",
      3.7,
      (th, c) => around(th, 1.27, c.head.departure(th) - 0.12, 0.95),
      12,
      0,
      1.7,
    ),
    {
      name: "wispy fringe",
      separateLocks: true,
      span: [-1.1, 1.1],
      root: () => 0.3,
      end: (th) => 1.27 + 0.05 * Math.sin(th * 4),
      locks: 7,
      tip: { depth: 0.26, shape: 1.0 },
      vary: 0.1,
      offset: () => 4.1,
      bulge: 0.9,
      sweep: (th, t, L) => (L.seed - 0.5) * 0.18 * smooth(0.6, 1.2, t),
      lift: (th, t, L, c, v) => 0.3 * smooth(0.7, 1, v),
    },
  ]);
}
// ---- Engine 6 library additions ---------------------------------------------------
/** A shell pulled toward a gathering point; each strand ends at the natural hairline. */
function pulledShell(
  name: string,
  pole: { theta: number; phi: number },
  extra: Partial<Layer> = {},
): Layer {
  return {
    name,
    pole,
    end: (th, c) => {
      const rot = c.head.rotated(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          c.head.dir(pole.theta, pole.phi),
        ),
      );
      let t = 0.05;
      while (t < 3) {
        const w = rot.world(th, t);
        if (w.phi > hairlinePhi(w.theta) + 0.05) break;
        t += 0.02;
      }
      return t;
    },
    locks: 16,
    tip: { depth: 0.05, shape: 1.4 },
    offset: (th, t) => 1.5 + 1.4 * Math.exp(-t / 0.22),
    bulge: 0.55,
    hairline: true,
    ...extra,
  };
}
/** A round twisted bun seated on the scalp at (theta, phi). */
function bun(
  c: Ctx,
  theta: number,
  phi: number,
  r: number,
  q: Quality,
  twist = 0,
) {
  const n = c.head.normal(theta, phi),
    center = c.head.at(theta, phi).addScaledVector(n, r * 0.62);
  return tube(
    [
      center.clone().addScaledVector(n, -r),
      center,
      center.clone().addScaledVector(n, r),
    ],
    {
      sides: q === "export" ? 40 : 24,
      steps: q === "export" ? 36 : 20,
      up: new T.Vector3(0, 0, 1),
      // Spiral grooves of hair wound around the bun.
      radius: (t, a) =>
        r *
        (1 +
          0.07 * Math.cos(3 * a + t * TAU * 1.4 + twist) -
          0.04 * Math.cos(6 * a - t * 9)),
      roundStart: 0.5,
      roundEnd: 0.5,
    },
  );
}
/** Scrunchie ring around a bun or tail base. */
function scrunchie(at: T.Vector3, dir: T.Vector3, r: number, s: number) {
  const g = new T.TorusGeometry(r, 0.95 * s, 12, 40);
  g.lookAt(dir);
  g.translate(at.x, at.y, at.z);
  return g;
}
/**
 * Hanging control points pushed clear of the clothed shoulders: each point is
 * draped as if its inner surface (radius r toward the body axis) must clear.
 */
function drapePath(c: Ctx, pts: T.Vector3[], r: number) {
  return pts.map((p, i) => {
    if (i < 2) return p;
    const radial = new T.Vector3(p.x, p.y, 0);
    const inner =
      radial.lengthSq() > 1e-6
        ? p.clone().addScaledVector(radial.normalize(), -r)
        : p.clone();
    return p.clone().add(c.drape(inner));
  });
}
const centreBangs = (offset = 2.6, end = 1.18): Layer => ({
  name: "soft bangs",
  span: [-1.1, 1.1],
  root: () => 0.32,
  end: (th) => end + 0.05 * Math.cos(th * 5) - 0.08 * smooth(0.7, 1.1, A(th)),
  locks: 7,
  tip: { depth: 0.14, shape: 1.5 },
  vary: 0.04,
  offset: () => offset,
  bulge: 0.8,
  push: (th, t, L, c, v) => 0.45 * Math.sin(Math.PI * v),
});
function buzzCut(p: HairParams) {
  return make(p, [
    {
      ...baseCap(1.0, 26),
      lang: false,
      name: "buzzed crop",
      end: (th) =>
        hairlinePhi(th) +
        0.04 -
        0.14 * Math.exp(-(((A(th) - 1.35) / 0.25) ** 2)),
      tip: { depth: 0.03, shape: 1.6 },
      bulge: 0.16,
      offset: (th, t) => 1.0 + 0.15 * (1 - smooth(0.3, 1.6, t)),
    },
  ]);
}
function undercut(p: HairParams) {
  return make(p, [
    {
      ...baseCap(0.7, 26),
      lang: false,
      name: "clipped sides",
      end: (th) =>
        hairlinePhi(th) +
        0.04 -
        0.14 * Math.exp(-(((A(th) - 1.35) / 0.25) ** 2)),
      tip: { depth: 0.03, shape: 1.6 },
      bulge: 0.14,
    },
    {
      name: "swept-back top",
      end: (th) =>
        0.84 + 0.24 * smooth(0.3, 1.4, A(th)) + 0.3 * smooth(1.7, 2.9, A(th)),
      locks: 13,
      phase: 0.5,
      tip: { depth: 0.05, shape: 2 },
      vary: 0.05,
      offset: (th, t) =>
        3.6 +
        4.2 *
          Math.exp(-((A(th) / 0.9) ** 2)) *
          Math.exp(-(((t - 0.5) / 0.36) ** 2)),
      bulge: 1.0,
      // Strands comb back from the forehead: a slight twist toward the crown.
      sweep: (th, t) => 0.12 * Math.sin(th) * smooth(0.3, 0.9, t),
      rise: (th, t, L, c, v) =>
        1.6 * smooth(0.7, 1, v) * (1 - smooth(0.4, 1.2, A(th))),
    },
  ]);
}
function afro(p: HairParams) {
  const coil = (t: number, L: Lock, c: Ctx) =>
    (0.5 + 0.5 * Math.cos(((t * c.R) / 3.1) * TAU + L.seed * 6)) *
    (1 - L.x * L.x) ** 0.7;
  return make(p, [
    {
      name: "coily cloud",
      end: (th) => hairlinePhi(th) + 0.04,
      locks: 22,
      phase: 0.5,
      tip: { depth: 0.05, shape: 2 },
      vary: 0.04,
      hang: false,
      offset: (th, t) =>
        7.0 -
        1.4 * smooth(1.0, 2.3, t) -
        2.6 * (1 - smooth(0.5, 1.3, A(th))) * smooth(0.25, 0.75, t),
      bulge: 1.5,
      push: (th, t, L, c, v) => 0.85 * coil(t, L, c) * smooth(0.1, 0.4, t),
    },
  ]);
}
function topBun(p: HairParams) {
  const c0 = ctxFor(p);
  const low = c0.fit.lowTies;
  const pole = { theta: Math.PI, phi: low ? 2.02 : 0.42 };
  const parts = make(p, [
    pulledShell("pulled-up shell", pole),
    ...[-1, 1].map((s): Layer => ({
      name: "loose temple wisp " + s,
      span: s < 0 ? [-1.12, -0.96] : [0.96, 1.12],
      root: () => 0.85,
      end: (th, c) => c.drop(th, 6),
      locks: 1,
      tip: { depth: 0.2, shape: 1.1 },
      offset: () => 1.9,
      bulge: 0.6,
      thickness: 1.6,
      push: (th, t, L, c, v) => 0.5 * Math.sin(Math.PI * v),
    })),
  ]);
  const s = p.config.head.height / 42,
    r = (low ? 5.4 : 6.6) * s;
  parts.push(
    part("Hair top bun", "Hair", bun(c0, pole.theta, pole.phi, r, p.q), p.config.hair.color),
  );
  const n = c0.head.normal(pole.theta, pole.phi);
  parts.push({
    ...part(
      "Hair tie",
      "Hair",
      scrunchie(c0.head.at(pole.theta, pole.phi).addScaledVector(n, 0.4), n, r * 0.62, s),
      "#c06c5c",
    ),
    materialSlot: "trim",
  });
  return parts;
}
function spaceBuns(p: HairParams) {
  const c0 = ctxFor(p);
  const low = c0.fit.lowTies;
  const parts = make(p, [
    {
      ...baseCap(2.0, 16),
      name: "parted base",
      offset: (th, t) =>
        2.0 * (0.8 + 0.2 * (1 - smooth(0.4, 1.8, t))) + parting(th, t, 0, 0.9, 0.9),
    },
    centreBangs(2.7, 1.16),
  ]);
  const s = p.config.head.height / 42,
    r = (low ? 5.0 : 6.2) * s;
  for (const side of [-1, 1]) {
    const theta = side * (low ? 2.25 : 1.0),
      phi = low ? 1.95 : 0.62;
    parts.push(
      part(
        "Hair space bun " + side,
        "Hair",
        bun(c0, theta, phi, r, p.q, side),
        p.config.hair.color,
      ),
    );
  }
  return parts;
}
function twinTails(p: HairParams) {
  const c0 = ctxFor(p);
  const low = c0.fit.lowTies;
  const parts = make(p, [
    {
      ...baseCap(2.0, 16),
      name: "parted base",
      offset: (th, t) =>
        2.0 * (0.8 + 0.2 * (1 - smooth(0.4, 1.8, t))) + parting(th, t, 0, 0.9, 0.9),
    },
    centreBangs(2.7, 1.2),
  ]);
  const s = p.config.head.height / 42,
    h = c0.head;
  for (const side of [-1, 1]) {
    const theta = side * 1.78,
      phi = low ? 1.78 : 1.18;
    const n = h.normal(theta, phi),
      base = h.at(theta, phi);
    const out = new T.Vector3(side, 0, 0);
    const raw = [
      base.clone().addScaledVector(n, -1.5),
      base.clone().addScaledVector(n, 2.4).add(new T.Vector3(0, 0.4, 0.8 * s)),
      base.clone().addScaledVector(n, 5.5).addScaledVector(out, 2).add(new T.Vector3(0, 1, -3 * s)),
      base.clone().addScaledVector(out, 8).add(new T.Vector3(0, 1.4, -12 * s)),
      base.clone().addScaledVector(out, 7.2).add(new T.Vector3(0, 1, -22 * s)),
      base.clone().addScaledVector(out, 8.4).add(new T.Vector3(0, 0.2, -31 * s)),
    ];
    const pts = drapePath(c0, raw, 3.6 * s);
    const tail = tube(pts, {
      sides: p.q === "export" ? 36 : 22,
      steps: p.q === "export" ? 56 : 30,
      up: new T.Vector3(0, -1, 0),
      radius: (t, a) => {
        const r =
          s *
          (t < 0.1
            ? lerp(2.6, 3.2, t / 0.1)
            : lerp(3.2, 4.4, smooth(0.1, 0.3, t)) *
              // Engine 8: fuller tails with rounded tips (was 25 %).
              (1 - 0.55 * smooth(0.35, 1, t) ** 1.3));
        const locks = 0.17 * Math.cos(3 * a + t * 5) * smooth(0.12, 0.3, t);
        const split =
          0.14 * Math.max(0, Math.cos(3 * a + t * 5)) * smooth(0.65, 1, t);
        return r * (1 + locks + split);
      },
      roundStart: 0.04,
      roundEnd: 0.26,
    });
    parts.push(part("Hair twin tail " + side, "Hair", tail, p.config.hair.color));
    const curve = new T.CatmullRomCurve3(pts);
    parts.push({
      ...part(
        "Hair tie " + side,
        "Hair",
        scrunchie(curve.getPointAt(0.07), curve.getTangentAt(0.07), 2.9 * s, s),
        "#c06c5c",
      ),
      materialSlot: "trim",
    });
  }
  return parts;
}
function twoBraids(p: HairParams) {
  const c0 = ctxFor(p);
  const parts = make(p, [
    {
      ...baseCap(1.9, 16),
      name: "parted base",
      offset: (th, t) =>
        1.9 * (0.8 + 0.2 * (1 - smooth(0.4, 1.8, t))) + parting(th, t, 0, 0.9, 1.6),
    },
    {
      name: "curtain bangs",
      span: [-1.0, 1.0],
      root: () => 0.3,
      end: (th) => 1.26 + 0.12 * smooth(0.1, 0.9, A(th)),
      locks: 6,
      tip: { depth: 0.2, shape: 1.15 },
      offset: () => 2.7,
      bulge: 0.85,
      sweep: (th, t) =>
        Math.sign(wrapAngle(th) || 1) *
        0.42 *
        smooth(0.45, 1.3, t) *
        smooth(0, 0.25, A(th)),
      offsetPart: true,
    } as Layer,
  ]);
  const s = p.config.head.height / 42,
    h = c0.head,
    N = 7;
  for (const side of [-1, 1]) {
    const theta = side * 2.0,
      phi = 1.92;
    const n = h.normal(theta, phi),
      base = h.at(theta, phi);
    // Behind the ear, under the jaw, then forward over the front of the shoulder.
    const raw = [
      base.clone().addScaledVector(n, -1.4),
      base.clone().addScaledVector(n, 2.0).add(new T.Vector3(0, -0.6, -1 * s)),
      new T.Vector3(side * 19.5, 2, -16 * s),
      new T.Vector3(side * 16, -6, -27 * s),
      new T.Vector3(side * 14.2, -9, -37 * s),
      new T.Vector3(side * 13.6, -9.5, -44 * s),
    ];
    const rb = 2.7 * s;
    const pts = drapePath(c0, raw, rb);
    const braid = tube(pts, {
      sides: p.q === "export" ? 36 : 22,
      steps: p.q === "export" ? 96 : 56,
      up: new T.Vector3(side, 0, 0),
      radius: (t, a) => {
        if (t > 0.86)
          // The loose tuft below the tie.
          return rb * (0.95 + 0.25 * smooth(0.88, 0.95, t)) * (1 + 0.1 * Math.cos(6 * a));
        // Alternating plait lobes, blended so the surface stays continuous.
        const w = 0.5 + 0.5 * Math.tanh(3 * Math.cos(a)),
          k = Math.PI * N * smooth(0.04, 0.84, t);
        const lobe =
          w * Math.abs(Math.sin(k)) + (1 - w) * Math.abs(Math.cos(k));
        const taper = lerp(1, 0.78, smooth(0.1, 0.84, t));
        return rb * taper * (0.78 + 0.3 * lobe) * (t < 0.05 ? lerp(0.85, 1, t / 0.05) : 1);
      },
      roundStart: 0.03,
      roundEnd: 0.08,
    });
    parts.push(part("Hair braid " + side, "Hair", braid, p.config.hair.color));
    const curve = new T.CatmullRomCurve3(pts);
    parts.push({
      ...part(
        "Braid tie " + side,
        "Hair",
        scrunchie(curve.getPointAt(0.86), curve.getTangentAt(0.86), rb * 0.8, s * 0.7),
        "#c06c5c",
      ),
      materialSlot: "trim",
    });
  }
  return parts;
}
function wolfCut(p: HairParams) {
  const shag = (
    name: string,
    off: number,
    end: (th: number, c: Ctx) => number,
    locks: number,
    phase: number,
    flick: number,
  ): Layer => ({
    name,
    separateLocks: true,
    end,
    locks,
    phase,
    tip: { depth: 0.34, shape: 1.05 },
    vary: 0.22,
    offset: (th, t) => off,
    bulge: 1.1,
    thickness: 2.2,
    sweep: (th, t, L) =>
      curtain(th, t, 1.05, 0.55, 1.42) +
      (L.seed - 0.5) * 0.2 * smooth(0.8, 1.8, t),
    push: (th, t, L, c, v) => flick * smooth(0.55, 1, v) * (0.6 + 0.8 * L.seed),
    rise: (th, t, L, c, v) => 0.7 * flick * smooth(0.8, 1, v),
  });
  return make(p, [
    shag(
      "shaggy nape",
      1.9,
      (th, c) => around(th, 1.3, c.drop(th, 3 + 14 * smooth(1.5, 2.7, A(th))), 0.8),
      14,
      0.3,
      1.7,
    ),
    shag(
      "choppy crown",
      4.3,
      (th, c) => around(th, 1.24, c.head.departure(th) - 0.3, 0.95),
      11,
      0,
      2.2,
    ),
    {
      name: "curtain bangs",
      separateLocks: true,
      span: [-1.05, 1.05],
      root: () => 0.3,
      end: (th) => 1.28 + 0.1 * smooth(0.1, 0.9, A(th)),
      locks: 6,
      tip: { depth: 0.26, shape: 1.0 },
      vary: 0.08,
      offset: () => 4.9,
      bulge: 0.9,
      sweep: (th, t) =>
        Math.sign(wrapAngle(th) || 1) *
        0.4 *
        smooth(0.45, 1.3, t) *
        smooth(0, 0.25, A(th)),
      lift: (th, t, L, c, v) => 0.3 * smooth(0.7, 1, v),
    },
  ]);
}
function longWavy(p: HairParams) {
  const wave = (th: number, t: number, c: Ctx) => {
    const d = Math.max(0, t - c.head.departure(th)) * c.R;
    return { d, w: Math.sin((d / 12.5) * TAU + 0.4), on: smooth(2, 8, d) };
  };
  return make(p, [
    {
      name: "long wavy shell",
      end: (th, c) =>
        around(th, 1.36, c.drop(th, 33 + 6 * smooth(1.7, 2.8, A(th))), 0.6, 0.12),
      locks: 16,
      phase: 0.5,
      tip: { depth: 0.3, shape: 1.2 },
      vary: 0.1,
      // Fuller than Long Straight: the waves billow out toward the ends.
      offset: (th, t, c) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return 3.0 + 2.4 * smooth(4, 26, d) + parting(th, t, 0, 1.1, 0.75);
      },
      bulge: 1.1,
      thickness: 2.8,
      sweep: (th, t, L, c) => {
        const { w, on } = wave(th, t, c);
        return curtain(th, t, 1.08, 0.45, 1.42) + 0.06 * w * on;
      },
      push: (th, t, L, c, v) => {
        const { w, on } = wave(th, t, c);
        return 1.8 * w * on + 1.2 * smooth(0.85, 1, v) * on * L.seed;
      },
      rise: (th, t, L, c, v) => 0.8 * smooth(0.9, 1, v) * wave(th, t, c).on,
    },
    {
      name: "centre-parted bangs",
      span: [-1.0, 1.0],
      root: () => 0.3,
      end: (th) => 1.3 + 0.12 * smooth(0.1, 0.9, A(th)),
      locks: 6,
      tip: { depth: 0.2, shape: 1.15 },
      offset: () => 3.1,
      bulge: 0.9,
      sweep: (th, t) =>
        Math.sign(wrapAngle(th) || 1) *
        0.45 *
        smooth(0.45, 1.3, t) *
        smooth(0, 0.25, A(th)),
      offsetPart: true,
    } as Layer,
  ]);
}
// ---- Engine 8 catalog expansion: six more hairstyles -------------------------
function pixie(p: HairParams) {
  return make(p, [
    {
      ...baseCap(2.1, 14),
      // Tapered nape and sides, a little height on top.
      offset: (th, t) =>
        2.1 * (0.7 + 0.3 * (1 - smooth(0.4, 1.8, t))) +
        1.1 * Math.exp(-(((t - 0.35) / 0.4) ** 2)) * (1 - smooth(1.6, 2.6, A(th))),
    },
    {
      name: "long swept pixie fringe",
      span: [-1.3, 1.0],
      root: (th) => 0.18 + 0.12 * smooth(-1.3, 0.6, -th),
      // Longer only beyond the eye, down the temple on the swept side.
      end: (th) => lerp(1.12, 1.5, smooth(-0.9, -1.3, th)),
      locks: 9,
      tip: { depth: 0.22, shape: 1.1 },
      vary: 0.08,
      offset: (th, t) => 2.5 + 0.7 * Math.exp(-(((t - 0.4) / 0.3) ** 2)),
      bulge: 0.85,
      sweep: (th, t) => -0.34 * smooth(0.25, 1.3, t),
      push: (th, t, L, c, v) => 0.7 * Math.sin(Math.PI * v),
    },
  ]);
}
/** A gathered tail from a tie at (pi, tiePhi): up and back, then down behind the head. */
function gatheredTail(p: HairParams, c0: Ctx, tiePhi: number) {
  const h = c0.head,
    n = h.normal(Math.PI, tiePhi),
    base = h.at(Math.PI, tiePhi),
    back = new T.Vector3(0, 1, 0);
  const s = p.config.head.height / 42;
  const high = tiePhi < 1.4;
  const pts = high
    ? [
        base.clone().addScaledVector(n, -1.5),
        base.clone().addScaledVector(n, 2.8),
        base.clone().addScaledVector(n, 6).addScaledVector(back, 2.5 * s),
        h.at(Math.PI, 1.4).addScaledVector(back, 12.5 * s).add(new T.Vector3(0.6, 0, 1.5 * s)),
        h.at(Math.PI, 1.85).addScaledVector(back, 12 * s).add(new T.Vector3(1.4, 0, -4 * s)),
        h.at(Math.PI, 2.25).addScaledVector(back, 10.5 * s).add(new T.Vector3(0.9, 0, -10 * s)),
      ]
    : [
        base.clone().addScaledVector(n, -1.5),
        base.clone().addScaledVector(n, 2.6).add(new T.Vector3(0, 0, 1.4 * s)),
        base.clone().addScaledVector(n, 7.5).add(new T.Vector3(0, 1.5, -3 * s)),
        base.clone().addScaledVector(n, 9).add(new T.Vector3(0.8, 1, -12 * s)),
        base.clone().addScaledVector(n, 7.6).add(new T.Vector3(1.6, -0.5, -20 * s)),
      ];
  const tail = tube(pts, {
    sides: p.q === "export" ? 40 : 24,
    steps: p.q === "export" ? 60 : 32,
    up: new T.Vector3(1, 0, 0),
    radius: (t, a) => {
      const r =
        s *
        (t < 0.1
          ? lerp(3.0, 3.7, t / 0.1)
          : lerp(3.7, high ? 6.0 : 5.2, smooth(0.1, 0.32, t)) * (1 - 0.55 * smooth(0.35, 1, t) ** 1.3));
      const locks = 0.17 * Math.cos(3 * a + t * 4) * smooth(0.12, 0.3, t);
      const split = 0.14 * Math.max(0, Math.cos(3 * a + t * 4)) * smooth(0.65, 1, t);
      return r * (1 + locks + split);
    },
    roundStart: 0.04,
    roundEnd: 0.26,
  });
  const curve = new T.CatmullRomCurve3(pts);
  const tie = new T.TorusGeometry(3.4 * s, 1.0 * s, 12, 40);
  tie.lookAt(curve.getTangentAt(0.08));
  const at = curve.getPointAt(0.08);
  tie.translate(at.x, at.y, at.z);
  return [
    part("Hair gathered ponytail", "Hair", tail, p.config.hair.color),
    { ...part("Hair tie", "Hair", tie, "#c06c5c"), materialSlot: "trim" },
  ];
}
function highPonytail(p: HairParams) {
  const c0 = ctxFor(p);
  // Under a beanie the tie moves below its cuff, like every high tie.
  const tiePhi = c0.fit.lowTies ? 2.02 : 0.85;
  const parts = make(p, [pulledShell("pulled-up shell", { theta: Math.PI, phi: tiePhi })]);
  return [...parts, ...gatheredTail(p, c0, tiePhi)];
}
function shoulderCurls(p: HairParams) {
  const coil = (th: number, t: number, L: Lock, c: Ctx) => {
    const s = t * c.R,
      phase = (L.k % 2) * Math.PI + L.seed;
    const bump = (0.5 + 0.5 * Math.cos((s / 4.8) * TAU + phase)) ** 1.6;
    return bump * (1 - L.x * L.x) ** 0.8 * smooth(0.12, 0.45, t);
  };
  return make(p, [
    {
      name: "shoulder curl cloud",
      end: (th, c) =>
        around(th, 1.14, c.drop(th, 19 + 4 * smooth(1.6, 2.8, A(th))), 0.86, 0.22),
      locks: 20,
      phase: 0.5,
      tip: { depth: 0.14, shape: 2.0 },
      vary: 0.1,
      offset: (th, t) => 3.2 + 1.6 * smooth(0.6, 1.8, t),
      bulge: 1.4,
      thickness: 3.6,
      sweep: (th, t) => curtain(th, t, 1.08, 0.85, 1.5),
      push: (th, t, L, c, v) =>
        1.8 * coil(th, t, L, c) + 1.4 * smooth(0.85, 1, v) * smooth(1.6, 2.2, t),
    },
    {
      name: "curly fringe",
      span: [-1.0, 1.0],
      root: () => 0.35,
      end: (th) => 1.18 + 0.05 * Math.cos(th * 6),
      locks: 6,
      tip: { depth: 0.12, shape: 2.4 },
      offset: () => 4.2,
      bulge: 1.3,
      push: (th, t, L, c, v) => 1.5 * coil(th, t + 0.4, L, c) + 0.6 * smooth(0.75, 1, v),
      rise: (th, t, L, c, v) => 1.0 * smooth(0.82, 1, v),
    },
  ]);
}
function locs(p: HairParams) {
  return make(p, [
    baseCap(2.0, 16),
    {
      name: "hanging locs",
      // Round rope locks from the crown, longer at the back, swept clear of
      // the face: one sheet with deep V grooves between round ropes. As
      // separate solids, neighbouring ropes touched tangentially and the
      // Blender pass pinched them into a shell it could not close.
      end: (th, c) =>
        around(th, 1.24, c.drop(th, 15 + 4 * smooth(1.6, 2.8, A(th))), 0.92, 0.2),
      locks: 32,
      phase: 0.5,
      tip: { depth: 0.08, shape: 3 },
      vary: 0.1,
      offset: (th, t) => 2.4 + 0.8 * smooth(0.5, 1.4, t),
      bulge: 2.4,
      profile: 0.42,
      ripple: 0,
      thickness: 2.4,
      sweep: (th, t) => curtain(th, t, 1.08, 0.7, 1.45),
      push: (th, t, L, c, v) =>
        0.5 * Math.sin(L.seed * 6 + t * 3) * smooth(1.2, 1.8, t) +
        0.8 * smooth(0.85, 1, v) +
        (L.k % 2 ? 0.9 : 0) * smooth(0.6, 1.2, t),
    },
  ]);
}
function slickedBack(p: HairParams) {
  return make(p, [
    {
      name: "slicked-back shell",
      end: (th) => hairlinePhi(th) + 0.06,
      locks: 12,
      tip: { depth: 0.05, shape: 1.4 },
      // Combed flat, with a soft lift above the forehead.
      offset: (th, t) =>
        2.0 * (0.8 + 0.2 * (1 - smooth(0.4, 1.8, t))) +
        2.2 * Math.exp(-(((t - 0.75) / 0.42) ** 2)) * (1 - smooth(0.8, 1.7, A(th))),
      bulge: 0.55,
      hairline: true,
    },
  ]);
}
function halfUp(p: HairParams) {
  const c0 = ctxFor(p);
  const low = c0.fit.lowTies;
  const parts = make(p, [
    {
      name: "half-up shell",
      end: (th, c) =>
        around(th, 1.3, c.drop(th, 23 + 4 * smooth(1.7, 2.8, A(th))), 0.78, 0.14),
      locks: 14,
      phase: 0.5,
      tip: { depth: 0.22, shape: 1.3 },
      vary: 0.06,
      offset: (th, t, c) => {
        const d = Math.max(0, t - c.head.departure(th)) * c.R;
        return 2.5 + 1.2 * smooth(3, 20, d);
      },
      bulge: 1.0,
      thickness: 2.6,
      sweep: (th, t) => curtain(th, t, 1.1, 0.5, 1.45),
      push: (th, t, L, c, v) => 1.2 * smooth(0.85, 1, v),
    },
  ]);
  // The top section gathered into a small bun on the hair at the back of the
  // crown (below the beanie cuff under a hat).
  const s = p.config.head.height / 42,
    r = 5.0 * s,
    phi = low ? 2.02 : 0.88;
  const n = c0.head.normal(Math.PI, phi);
  const lift = 2.5 * c0.volume;
  const knot = bun(c0, Math.PI, phi, r, p.q);
  knot.translate(n.x * lift, n.y * lift, n.z * lift);
  const ring = scrunchie(
    c0.head.at(Math.PI, phi).addScaledVector(n, lift + 0.4),
    n,
    r * 0.62,
    s,
  );
  return [
    ...parts,
    part("Hair half-up bun", "Hair", knot, p.config.hair.color),
    { ...part("Hair tie", "Hair", ring, "#c06c5c"), materialSlot: "trim" },
  ];
}
const registry = new Map<string, HairPlugin>();
export function registerHairstyle(name: string, generator: HairPlugin) {
  registry.set(name, generator);
}
for (const [name, generator] of Object.entries({
  "short straight": shortStraight,
  "short messy": shortMessy,
  "short wavy": softWaves,
  "side parted": sideParted,
  curly,
  bob,
  "long straight": longStraight,
  ponytail,
  layered: layeredMedium,
  "buzz cut": buzzCut,
  undercut,
  afro,
  "top bun": topBun,
  "space buns": spaceBuns,
  "twin tails": twinTails,
  "two braids": twoBraids,
  "wolf cut": wolfCut,
  "long wavy": longWavy,
  pixie,
  "high ponytail": highPonytail,
  "shoulder curls": shoulderCurls,
  locs,
  "slicked back": slickedBack,
  "half up": halfUp,
}))
  registerHairstyle(name, generator);
/**
 * Hairstyle generators (including registered plugins) are authored in head
 * design space: head centre at the origin, unscaled config dimensions. The
 * result is placed and scaled with the rest of the head group.
 */
export function generateHair(p: HairParams) {
  const g = registry.get(p.config.hair.style);
  if (!g) throw Error("Unregistered hairstyle");
  const fit = fitInHeadSpace(p.fit ?? resolveFit(p.config), p.z);
  return placeHead(g({ ...p, z: 0, fit }), p.z);
}
