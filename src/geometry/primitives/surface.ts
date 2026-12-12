import * as T from "three";
/**
 * Conformal surface primitives (engine 4).
 *
 * Every visible asset is built *relative to a shared surface* (the head, the
 * torso garment, a limb path) instead of from free-floating primitives. A part
 * that is an offset of the surface it rests on cannot clip through it, and
 * detail (pockets, locks, ribs, zippers) is expressed as offsets over the same
 * (u, v) parameterization, so it always lies flush.
 *
 * All outputs are closed, consistently wound solids in millimeters (Z up,
 * front -Y) so they remain valid inputs to the Manifold print pipeline.
 */
export type SurfaceFn = (u: number, v: number) => T.Vector3;
export type Frame = { p: T.Vector3; n: T.Vector3 };
export type FrameFn = (u: number, v: number) => Frame;

const EPS = 1e-3;
/** Numeric surface normal; `sign` flips it when the parameterization is left-handed. */
export function numericNormal(S: SurfaceFn, u: number, v: number, sign = 1) {
  const du = S(u + EPS, v).sub(S(u - EPS, v)),
    dv = S(u, v + EPS).sub(S(u, v - EPS));
  const n = du.cross(dv).multiplyScalar(sign);
  return n.lengthSq() > 1e-16 ? n.normalize() : new T.Vector3(0, 0, 1);
}
export function frameOf(S: SurfaceFn, sign = 1): FrameFn {
  return (u, v) => ({ p: S(u, v), n: numericNormal(S, u, v, sign) });
}

function finish(pos: number[], idx: number[]) {
  // Orient outward: a closed solid must have positive signed volume.
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3;
    volume +=
      pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
      pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
      pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (volume < 0)
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export type SlabOptions = {
  nu: number;
  nv: number;
  /** u wraps around (closed ring); otherwise side walls are generated. */
  wrapU?: boolean;
  /** Collapse the v=0 edge to a single pole point on each side (crowns, caps). */
  pole0?: boolean;
  /** Map grid coordinates (0..1) to the outer and inner points of the slab. */
  sample: (s: number, t: number) => { outer: T.Vector3; inner: T.Vector3 };
};
/**
 * A thick conformal sheet: outer and inner skins over the same grid, stitched
 * along every boundary into one closed solid. Hair layers, pockets, hats,
 * beards, collars and garment panels are all slabs.
 */
export function slab(o: SlabOptions) {
  const { nu, nv } = o,
    wrap = !!o.wrapU,
    cols = wrap ? nu : nu + 1,
    rows = nv + 1;
  const pos: number[] = [],
    idx: number[] = [];
  const grid = (side: 0 | 1) => {
    const start = pos.length / 3;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const r = o.sample(i / nu, j / nv);
        const p = side === 0 ? r.outer : r.inner;
        pos.push(p.x, p.y, p.z);
      }
    return start;
  };
  const outer = grid(0),
    inner = grid(1);
  // With a pole, every row-0 sample collapses onto the first vertex of its skin.
  const at = (base: number, i: number, j: number) =>
    o.pole0 && j === 0 ? base : base + j * cols + (wrap ? i % nu : i);
  const tri = (a: number, b: number, c: number) => {
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  };
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) {
      tri(a, c, b);
      tri(a, d, c);
    } else {
      tri(a, b, c);
      tri(a, c, d);
    }
  };
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      quad(
        at(outer, i, j),
        at(outer, i + 1, j),
        at(outer, i + 1, j + 1),
        at(outer, i, j + 1),
        false,
      );
      quad(
        at(inner, i, j),
        at(inner, i + 1, j),
        at(inner, i + 1, j + 1),
        at(inner, i, j + 1),
        true,
      );
    }
  if (!o.pole0)
    for (let i = 0; i < nu; i++)
      quad(
        at(outer, i, 0),
        at(inner, i, 0),
        at(inner, i + 1, 0),
        at(outer, i + 1, 0),
        false,
      );
  for (let i = 0; i < nu; i++)
    quad(
      at(outer, i, nv),
      at(outer, i + 1, nv),
      at(inner, i + 1, nv),
      at(inner, i, nv),
      false,
    );
  if (!wrap)
    for (let j = 0; j < nv; j++) {
      quad(
        at(outer, 0, j),
        at(outer, 0, j + 1),
        at(inner, 0, j + 1),
        at(inner, 0, j),
        false,
      );
      quad(
        at(outer, nu, j),
        at(inner, nu, j),
        at(inner, nu, j + 1),
        at(outer, nu, j + 1),
        false,
      );
    }
  return finish(pos, idx);
}

