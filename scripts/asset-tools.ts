import * as T from "three";
import { Part } from "../src/geometry/primitives/solids";
/** Minimal standards-compliant GLB 2 writer for baked solid meshes and named material slots.
 * No textures, skins, cameras or third-party character geometry are synthesized here. */
export function writeGLB(parts: Part[]): ArrayBuffer {
  const chunks: Uint8Array[] = [],
    bufferViews: unknown[] = [],
    accessors: unknown[] = [],
    meshes: unknown[] = [],
    nodes: unknown[] = [],
    materials: unknown[] = [],
    materialMap = new Map<string, number>();
  let offset = 0;
  const append = (array: Float32Array | Uint32Array, target: number) => {
    const view = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: offset,
      byteLength: array.byteLength,
      target,
    });
    chunks.push(
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
    );
    offset += array.byteLength;
    return view;
  };
  for (const part of parts) {
    const g = part.geometry;
    g.computeVertexNormals();
    g.computeBoundingBox();
    const b = g.boundingBox!,
      p = new Float32Array(g.attributes.position.array),
      n = new Float32Array(g.attributes.normal.array),
      index = g.index
        ? new Uint32Array(g.index.array)
        : Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
    const positionView = append(p, 34962),
      normalView = append(n, 34962),
      indexView = append(index, 34963);
    const position = accessors.length;
    accessors.push({
      bufferView: positionView,
      componentType: 5126,
      count: p.length / 3,
      type: "VEC3",
      min: b.min.toArray(),
      max: b.max.toArray(),
    });
    const normal = accessors.length;
    accessors.push({
      bufferView: normalView,
      componentType: 5126,
      count: n.length / 3,
      type: "VEC3",
    });
    const indices = accessors.length;
    accessors.push({
      bufferView: indexView,
      componentType: 5125,
      count: index.length,
      type: "SCALAR",
    });
    const key = part.materialSlot ?? part.color;
    let material = materialMap.get(key);
    if (material === undefined) {
      material = materials.length;
      materialMap.set(key, material);
      const color = new T.Color(part.color);
      materials.push({
        name: key,
        pbrMetallicRoughness: {
          baseColorFactor: [color.r, color.g, color.b, 1],
          metallicFactor: 0,
          roughnessFactor: 0.75,
        },
      });
    }
    meshes.push({
      name: part.name,
      primitives: [
        {
          attributes: { POSITION: position, NORMAL: normal },
          indices,
          material,
          mode: 4,
        },
      ],
    });
    nodes.push({
      name: part.name,
      mesh: meshes.length - 1,
      extras: { materialSlot: part.materialSlot ?? "", partName: part.name },
    });
  }
  const json = {
    asset: { version: "2.0", generator: "Chibi Studio component authoring 3" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  const encoded = new TextEncoder().encode(JSON.stringify(json)),
    jsonSize = Math.ceil(encoded.length / 4) * 4,
    binSize = Math.ceil(offset / 4) * 4,
    size = 12 + 8 + jsonSize + 8 + binSize,
    out = new ArrayBuffer(size),
    v = new DataView(out);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, size, true);
  v.setUint32(12, jsonSize, true);
  v.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, jsonSize).fill(32);
  new Uint8Array(out, 20, encoded.length).set(encoded);
  let cursor = 20 + jsonSize;
  v.setUint32(cursor, binSize, true);
  v.setUint32(cursor + 4, 0x004e4942, true);
  cursor += 8;
  for (const chunk of chunks) {
    new Uint8Array(out, cursor, chunk.length).set(chunk);
    cursor += chunk.length;
  }
  return out;
}
