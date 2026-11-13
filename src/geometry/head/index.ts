import { CharacterConfig } from "../../types/config";
import { ellipsoid, part, Quality } from "../primitives/solids";
export function headPoint(h: CharacterConfig["head"], x: number, z: number) {
  let nz = z / (h.height / 2);
  for (let i = 0; i < 6; i++)
    nz = z / (h.height / 2) - h.chinRoundness * 0.025 * (1 - nz * nz);
  const lower = Math.max(0, -nz);
  const fx =
    (1 - (1 - h.jawWidth) * lower * 0.8) *
    (1 + h.cheekFullness * 0.12 * Math.exp(-(((nz + 0.25) / 0.3) ** 2))) *
    (1 + h.foreheadSize * 0.04 * Math.max(0, nz));
  return (
    (-h.depth / 2) *
    Math.sqrt(Math.max(0.02, 1 - (x / ((h.width / 2) * fx)) ** 2 - nz * nz)) *
    (1 + (h.roundness - 0.5) * 0.08)
  );
}
export function generateHead({
  head: h,
  z,
  skin,
  q,
}: {
  head: CharacterConfig["head"];
  z: number;
  skin: string;
  q: Quality;
}) {
  return [
    part(
      "Sculpted head",
      "Head",
      ellipsoid([0, 0, z], [h.width / 2, h.depth / 2, h.height / 2], q, (p) => {
        const lower = Math.max(0, -p.z);
        p.x *= 1 - (1 - h.jawWidth) * lower * 0.8;
        p.x *=
          1 + h.cheekFullness * 0.12 * Math.exp(-(((p.z + 0.25) / 0.3) ** 2));
        p.y *= 1 + (h.roundness - 0.5) * 0.08;
        p.z += h.chinRoundness * 0.025 * (1 - p.z * p.z);
        p.x *= 1 + h.foreheadSize * 0.04 * Math.max(0, p.z);
      }),
      skin,
    ),
  ];
}
