import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
export function exportSTL(geometry: T.BufferGeometry) {
  const mesh = new T.Mesh(geometry);
  mesh.updateMatrixWorld(true);
  const data = new STLExporter().parse(mesh, { binary: true });
  return data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;
}