/** Closed loft: rings around u (wrapping), capped at both ends. */
export function loft(S: SurfaceFn, nu: number, nv: number) {
  const pos: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = S(i / nu, j / nv);
      pos.push(p.x, p.y, p.z);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * nu + i,
        b = j * nu + ((i + 1) % nu);
      idx.push(a, b, b + nu, a, b + nu, a + nu);
    }
  for (const j of [0, nv]) {
    const c = new T.Vector3();
    for (let i = 0; i < nu; i++)
      c.add(new T.Vector3().fromArray(pos, (j * nu + i) * 3));
    c.divideScalar(nu);
    const center = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let i = 0; i < nu; i++) {
      const a = j * nu + i,
        b = j * nu + ((i + 1) % nu);
      if (j === 0) idx.push(center, b, a);
      else idx.push(center, a, b);
    }
  }
  return finish(pos, idx);
}

export type TubeOptions = {
  sides?: number;
  steps?: number;
  /** Radius at parameter t (0..1) and angle a (0 = path normal). */
  radius: (t: number, a: number) => number;
  /** Squash the cross-section: x along the frame normal, y along binormal. */
  aspect?: (t: number) => number;
  /** Round the end caps over this fraction of the length. */
  roundStart?: number;
  roundEnd?: number;
  /** Preferred "up" used to stabilize the frame (defaults to +Z / +Y). */
  up?: T.Vector3;
};
/** Swept closed tube with a stable, twist-free frame and rounded caps. */
export function tube(points: T.Vector3[] | T.Curve<T.Vector3>, o: TubeOptions) {
  const curve =
    points instanceof T.Curve
      ? points
      : new T.CatmullRomCurve3(points, false, "centripetal");
  const sides = o.sides ?? 24,
    steps = o.steps ?? 32;
  const frames = pathFrames(curve, steps, o.up);
  const S: SurfaceFn = (u, v) => {
    const k = Math.round(v * steps),
      f = frames[k],
      a = u * Math.PI * 2;
    let r = o.radius(v, a);
    const rs = o.roundStart ?? 0,
      re = o.roundEnd ?? 0;
    if (rs > 0 && v < rs)
      r *= Math.sqrt(Math.max(0.0025, 1 - ((rs - v) / rs) ** 2));
    if (re > 0 && v > 1 - re)
      r *= Math.sqrt(Math.max(0.0025, 1 - ((v - 1 + re) / re) ** 2));
    const k2 = o.aspect ? o.aspect(v) : 1;
    return f.p
      .clone()
      .addScaledVector(f.n, r * Math.cos(a) * k2)
      .addScaledVector(f.b, r * Math.sin(a));
  };
  return loft(S, sides, steps);
}
export function pathFrames(
  curve: T.Curve<T.Vector3>,
  steps: number,
  up?: T.Vector3,
) {
  const out: { p: T.Vector3; t: T.Vector3; n: T.Vector3; b: T.Vector3 }[] = [];
  let n = new T.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = curve.getTangentAt(i / steps).normalize(),
      p = curve.getPointAt(i / steps);
    if (i === 0) {
      const ref = up?.clone() ?? new T.Vector3(0, 0, 1);
      if (Math.abs(ref.dot(t)) > 0.9) ref.set(0, -1, 0);
      n = ref.sub(t.clone().multiplyScalar(ref.dot(t))).normalize();
    } else {
      n.addScaledVector(t, -n.dot(t)).normalize();
    }
    out.push({ p, t, n: n.clone(), b: t.clone().cross(n).normalize() });
  }
  return out;
}

/** Smooth helpers shared by all asset recipes. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Deterministic hash noise in [0,1) for per-lock variation. */
export const hash = (i: number, seed = 0) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
