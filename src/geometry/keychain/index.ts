import * as T from "three";
import { part, Part, Quality } from "../primitives/solids";
/**
 * Keychain loop: a printed eyelet standing on the crown, its hole facing
 * front-to-back so a split ring, clasp or carabiner threads through it and
 * the figure hangs facing forward. The metal hardware itself is bought, so it
 * exists only in the preview (see components/viewport/KeychainHardware.tsx).
 *
 * The crown is found on the finished figure (recipe parts and kit components
 * alike) by casting a ray down the head axis, so the loop sits on whatever is
 * on top: hair, a bun, a beanie or a cap.
 */
export const LOOP = {
  /** Ring radius to the tube centre (mm). */
  radius: 3,
  /** Tube radius: a 3.7 mm hole takes 1-1.2 mm split-ring wire. */
  tube: 1.15,
  /** How deep the loop sinks into the crown. */
  sink: 1.6,
};
/** Highest surface point on the vertical axis through (x, y). */
export function crownPoint(objects: T.Object3D[], x = 0, y = 0) {
  const ray = new T.Raycaster(
    new T.Vector3(x, y, 1000),
    new T.Vector3(0, 0, -1),
  );
  const hit = ray.intersectObjects(objects, true)[0];
  return hit ? { point: hit.point.clone(), object: hit.object } : undefined;
}
/** Crown of a production part set (geometry already in figure coordinates). */
export function crownOfParts(parts: Part[]) {
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const meshes = parts
    .filter((p) => p.operation !== "subtract")
    .map((p) => new T.Mesh(p.geometry, material));
  const hit = crownPoint(meshes);
  material.dispose();
  return hit?.point;
}
/** Centre of the loop's hole, where the hardware threads through. */
export function loopCenter(crown: T.Vector3) {
  return crown.clone().add(new T.Vector3(0, 0, LOOP.radius + LOOP.tube - LOOP.sink));
}
export function generateLoop(crown: T.Vector3, q: Quality, color = "#8a6a55"): Part[] {
  const hi = q === "export",
    center = loopCenter(crown);
  const ring = new T.TorusGeometry(LOOP.radius, LOOP.tube, hi ? 20 : 14, hi ? 64 : 40);
  // The torus is built around +Z; turn it so the hole faces front/back.
  ring.rotateX(Math.PI / 2);
  ring.translate(center.x, center.y, center.z);
  // A short boss rooted in the crown carries the ring.
  const boss = new T.CylinderGeometry(1.9, 2.2, 3.1, hi ? 32 : 20, 1);
  boss.rotateX(Math.PI / 2);
  boss.translate(crown.x, crown.y, crown.z - 0.65);
  return [
    part("Keychain loop", "Keychain", ring, color),
    part("Keychain loop boss", "Keychain", boss, color),
  ];
}
