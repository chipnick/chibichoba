import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { Part } from "../primitives/solids";
import { clamp } from "../primitives/surface";
/**
 * The single source of truth for the head surface.
 *
 * `map()` is the exact deformation used to build the head mesh, so anything
 * placed with `at()/frame()/offset()` follows the selected face shape
 * (jaw, cheeks, chin, forehead) rather than a generic ellipsoid. This is what
 * keeps hair, hats, glasses and beards from clipping into the face.
 *
 * Angles: theta = azimuth (0 = front/-Y, +PI/2 = +X, PI = back),
 *         phi   = polar angle from the crown (0 = top, PI = under the chin).
 */
export type HeadFrame = ReturnType<typeof headFrame>;
/**
 * World size of the head relative to its configured (design) dimensions.
 *
 * Head width/height/depth in the configuration, and every face, hair and
 * accessory measurement, are authored in "design millimetres" around a
 * 40 x 42 mm reference head. The head group (skull, face, hair, accessories)
 * is built in that design space around the origin and then scaled by
 * HEAD_SCALE about the head centre (`placeHead`). With the default body this
 * makes the figure about 3.2 heads tall (head + hair ~31 % of the standing
 * height) while every head-mounted detail keeps its designed relationship to
 * the skull.
 */
export const HEAD_SCALE = 0.64;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Design-space height of the eye line relative to the head centre (~57 % down from the crown). */
export const EYE_LINE = -3;
export const eyeZ = (f: CharacterConfig["face"]) => EYE_LINE + f.eyeHeight;
/**
 * Unit sphere -> deformed unit head (before radii). Shared by the mesh, the
 * frame and every helper so they can never disagree.
 *
 * The lower hemisphere is superelliptic: the jaw stays broad and the chin is a
 * soft, wide curve instead of the pointed bottom of an ellipsoid ("egg" face).
 */
export function deformUnit(h: CharacterConfig["head"], v: T.Vector3) {
  const ox = v.x,
    oy = v.y,
    oz = v.z;
  let x = v.x,
    y = v.y,
    zz = v.z;
  if (zz < 0) {
    const r = Math.sqrt(Math.max(0, 1 - zz * zz));
    if (r > 1e-9) {
      // Engine 7: closer to an ellipse (n ~2.3) so the face tapers into a
      // soft "inverted egg" instead of a square moon jaw.
      const n = 1.95 + 0.6 * h.chinRoundness,
        target = (1 - Math.abs(zz) ** n) ** (1 / n),
        k = target / r;
      x *= k;
      y *= 1 + (k - 1) * 0.65;
    }
    // A slightly shallower underside: the chin tucks in rather than hanging low.
    zz *= 0.96;
  }
  const lower = Math.max(0, -zz);
  x *= 1 - (1 - h.jawWidth) * lower ** 1.4 * 0.95;
  // Full cheeks, widest at the cheekbones around the eye line.
  x *= 1 + h.cheekFullness * 0.1 * Math.exp(-(((zz + 0.17) / 0.34) ** 2));
  y *= 1 + (h.roundness - 0.5) * 0.08;
  // Engine 8: a slightly fuller lower face, after the reference statuette.
  // The whole front half of the lower hemisphere (cheeks included, sqrt
  // weighting) gains up to 12 % depth, then turns under at the chin for a soft
  // shadow. A narrow +40 % push of the centre front alone matched the
  // reference profile numerically but read as a muzzle in side views.
  {
    const horizontal = Math.hypot(ox, oy);
    const front = horizontal > 1e-6 ? Math.max(0, -oy / horizontal) : 0;
    const face = smooth01(-0.38, -0.9, oz) * (1 - smooth01(-0.94, -1, oz));
    y *= 1 + 0.12 * Math.sqrt(front) * face;
  }
  zz += h.chinRoundness * 0.025 * (1 - zz * zz);
  x *= 1 + h.foreheadSize * 0.04 * Math.max(0, zz);
  return v.set(x, y, zz);
}
/**
 * Move head-group parts built in design space (head centre at the origin,
 * unscaled) to the world: uniform HEAD_SCALE about the centre, then up to z.
 */
