import { MeshoptEncoder } from "meshoptimizer";
import { Part } from "../src/geometry/primitives/solids";
import { MESH_MAGIC, MeshPartMetaV2 } from "../src/assets/codec";
/**
 * Encode production solids as container version 2 (see src/assets/codec.ts):
 * 16-bit positions per part bounding box, meshopt vertex and index codecs.
 */
export async function encodeMeshPartsV2(parts: Part[]): Promise<ArrayBuffer> {
  await MeshoptEncoder.ready;
  const streams: Uint8Array[] = [];
  const meta: MeshPartMetaV2[] = parts.map((p) => {
    const g = p.geometry,
      a = g.attributes.position,
      n = a.count;
    const index = g.index
      ? Uint32Array.from(g.index.array as ArrayLike<number>)
      : Uint32Array.from({ length: n }, (_, i) => i);
    const min = [Infinity, Infinity, Infinity] as [number, number, number],
      max = [-Infinity, -Infinity, -Infinity] as [number, number, number];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const v = a.getComponent(i, k);
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    const q = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const span = max[k] - min[k] || 1;
        q[i * 4 + k] = Math.round(((a.getComponent(i, k) - min[k]) / span) * 65535);
      }
    const v = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), n, 8);
    const ix = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4);
    streams.push(v, ix);
    return {
      name: p.name,
      category: p.category,
      color: p.color,
      materialSlot: p.materialSlot,
      vertices: n,
      indices: index.length,
      min,
      max,
      vbytes: v.byteLength,
      ibytes: ix.byteLength,
    };
  });
  const json = new TextEncoder().encode(JSON.stringify(meta));
  const header = Math.ceil((12 + json.length) / 4) * 4;
  let size = header;
  for (let i = 0; i < streams.length; i += 2)
    size = Math.ceil((size + streams[i].byteLength + streams[i + 1].byteLength) / 4) * 4;
  const out = new ArrayBuffer(size),
    view = new DataView(out),
    bytes = new Uint8Array(out);
  view.setUint32(0, MESH_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, json.length, true);
  bytes.set(json, 12);
  let offset = header;
  for (let i = 0; i < streams.length; i += 2) {
    bytes.set(streams[i], offset);
    offset += streams[i].byteLength;
    bytes.set(streams[i + 1], offset);
    offset += streams[i + 1].byteLength;
    offset = Math.ceil(offset / 4) * 4;
  }
  return out;
}
