import * as T from "three";
import { useEffect, useMemo } from "react";
import { CharacterConfig } from "../../types/config";
import { tube } from "../../geometry/primitives/surface";
import { LOOP } from "../../geometry/keychain";
/**
 * Bought metal hardware threaded through the printed crown loop. Preview
 * only: it is never part of the print. Built in figure coordinates (mm, Z up,
 * front -Y) and hung from the top inner edge of the loop's hole, the way the
 * figure actually hangs.
 */
type Hardware = CharacterConfig["keychain"]["hardware"];
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
function ring(radius: number, wire: number, center: T.Vector3) {
  const g = new T.TorusGeometry(radius, wire, 12, 72);
  // Around X: the ring's plane holds the hole's front-back axis.
  g.rotateY(Math.PI / 2);
  g.translate(center.x, center.y, center.z);
  return g;
}
function loop(points: T.Vector3[], wire: number) {
  return tube(new T.CatmullRomCurve3(points, true, "centripetal"), {
    sides: 12,
    steps: 120,
    radius: () => wire,
  });
}
function build(hardware: Hardware, anchor: T.Vector3) {
  // Lowest point a wire of radius w can take inside the hole, hanging.
  const rest = (w: number) => anchor.z + (LOOP.radius - LOOP.tube) - w;
  const out: { geometry: T.BufferGeometry; accent?: boolean }[] = [];
  if (hardware === "split ring") {
    const R = 8.5,
      w = 0.55,
      z = rest(w) + R;
    for (const dx of [-0.58, 0.58])
      out.push({ geometry: ring(R, w, v(anchor.x + dx, anchor.y, z)) });
  } else if (hardware === "lobster clasp") {
    const r = 2.3,
      w = 0.45,
      z = rest(w) + r;
    out.push({ geometry: ring(r, w, v(anchor.x, anchor.y, z)) });
    // The clasp hangs from the jump ring, turned a quarter to it.
    const b = z + r - 0.4,
      x = anchor.x,
      y = anchor.y;
    out.push({
      geometry: loop(
        [
          v(x, y, b),
          v(x + 2.3, y, b + 2.6),
          v(x + 2.5, y, b + 6.5),
          v(x + 1.3, y, b + 10),
          v(x, y, b + 11),
          v(x - 1.3, y, b + 10),
          v(x - 2.5, y, b + 6.5),
          v(x - 2.3, y, b + 2.6),
        ],
        0.95,
      ),
    });
    // Spring trigger on the side, and the ring the chain or bag strap takes.
    const trigger = new T.CylinderGeometry(0.75, 0.75, 2.6, 16);
    trigger.rotateZ(Math.PI / 2);
    trigger.translate(x + 2.6, y, b + 6.5);
    out.push({ geometry: trigger, accent: true });
    out.push({ geometry: ring(1.8, 0.45, v(x, y, b + 11 + 1.6)) });
  } else {
    // Carabiner: a D threaded through the loop along the front-back axis.
    const w = 0.9,
      b = rest(w),
      x = anchor.x,
      y = anchor.y;
    out.push({
      geometry: loop(
        [
          v(x, y, b),
          v(x, y + 4.2, b + 1.6),
          v(x, y + 5, b + 10),
          v(x, y + 4.2, b + 19),
          v(x, y, b + 22.5),
          v(x, y - 3.8, b + 20),
          v(x, y - 4.4, b + 11),
          v(x, y - 3.8, b + 2.2),
        ],
        w,
      ),
      accent: true,
    });
    // Spring gate across the open side.
    const gate = tube([v(x, y - 3.2, b + 3), v(x, y - 3.9, b + 18.5)], {
      sides: 10,
      steps: 6,
      radius: () => 0.6,
      roundStart: 0.1,
      roundEnd: 0.1,
    });
    out.push({ geometry: gate });
  }
  // Swung ~35 degrees about the loop so it reads in the studio view (the wire
  // still clears the 3.7 mm hole at that angle).
  for (const p of out) {
    p.geometry.translate(-anchor.x, -anchor.y, 0);
    p.geometry.rotateZ(-0.6);
    p.geometry.translate(anchor.x, anchor.y, 0);
  }
  return out;
}
export function KeychainHardware({
  hardware,
  anchor,
}: {
  hardware: Hardware;
  anchor: T.Vector3;
}) {
  const metal = useMemo(
    () =>
      new T.MeshStandardMaterial({
        color: "#d3d6da",
        metalness: 0.7,
        roughness: 0.26,
      }),
    [],
  );
  const accent = useMemo(
    () =>
      new T.MeshStandardMaterial({
        color: "#c96f4a",
        metalness: 0.45,
        roughness: 0.35,
      }),
    [],
  );
  const pieces = useMemo(() => build(hardware, anchor), [hardware, anchor]);
  useEffect(() => () => pieces.forEach((p) => p.geometry.dispose()), [pieces]);
  useEffect(
    () => () => {
      metal.dispose();
      accent.dispose();
    },
    [metal, accent],
  );
  return (
    <group>
      {pieces.map((p, i) => (
        <mesh
          key={i}
          geometry={p.geometry}
          material={p.accent && hardware === "carabiner" ? accent : metal}
          castShadow
        />
      ))}
    </group>
  );
}
