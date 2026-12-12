import * as T from "three";
import { Part, part, Quality } from "../primitives/solids";
import {
  loft,
  slab,
  tube,
  lerp,
  smooth,
  SurfaceFn,
} from "../primitives/surface";
import { BodyFrame } from "../anatomy/body";
import { anklesShow } from "./bottoms";
/**
 * Footwear on a shared shoe last (engine 4).
 *
 * The upper is a sculpted dome over a real footprint (round toe, narrower
 * heel, peak at the ankle) sitting in a cupsole. `domeZ(x, y)` gives the
 * upper's height anywhere on the foot so laces, toe caps, stripes, straps and
 * seams are laid flush on it instead of floating. Shafts and pull tabs are
 * only built where the bottoms leave them visible.
 */
type Last = {
  L: number;
  W: number;
  heelW: number;
  peak: number;
  toeH: number;
  sole: number;
  /** Upper fullness: section exponents of the dome (smaller = boxier, blunter toe). */
  box?: number;
  rise?: number;
};
const lasts: Record<string, Last> = {
  // Chunky chibi footwear: foot length ~57 % of the head width.
  // Engine 8 (kit phase 6): the reference sneaker has a tall, blunt, rounded
  // toe box on a flat sole slab; the sporty lasts get its fuller dome.
  sneakers: { L: 14.8, W: 4.8, heelW: 3.9, peak: 7.4, toeH: 5.3, sole: 2.2, box: 0.78, rise: 0.86 },
  boots: { L: 14.8, W: 4.85, heelW: 4.0, peak: 7.8, toeH: 4.9, sole: 2.7, box: 0.72, rise: 0.82 },
  casual: { L: 14.2, W: 4.45, heelW: 3.65, peak: 5.8, toeH: 3.7, sole: 1.6 },
  "high-tops": { L: 14.8, W: 4.8, heelW: 3.9, peak: 7.4, toeH: 5.3, sole: 2.2, box: 0.78, rise: 0.86 },
  "slip-ons": { L: 14.4, W: 4.6, heelW: 3.8, peak: 6.0, toeH: 4.1, sole: 2.0, box: 0.72, rise: 0.82 },
  platform: { L: 14.8, W: 4.9, heelW: 4.0, peak: 7.0, toeH: 5.0, sole: 3.9, box: 0.74, rise: 0.84 },
  flats: { L: 13.8, W: 4.3, heelW: 3.5, peak: 4.2, toeH: 2.7, sole: 1.1 },
  cowboy: { L: 15.0, W: 4.8, heelW: 3.9, peak: 7.4, toeH: 4.6, sole: 3.0, box: 0.72, rise: 0.82 },
  "rain boots": { L: 15.0, W: 4.9, heelW: 4.0, peak: 7.6, toeH: 4.9, sole: 2.6, box: 0.72, rise: 0.82 },
};
/** Engine 7: larger, chunkier feet (foot length ~63 % of the head width). */
const chunky = (k: Last): Last => ({
  ...k,
  // Engine 8: feet ~9 % longer again (reference foot ~21 % of the standing height).
  L: k.L * 1.2,
  W: k.W * 1.05,
  heelW: k.heelW * 1.05,
});
/** Shaft height above the sole top (mm): visible over bare / cuffed ankles, short under trousers. */
export const SHAFT_HEIGHT = {
  boots: { shown: 8.4, hidden: 5 },
  "high-tops": { shown: 6.4, hidden: 4.5 },
  "rain boots": { shown: 11.5, hidden: 5 },
  cowboy: { shown: 10.4, hidden: 5 },
} as const;
export function generateFootwear(f: BodyFrame, q: Quality) {
  const { c, l } = f,
    style = c.clothing.shoes,
    k = chunky(lasts[style]),
    hi = q === "export",
    parts: Part[] = [];
  const legsVisible = anklesShow(c.clothing.bottom);
  // Joggers tuck into tall shafts: widen them so the bloused leg stays inside.
  const tuck = c.clothing.bottom === "joggers" ? 0.6 : 0;
  const sneakerish = style === "sneakers" || style === "high-tops";
  const shafted = style in SHAFT_HEIGHT;
  const shoe = (name: string, g: T.BufferGeometry): Part => ({
    ...part(name, "Shoes", g, c.clothing.shoeColor),
    materialSlot: "shoes",
  });
  // Sneakers take the outfit's accent colour; leather soles are a fixed dark rubber.
  const trim = (
    name: string,
    g: T.BufferGeometry,
    accent = sneakerish || style === "slip-ons",
  ): Part =>
    accent
      ? {
          ...part(name, "Shoes", g, c.clothing.secondaryColor),
          materialSlot: "trim",
        }
      : part(name, "Shoes", g, "#3f342e");
  for (const side of [-1, 1] as const) {
    const ankle = f.leg(side).ankle;
    // Engine 8: feet set a little wider and the heel well behind the ankle,
    // so the foot sits under the leg instead of sticking out in front.
    const cx = ankle.x + side * 0.9,
      heelY = ankle.y + 6.8,
      toeY = heelY - k.L,
      apexY = ankle.y + 0.2,
      zb = l.floor + k.sole * 0.72;
    const Lf = apexY - toeY,
      Lb = heelY - apexY;
    // Footprint: ellipse halves, widest at the ball, toe springs up slightly.
    const outline = (a: number, grow = 0) => {
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const front = sa < 0;
      const ball = front ? 1 - 0.1 * Math.abs(sa) ** 6 : 1;
      const w =
        (front ? k.W : k.heelW + (k.W - k.heelW) * (1 - sa)) * ball + grow;
      const y =
        apexY +
        (front ? -(Lf + grow) : Lb + grow) *
          Math.abs(sa) ** 0.92 *
          Math.sign(sa || 1);
      return new T.Vector2(
        cx + ca * w,
        front ? apexY - (Lf + grow) * Math.abs(sa) : y,
      );
    };
    const box = k.box ?? 0.55,
      rise = k.rise ?? 0.75;
    // Engine 8: a full toe box keeps its height until close to the tip.
    const heightAt = (y: number) =>
      lerp(k.peak, k.toeH, smooth(apexY - 1, toeY + (k.box ? 4 : 1.5), y));
    const spring = (y: number) => 0.3 * smooth(toeY + 3.5, toeY, y) ** 2;
    const dome = (u: number, v: number, lift = 0) => {
      const a = u * Math.PI * 2,
        o = outline(a),
        r = Math.cos((v * Math.PI) / 2) ** box;
      const x = cx + (o.x - cx) * r,
        y = apexY + (o.y - apexY) * r;
      return new T.Vector3(
        x,
        y,
        zb +
          spring(y) +
          (heightAt(y) - k.sole * 0.72) * Math.sin((v * Math.PI) / 2) ** rise +
          lift,
      );
    };
    /** Height of the upper above (x, y) and a point lying on it. */
    const onUpper = (x: number, y: number, lift: number) => {
      const front = y < apexY;
      const rx = (x - cx) / k.W,
        ry = (y - apexY) / (front ? Lf : Lb);
      const rho = Math.min(0.999, Math.hypot(rx, ry));
      const s = Math.sqrt(Math.max(0, 1 - rho ** (2 / box)));
      return new T.Vector3(
        x,
        y,
        zb + spring(y) + (heightAt(y) - k.sole * 0.72) * s ** rise + lift,
      );
    };
    const upper: SurfaceFn = (u, v) => dome(u, lerp(0, 0.999, v));
    parts.push(
      shoe(
        (style === "boots" || style === "rain boots" || style === "cowboy" ? "Boot" : "Shoe") + " last " + side,
        loft(upper, hi ? 64 : 36, hi ? 28 : 16),
      ),
    );
    // Cupsole: same footprint, a little proud, with a tread line and a toe bumper.
    // Engine 8 (kit phase 6): a flat slab with a vertical wall like the
    // reference, softly rounded top and bottom edges and one tread line (the
    // old flared welt read as a ski tip from the side).
    const soleSurf: SurfaceFn = (u, v) => {
      const a = u * Math.PI * 2,
        sa = Math.sin(a);
      const h =
        k.sole +
        (style === "boots" || style === "rain boots" || style === "cowboy" ? 0.6 * smooth(0.2, 0.8, sa) : 0) +
        (sneakerish ? 0.3 * smooth(-0.6, -0.95, sa) : 0);
      const tread =
        style === "casual" || style === "flats" ? 0 : -0.1 * Math.exp(-(((v - 0.7) / 0.05) ** 2));
      const round =
        -0.28 * (1 - smooth(0, 0.16, v)) ** 2 - 0.22 * smooth(0.86, 1, v) ** 2;
      const o = outline(a, 0.35 + tread + round);
      return new T.Vector3(o.x, o.y, l.floor - 0.2 + spring(o.y) + v * h);
    };
    parts.push(trim("Molded sole " + side, loft(soleSurf, hi ? 64 : 36, 10)));
    // Padded ankle collar where the leg enters.
    const collarZ = zb + (k.peak - k.sole * 0.72) * 0.93;
    if (!shafted)
      parts.push(
        shoe(
          "Padded collar " + side,
          tube(
            new T.CatmullRomCurve3(
              Array.from({ length: 16 }, (_, i) => {
                const a = (i / 16) * Math.PI * 2;
                return new T.Vector3(
                  cx + Math.cos(a) * 3.0,
                  ankle.y + 0.6 + Math.sin(a) * 3.2,
                  collarZ - 0.35 * Math.sin(a),
                );
              }),
              true,
            ),
            { sides: 12, steps: hi ? 48 : 28, radius: () => 0.75 },
          ),
        ),
      );
    if (sneakerish) {
      // Rubber toe cap hugging the front of the upper.
      parts.push(
        trim(
          "Rubber toe cap " + side,
          slab({
            nu: 22,
            nv: 6,
            sample: (s, t) => {
              const u = lerp(0.6, 0.9, s),
                v = lerp(0.0, 0.42, t);
              const p = dome(u, v),
                n = p
                  .clone()
                  .sub(new T.Vector3(cx, apexY - 2, zb))
                  .normalize();
              const edge = Math.min(
                smooth(0, 0.2, s),
                smooth(0, 0.2, 1 - s),
                smooth(0, 0.35, 1 - t),
              );
              return {
                outer: p.clone().addScaledVector(n, 0.12 + 0.3 * edge),
                inner: p.clone().addScaledVector(n, -0.6),
              };
            },
          }),
        ),
      );
      // Curved side stripe on the outer face.
      const outerU = side > 0 ? 0.0 : 0.5;
      parts.push(
        trim(
          "Side stripe " + side,
          slab({
            nu: 20,
            nv: 6,
            sample: (s, t) => {
              const u = outerU - side * lerp(-0.06, 0.13, s),
                v = lerp(0.3, 0.42, t) + 0.12 * Math.sin(Math.PI * s);
              const p = dome(((u % 1) + 1) % 1, v),
                n = p
                  .clone()
                  .sub(new T.Vector3(cx, p.y, zb))
                  .normalize();
              return {
                outer: p.clone().addScaledVector(n, 0.05 + 0.1 * Math.sin(Math.PI * t)),
                inner: p.clone().addScaledVector(n, -0.6),
              };
            },
          }),
        ),
      );
    }
    if (style === "sneakers") {
      // Padded tongue rising out of the collar, and a heel pull tab.
      const frontY = ankle.y + 0.6 - 3.2;
      parts.push(
        shoe(
          "Padded tongue " + side,
          tube(
            [
              onUpper(cx, apexY - 3.2, -0.1),
              onUpper(cx, apexY - 1.2, 0.05),
              new T.Vector3(cx, frontY + 0.6, collarZ + 0.2),
              new T.Vector3(cx, frontY + 0.35, collarZ + (legsVisible ? 0.7 : 0.3)),
            ],
            {
              sides: 14,
              steps: 16,
              up: new T.Vector3(0, -1, 0),
              radius: (t) => lerp(1.6, 1.75, t),
              aspect: () => 0.28,
              roundStart: 0.1,
              roundEnd: 0.3,
            },
          ),
        ),
      );
      const backY = ankle.y + 0.6 + 3.2;
      // The pull tab would poke through a trouser hem: only with bare legs.
      if (legsVisible) parts.push(
        trim(
          "Heel pull tab " + side,
          tube(
            [
              new T.Vector3(cx, backY + 0.2, collarZ - 1.4),
              new T.Vector3(cx, backY + 0.5, collarZ + 0.1),
              new T.Vector3(cx, backY + 0.35, collarZ + 0.8),
            ],
            {
              // Engine 8: a soft loop >= 0.9 mm thick (the old 0.55 mm
              // blade read as a horn and was under the print minimum).
              sides: 12,
              steps: 10,
              up: new T.Vector3(0, 1, 0),
              radius: () => 0.7,
              aspect: () => 0.68,
              roundStart: 0.3,
              roundEnd: 0.5,
            },
          ),
        ),
      );
    }
    if (sneakerish || style === "boots") {
      // Crossed laces lying on the tongue.
      const n = style === "boots" ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const y = lerp(apexY - 1.3, apexY - 5.4, i / (n - 1));
        // Engine 8: flat laces lying on the tongue; the ends dive into the eyelets.
        const pts = [-2.05, -1.6, -0.7, 0.7, 1.6, 2.05].map((x, j) =>
          onUpper(
            cx + x,
            y + (j === 2 || j === 3 ? 0.25 : 0),
            j === 0 || j === 5 ? -0.25 : j === 1 || j === 4 ? 0.12 : 0.28,
          ),
        );
        parts.push(
          trim(
            "Lace relief " + side + i,
            tube(pts, {
              sides: 10,
              steps: 20,
              radius: () => 0.36,
              roundStart: 0.12,
              roundEnd: 0.12,
            }),
            true,
          ),
        );
      }
    }
    // Engine 8 (kit phase 6): a shaft hidden under a trouser leg is centred
    // on the leg, not on the foot (0.9 mm outward), and has no flared top, so
    // it stays inside the leg's outseam and the sculpted creases over the hem.
    const shaftX = legsVisible ? cx : ankle.x + side * 0.15,
      shaftY = ankle.y + (legsVisible ? 0.4 : 0.6);
    if (style === "boots" || style === "cowboy") {
      // Shaft over the ankle; its gathered top and pull tab only when legs are visible.
      const base = new T.Vector3(shaftX, shaftY, zb + 2);
      const height = SHAFT_HEIGHT[style as "boots" | "cowboy"][legsVisible ? "shown" : "hidden"];
      parts.push(
        shoe(
          "Boot shaft " + side,
          tube([base, base.clone().add(new T.Vector3(0, 0, height))], {
            sides: hi ? 40 : 24,
            steps: 18,
            up: new T.Vector3(1, 0, 0),
            radius: (t, a) =>
              3.75 +
              tuck +
              (legsVisible ? 0.3 * smooth(0.82, 1, t) : 0) +
              0.13 * Math.sin(t * 10 + Math.cos(a) * 1.5) * smooth(0.2, 0.5, t),
          }),
        ),
      );
      if (legsVisible) {
        const tabTop = base.clone().add(new T.Vector3(0, 3.6, height + 0.9));
        parts.push(
          shoe(
            "Boot pull tab " + side,
            tube(
              [
                tabTop.clone().add(new T.Vector3(0, -0.5, -2.6)),
                tabTop,
                tabTop.clone().add(new T.Vector3(0, -0.5, -0.2)),
              ],
              {
                sides: 10,
                steps: 8,
                up: new T.Vector3(1, 0, 0),
                radius: () => 0.42,
                aspect: () => 2.2,
              },
            ),
          ),
        );
      }
    }
    if (style === "high-tops") {
      // Padded canvas shaft; laces climb it and a padded rim tops it when on show.
      const base = new T.Vector3(shaftX, shaftY, zb + 2);
      const height = SHAFT_HEIGHT["high-tops"][legsVisible ? "shown" : "hidden"];
      const shaftR = 3.7 + tuck;
      parts.push(
        shoe(
          "High-top shaft " + side,
          tube([base, base.clone().add(new T.Vector3(0, 0, height))], {
            sides: hi ? 40 : 24,
            steps: 16,
            up: new T.Vector3(1, 0, 0),
            radius: (t, a) =>
              shaftR +
              0.12 * Math.sin(Math.PI * t) +
              // Quarter-panel seam.
              -0.1 * Math.exp(-(((t - 0.45) / 0.04) ** 2)),
          }),
        ),
      );
      if (legsVisible) {
        const topZ = base.z + height;
        parts.push(
          shoe(
            "Padded high-top rim " + side,
            tube(
              new T.CatmullRomCurve3(
                Array.from({ length: 16 }, (_, i) => {
                  const a = (i / 16) * Math.PI * 2;
                  return new T.Vector3(
                    cx + Math.cos(a) * shaftR,
                    base.y + Math.sin(a) * shaftR,
                    topZ - 0.2,
                  );
                }),
                true,
              ),
              { sides: 12, steps: hi ? 48 : 28, radius: () => 0.7 },
            ),
          ),
        );
        // Criss-cross laces up the front of the shaft.
        const frontY = base.y - shaftR;
        for (let i = 0; i < 3; i++) {
          const z = base.z + 1.2 + i * 1.6;
          for (const s of [-1, 1])
            parts.push(
              trim(
                "High-top lace " + side + i + s,
                tube(
                  [
                    new T.Vector3(cx + s * 1.5, frontY + 0.55, z),
                    new T.Vector3(cx, frontY - 0.25, z + 0.8),
                    new T.Vector3(cx - s * 1.5, frontY + 0.55, z + 1.6),
                  ],
                  { sides: 8, steps: 10, radius: () => 0.36, roundStart: 0.3, roundEnd: 0.3 },
                ),
                true,
              ),
            );
        }
        // Round ankle patch on the outer side.
        const pa = new T.Vector3(cx + side * shaftR, base.y + 0.3, base.z + 2.6);
        parts.push(
          trim(
            "Ankle patch " + side,
            tube([pa.clone().add(new T.Vector3(-side * 0.3, 0, 0)), pa.clone().add(new T.Vector3(side * 0.35, 0, 0))], {
              sides: 20,
              steps: 3,
              radius: () => 1.15,
              roundEnd: 0.3,
            }),
            true,
          ),
        );
      }
    }
    if (style === "rain boots") {
      // Tall, smooth moulded shaft with a rolled rim and side pull loops.
      const base = new T.Vector3(shaftX, shaftY, zb + 1.8);
      const height = SHAFT_HEIGHT["rain boots"][legsVisible ? "shown" : "hidden"];
      const shaftR = (t: number) =>
        3.9 + tuck + (legsVisible ? 0.45 * smooth(0.55, 1, t) : 0);
      parts.push(
        shoe(
          "Rain boot shaft " + side,
          tube([base, base.clone().add(new T.Vector3(0, 0, height))], {
            sides: hi ? 48 : 28,
            steps: 20,
            up: new T.Vector3(1, 0, 0),
            radius: (t) =>
              shaftR(t) + (legsVisible ? 0.18 * Math.exp(-(((t - 0.97) / 0.03) ** 2)) : 0),
          }),
        ),
      );
      if (legsVisible) {
        const topZ = base.z + height;
        for (const s of [-1, 1]) {
          const p = new T.Vector3(cx + s * (shaftR(1) - 0.1), base.y, topZ - 0.6);
          parts.push(
            shoe(
              "Rain boot pull loop " + side + s,
              tube(
                [
                  p.clone().add(new T.Vector3(-s * 0.3, -0.9, -1.4)),
                  p.clone().add(new T.Vector3(s * 0.4, -0.7, 0.6)),
                  p.clone().add(new T.Vector3(s * 0.4, 0.7, 0.6)),
                  p.clone().add(new T.Vector3(-s * 0.3, 0.9, -1.4)),
                ],
                { sides: 10, steps: 14, radius: () => 0.45, aspect: () => 1.6 },
              ),
            ),
          );
        }
      }
    }
    if (style === "slip-ons") {
      // Elastic side gores flanking the opening, and a contrast toe line.
      for (const u0 of [0.93, 0.57]) {
        parts.push(
          trim(
            "Elastic gore " + side + u0,
            slab({
              nu: 10,
              nv: 6,
              sample: (s, t) => {
                const u = u0 + (s - 0.5) * 0.06,
                  v = lerp(0.55, 0.9, t);
                const p = dome(u, v),
                  n = p
                    .clone()
                    .sub(new T.Vector3(cx, apexY, zb))
                    .normalize();
                const rib = 0.08 * Math.max(0, Math.cos(s * Math.PI * 8));
                return {
                  outer: p.clone().addScaledVector(n, 0.18 + rib),
                  inner: p.clone().addScaledVector(n, -0.6),
                };
              },
            }),
          ),
        );
      }
      parts.push(
        trim(
          "Toe stitch line " + side,
          tube(
            Array.from({ length: 9 }, (_, i) => {
              const a = Math.PI + (i / 8) * Math.PI;
              return onUpper(
                cx + Math.cos(a) * 3.3,
                apexY - 6.2 + Math.sin(a) * 4.1,
                0.12,
              );
            }),
            { sides: 8, steps: 24, radius: () => 0.24, roundStart: 0.1, roundEnd: 0.1 },
          ),
        ),
      );
    }
    if (style === "casual") {
      // Penny strap across the vamp and a raised moc-toe seam.
      parts.push(
        shoe(
          "Loafer strap " + side,
          tube(
            [-3.1, -1.6, 0, 1.6, 3.1].map((x, j) =>
              onUpper(
                cx + x * 0.98,
                apexY - 3.4 - (j === 2 ? 0.2 : 0),
                j === 0 || j === 4 ? -0.3 : 0.32,
              ),
            ),
            {
              sides: 12,
              steps: 20,
              up: new T.Vector3(0, 0, 1),
              radius: () => 0.5,
              aspect: () => 0.6,
            },
          ),
        ),
      );
      const moc = Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI + (i / 8) * Math.PI;
        return onUpper(
          cx + Math.cos(a) * 2.1,
          apexY - 7.2 + Math.sin(a) * 2.8,
          0.18,
        );
      });
      parts.push(
        shoe(
          "Moc toe seam " + side,
          tube(moc, {
            sides: 8,
            steps: 24,
            radius: () => 0.28,
            roundStart: 0.1,
            roundEnd: 0.1,
          }),
        ),
      );
    }
  }
  return parts;
}
