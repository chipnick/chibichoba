import * as T from "three";
import { CharacterConfig } from "../types/config";
import { PrintZone, zoneCentre, zoneSize } from "./zones";
type Print = NonNullable<CharacterConfig["prints"][keyof CharacterConfig["prints"]]>;
const GRID = 18;
/** Meshes a decal may sit on: the garment (fabric or trim), procedural or kit. */
function garment(root: T.Object3D) {
  const list: T.Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.userData.decal) return;
    const slot = o.userData.materialSlot ?? (Array.isArray(o.material) ? o.material[0] : o.material)?.name;
    if (o.userData.finish === "Clothing" || slot === "fabric" || slot === "trim") list.push(o);
  });
  return list;
}
/**
 * A thin curved patch that follows the garment: a grid on the zone plane is
 * shot along the zone's direction onto the garment and lifted 0.06 mm along
 * the surface normal. The print's scale, rotation, offset and mirror are baked
 * into the UVs, so the garment geometry is never touched.
 */
export function buildDecal(
  root: T.Object3D,
  zone: PrintZone,
  print: Print,
  c: CharacterConfig,
  texture: T.Texture,
): T.Mesh | undefined {
  root.updateMatrixWorld(true);
  const targets = garment(root);
  if (!targets.length) return undefined;
  const [zw, zh] = zoneSize(zone, c);
  const [cx, cz] = zoneCentre(zone, c);
  const side = Math.min(zw, zh) * print.scale;
  const ox = cx + (print.offsetX * zw) / 2,
    oz = cz + (print.offsetY * zh) / 2;
  const rot = (print.rotation * Math.PI) / 180;
  const dir = new T.Vector3(...zone.dir);
  const ray = new T.Raycaster();
  const positions: number[] = [],
    uvs: number[] = [],
    ok: boolean[] = [];
  const reach = side * 0.75 + 2; // the patch covers the rotated square
  for (let j = 0; j <= GRID; j++)
    for (let i = 0; i <= GRID; i++) {
      const lx = ((i / GRID) * 2 - 1) * reach,
        lz = ((j / GRID) * 2 - 1) * reach;
      const wx = ox + lx,
        wz = oz + lz;
      const origin = root.localToWorld(new T.Vector3(wx, -dir.y * 40, wz));
      const rd = root.localToWorld(new T.Vector3(wx, 0, wz).add(dir)).sub(root.localToWorld(new T.Vector3(wx, 0, wz))).normalize();
      ray.set(origin, rd);
      const hit = ray.intersectObjects(targets, false)[0];
      if (!hit) {
        positions.push(wx, 0, wz);
        uvs.push(0, 0);
        ok.push(false);
        continue;
      }
      const n = (hit.face?.normal.clone() ?? new T.Vector3(0, 0, 1))
        .transformDirection(hit.object.matrixWorld)
        .normalize();
      if (n.dot(rd) > 0) n.negate();
      const p = root.worldToLocal(hit.point.clone().addScaledVector(n, 0.06));
      positions.push(p.x, p.y, p.z);
      const a = Math.cos(-rot) * lx - Math.sin(-rot) * lz,
        b = Math.sin(-rot) * lx + Math.cos(-rot) * lz;
      const u = a / side + 0.5;
      uvs.push(print.mirror ? 1 - u : u, b / side + 0.5);
      ok.push(true);
    }
  const index: number[] = [];
  const at = (i: number, j: number) => j * (GRID + 1) + i;
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (q.some((k) => !ok[k])) continue;
      // Wind so the face looks along -dir (towards the viewer of this zone).
      if (dir.y > 0) index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      else index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  if (!index.length) return undefined;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      map: texture,
      transparent: true,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  mesh.userData.decal = true;
  mesh.name = "Print " + zone.id;
  return mesh;
}