export function placeHead(parts: Part[], z: number, scale = HEAD_SCALE) {
  const m = new T.Matrix4()
    .makeTranslation(0, 0, z)
    .multiply(new T.Matrix4().makeScale(scale, scale, scale));
  for (const p of parts) p.geometry.applyMatrix4(m);
  return parts;
}
export function headFrame(
  h: CharacterConfig["head"],
  z: number,
  scale = HEAD_SCALE,
) {
  const rx = (h.width / 2) * scale,
    ry = (h.depth / 2) * scale,
    rz = (h.height / 2) * scale,
    center = new T.Vector3(0, 0, z);
  /** Unit-sphere direction -> deformed surface point (identical to the head mesh). */
  function map(ux: number, uy: number, uz: number, out = new T.Vector3()) {
    deformUnit(h, out.set(ux, uy, uz));
    return out.set(out.x * rx, out.y * ry, out.z * rz).add(center);
  }
  const dir = (theta: number, phi: number) =>
    new T.Vector3(
      Math.sin(phi) * Math.sin(theta),
      -Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
    );
  function at(theta: number, phi: number) {
    const d = dir(theta, phi);
    return map(d.x, d.y, d.z);
  }
  function normal(theta: number, phi: number) {
    const e = 1e-3,
      p = Math.min(Math.PI - 2e-3, Math.max(2e-3, phi));
    const dt = at(theta + e, p).sub(at(theta - e, p)),
      dp = at(theta, p + e).sub(at(theta, p - e));
    const n = dp.cross(dt);
    if (n.lengthSq() < 1e-12) return dir(theta, phi);
    n.normalize();
    // Guarantee outward orientation.
    if (n.dot(at(theta, p).sub(center)) < 0) n.negate();
    return n;
  }
  function offset(theta: number, phi: number, distance: number) {
    return at(theta, phi).addScaledVector(normal(theta, phi), distance);
  }
  /** Surface point and normal in an arbitrary rotated pole frame (used by pulled-back styles). */
  function rotated(pole: T.Quaternion) {
    const point = (theta: number, phi: number) => {
      const d = dir(theta, phi).applyQuaternion(pole);
      return map(d.x, d.y, d.z);
    };
    const world = (theta: number, phi: number) => {
      const d = dir(theta, phi).applyQuaternion(pole);
      return {
        theta: Math.atan2(d.x, -d.y),
        phi: Math.acos(clamp(d.z, -1, 1)),
      };
    };
    const norm = (theta: number, phi: number) => {
      const w = world(theta, phi);
      return normal(w.theta, w.phi);
    };
    return { point, world, normal: norm };
  }
  /** Polar angle of the front surface at a world height (numeric inverse of map). */
  function phiAtZ(worldZ: number) {
    let lo = 0,
      hi = Math.PI;
    for (let i = 0; i < 36; i++) {
      const mid = (lo + hi) / 2;
      if (at(0, mid).z > worldZ) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  /** Polar angle where the head is widest along an azimuth (where straight hair leaves the head).
   * Tabulated once per head and interpolated: hair recipes query it for every sample. */
  const DEP_N = 256;
  let depTable: Float64Array | undefined;
  function buildDepartures() {
    const table = new Float64Array(DEP_N + 1);
    for (let k = 0; k <= DEP_N; k++) {
      const theta = -Math.PI + (k / DEP_N) * Math.PI * 2,
        ax = Math.sin(theta),
        ay = -Math.cos(theta);
      let best = Math.PI / 2,
        reach = -Infinity;
      for (let i = 0; i <= 48; i++) {
        const phi = 1.2 + (i / 48) * 1.1,
          p = at(theta, phi),
          r = p.x * ax + p.y * ay;
        if (r > reach + 1e-4) {
          reach = r;
          best = phi;
        }
      }
      table[k] = best;
    }
    return table;
  }
  function departure(theta: number) {
    depTable ??= buildDepartures();
    const a = Math.atan2(Math.sin(theta), Math.cos(theta));
    const x = ((a + Math.PI) / (Math.PI * 2)) * DEP_N,
      i = Math.min(DEP_N - 1, Math.floor(x)),
      f = x - i;
    return depTable[i] * (1 - f) + depTable[i + 1] * f;
  }
  /**
   * Distance below the surface of the head for a world point (negative = outside).
   * Used by fit checks and clearance helpers.
   */
  function penetration(p: T.Vector3) {
    const d = p.clone().sub(center);
    const len = d.length();
    if (len < 1e-6) return rx;
    // Iterate the spherical parameter so the deformed surface point lies on the ray.
    const u = new T.Vector3(d.x / rx, d.y / ry, d.z / rz).normalize();
    const s = new T.Vector3();
    const dn = d.clone().normalize();
    for (let i = 0; i < 10; i++) {
      map(u.x, u.y, u.z, s).sub(center);
      u.add(dn.clone().sub(s.normalize())).normalize();
    }
    map(u.x, u.y, u.z, s).sub(center);
    return s.length() - len;
  }
  /** Push a point out of the head so that it keeps at least `clearance` mm from the skin. */
  function clear(p: T.Vector3, clearance: number) {
    const depth = penetration(p) + clearance;
    if (depth <= 0) return p;
    return p.add(p.clone().sub(center).normalize().multiplyScalar(depth));
  }
  /**
   * Front surface depth (y, relative to the centre) under a point (x, zr)
   * given relative to the centre: numeric inverse of `map` on the face side.
   */
  function frontY(x: number, zr: number) {
    let ux = clamp(x / rx, -0.99, 0.99),
      uz = clamp(zr / rz, -0.99, 0.99);
    const s = new T.Vector3();
    for (let i = 0; i < 24; i++) {
      const uy = -Math.sqrt(Math.max(1e-6, 1 - ux * ux - uz * uz));
      map(ux, uy, uz, s).sub(center);
      ux = clamp(ux + (x - s.x) / rx, -0.999, 0.999);
      uz = clamp(uz + (zr - s.z) / rz, -0.999, 0.999);
      const m = Math.hypot(ux, uz);
      if (m > 0.9995) {
        ux *= 0.9995 / m;
        uz *= 0.9995 / m;
      }
    }
    const uy = -Math.sqrt(Math.max(1e-6, 1 - ux * ux - uz * uz));
    return map(ux, uy, uz, s).sub(center).y;
  }
  return {
    center,
    radii: { x: rx, y: ry, z: rz },
    scale,
    map,
    dir,
    at,
    normal,
    offset,
    rotated,
    phiAtZ,
    departure,
    penetration,
    clear,
    frontY,
  };
}
/** Natural hairline around the head, as a polar angle per azimuth. */
export function hairlinePhi(theta: number) {
  const a = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)));
  const base = 1.5175 - 0.765 * Math.cos(a) - 0.0325 * Math.cos(2 * a);
  // Sideburns drop a little lower in front of the (hidden) ear.
  return base + 0.08 * Math.exp(-(((a - 1.35) / 0.2) ** 2));
}
