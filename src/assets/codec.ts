import * as T from "three";
import { Part } from "../geometry/primitives/solids";
/** Bounded, versioned, little-endian container of individual closed production solids. */
export function encodeMeshParts(parts: Part[]): ArrayBuffer {
  const chunks: {
    position: number[];
    index: number[];
    name: string;
    category: string;
    color: string;
    materialSlot?: string;
  }[] = parts.map((p) => ({
    name: p.name,
    category: p.category,
    color: p.color,
    materialSlot: p.materialSlot,
    position: Array.from(p.geometry.attributes.position.array),
    index: p.geometry.index
      ? Array.from(p.geometry.index.array)
      : Array.from(
          { length: p.geometry.attributes.position.count },
          (_, i) => i,
        ),
  }));
  const json = new TextEncoder().encode(
    JSON.stringify(
      chunks.map(({ position, index, ...p }) => ({
        ...p,
        vertices: position.length,
        indices: index.length,
      })),
    ),
  );
  const headerSize = Math.ceil((12 + json.length) / 4) * 4;
  const size =
    headerSize +
    chunks.reduce((n, c) => n + (c.position.length + c.index.length) * 4, 0);
  const out = new ArrayBuffer(size),
    view = new DataView(out);
  view.setUint32(0, 0x49424843, true);
  view.setUint32(4, 1, true);
  view.setUint32(8, json.length, true);
  new Uint8Array(out, 12, json.length).set(json);
  let offset = headerSize;
  for (const c of chunks) {
    new Float32Array(out, offset, c.position.length).set(c.position);
    offset += c.position.length * 4;
    new Uint32Array(out, offset, c.index.length).set(c.index);
    offset += c.index.length * 4;
  }
  return out;
}
export function decodeMeshParts(buffer: ArrayBuffer): Part[] {
  if (buffer.byteLength < 12 || buffer.byteLength > 100_000_000)
    throw Error("Invalid production asset size");
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x49424843 || view.getUint32(4, true) !== 1)
    throw Error("Unsupported production asset format");
  const length = view.getUint32(8, true);
  if (length > 1_000_000 || 12 + length > buffer.byteLength)
    throw Error("Invalid asset header");
  const metadata = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 12, length)),
  ) as {
    name: string;
    category: string;
    color: string;
    materialSlot?: string;
    vertices: number;
    indices: number;
  }[];
  if (!Array.isArray(metadata) || metadata.length > 500)
    throw Error("Invalid asset parts");
  const parts: Part[] = [];
  let offset = Math.ceil((12 + length) / 4) * 4;
  try {
    for (const p of metadata) {
      if (
        !Number.isSafeInteger(p.vertices) ||
        !Number.isSafeInteger(p.indices) ||
        p.vertices < 9 ||
        p.vertices % 3 ||
        p.indices < 3 ||
        p.indices % 3 ||
        offset + (p.vertices + p.indices) * 4 > buffer.byteLength
      )
        throw Error("Invalid asset geometry");
      const g = new T.BufferGeometry();
      g.setAttribute(
        "position",
        new T.BufferAttribute(
          new Float32Array(buffer.slice(offset, offset + p.vertices * 4)),
          3,
        ),
      );
      offset += p.vertices * 4;
      g.setIndex(
        new T.BufferAttribute(
          new Uint32Array(buffer.slice(offset, offset + p.indices * 4)),
          1,
        ),
      );
      offset += p.indices * 4;
      if (
        [...g.attributes.position.array].some((v) => !Number.isFinite(v)) ||
        [...g.index!.array].some((v) => v >= g.attributes.position.count)
      ) {
        g.dispose();
        throw Error("Invalid asset vertices or triangle indices");
      }
      g.computeVertexNormals();
      parts.push({
        name: p.name,
        category: p.category,
        color: p.color,
        materialSlot: p.materialSlot,
        geometry: g,
      });
    }
    if (offset !== buffer.byteLength)
      throw Error("Unexpected asset trailing bytes");
    return parts;
  } catch (error) {
    parts.forEach((p) => p.geometry.dispose());
    throw error;
  }
}
