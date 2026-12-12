import * as T from "three";
import { CharacterConfig } from "../../types/config";
import { Part, Quality } from "../primitives/solids";
import { bodyFrame } from "../anatomy/body";
import { recipeRadius } from "../accessories/carry";
import { HEAD_SCALE, eyeZ } from "../anatomy/head";
import { levels } from "../body/levels";
import { resolveFit } from "../fit";
import { gearById, GearItem, GearSlot, Prim } from "./items";
export { gearItems, gearById, gearGroups } from "./items";
export type { GearItem, GearSlot, GearGroup } from "./items";

/** Slots of the gear colors; any other recipe color is a fixed hex. */
export const GEAR_SLOTS = { gear: "gear", accent: "gearAccent" } as const;

function primGeometry(p: Prim, seg: number): T.BufferGeometry {
  let g: T.BufferGeometry;
  if (p.k === "box") g = new T.BoxGeometry(p.s[0], p.s[1], p.s[2]);
  else if (p.k === "ball") {
    g = new T.SphereGeometry(1, seg, Math.max(8, seg >> 1));
    g.scale(p.s[0], p.s[1], p.s[2]);
  } else {
    // CylinderGeometry stands along Y: top radius s[2], bottom s[0].
    g = new T.CylinderGeometry(p.s[2], p.s[0], p.s[1], seg, 1, false);
    if (p.axis === "z") g.rotateX(Math.PI / 2);
    else if (p.axis === "x") g.rotateZ(Math.PI / 2);
  }
  if (p.rot) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.rot)));
  g.translate(p.c[0], p.c[1], p.c[2]);
  return g;
}
/** Where an item sits on this figure, or undefined if it cannot (hands in pockets). */
export function gearFrame(c: CharacterConfig, slot: GearSlot): T.Matrix4 | undefined {
  const l = levels(c);
  if (slot === "head") {
    const top = l.headZ + (c.head.height / 2) * HEAD_SCALE - 0.6;
    const s = c.head.width / 40;
    return new T.Matrix4().compose(
      new T.Vector3(0, 0.4, top),
      new T.Quaternion(),
      new T.Vector3(s, s, 1),
    );
  }
  if (slot === "face") {
    const s = c.head.width / 40;
    return new T.Matrix4().compose(
      new T.Vector3(0, -(c.head.depth / 2) * HEAD_SCALE + 3, l.headZ + HEAD_SCALE * eyeZ(c.face)),
      new T.Quaternion(),
      new T.Vector3(s, 1, 1),
    );
  }
  const f = bodyFrame(c);
  if (slot === "neck") {
    const zr = f.H - 3;
    const y = f.core(zr)[2] - recipeRadius(f, -Math.PI / 2, zr) + 2;
    return new T.Matrix4().makeTranslation(0, y, f.l.waist + zr);
  }
  if (slot === "back") {
    const zr = f.H * 0.6;
    const y = f.core(zr)[2] + recipeRadius(f, Math.PI / 2, zr) - 2.6;
    return new T.Matrix4().makeTranslation(0, y, f.l.waist + zr);
  }
  if (resolveFit(c).pocketPose) return undefined;
  const a = f.arm(1),
    dir = a.wrist
      .clone()
      .sub(a.mid)
      .normalize()
      .lerp(new T.Vector3(0, -0.12, -1), 0.55)
      .normalize();
  const palm = a.wrist.clone().addScaledVector(dir, -0.6 + 2.6);
  return new T.Matrix4().makeTranslation(palm.x, palm.y, palm.z);
}
function build(item: GearItem, c: CharacterConfig, q: Quality): Part[] {
  const frame = gearFrame(c, item.slot);
  if (!frame) return [];
  const seg = q === "export" ? 32 : 20;
  return item.prims.map((p, i) => {
    const g = primGeometry(p, seg);
    g.applyMatrix4(frame);
    const slot = p.slot === "gear" || p.slot === "accent" ? GEAR_SLOTS[p.slot] : undefined;
    const color =
      p.slot === "gear" ? c.gear.color : p.slot === "accent" ? c.gear.accent : p.slot;
    return {
      name: `${item.name} ${i + 1}`,
      category: "Gear",
      geometry: g,
      color,
      materialSlot: slot,
    };
  });
}
export const SLOTS = ["hand", "head", "back", "neck", "face"] as const;
export function generateGear(p: { config: CharacterConfig; q: Quality }): Part[] {
  const out: Part[] = [];
  for (const slot of SLOTS) {
    const id = p.config.gear[slot];
    const item = id !== "none" ? gearById.get(id) : undefined;
    if (item && item.slot === slot) out.push(...build(item, p.config, p.q));
  }
  return out;
}
export function gearErrors(c: CharacterConfig) {
  const errors: string[] = [];
  for (const slot of SLOTS) {
    const id = c.gear[slot];
    if (id === "none") continue;
    const item = gearById.get(id);
    if (!item || item.slot !== slot) errors.push(`Unknown ${slot} item "${id}".`);
  }
  if (c.gear.head !== "none" && c.accessories.style !== "none" && !["glasses", "round glasses", "sunglasses", "beard"].includes(c.accessories.style))
    errors.push("A head item replaces hats: remove the hat from Details or the head item.");
  if (c.gear.face !== "none" && ["glasses", "round glasses", "sunglasses"].includes(c.accessories.style))
    errors.push("A face item replaces glasses: remove the glasses from Details or the face item.");
  if (c.gear.neck !== "none" && c.accessories.extra === "scarf")
    errors.push("A neck item and a scarf would overlap. Choose one.");
  if (c.gear.back !== "none" && c.accessories.extra === "backpack")
    errors.push("A back item and a backpack would overlap. Choose one.");
  return errors;
}
