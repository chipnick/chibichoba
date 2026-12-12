import { Logger, NodeIO } from "@gltf-transform/core";
import {
  EXTMeshoptCompression,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import { weld, simplify, meshopt } from "@gltf-transform/functions";
import {
  MeshoptEncoder,
  MeshoptDecoder,
  MeshoptSimplifier,
} from "meshoptimizer";
/**
 * Preview delivery for imported components (engine 7.1).
 *
 * The preview GLB is welded, optionally simplified, quantized
 * (KHR_mesh_quantization: 14-bit positions, 8-bit normals) and
 * meshopt-compressed (EXT_meshopt_compression). three's GLTFLoader decodes
 * it with the meshopt decoder shipped in `three/examples/jsm/libs`.
 * Production solids (`.meshbin`) are not touched: printing always uses the
 * full-resolution geometry.
 */
export type CompressOptions = {
  /** Target share of vertices to keep (0–1). Omit to skip simplification. */
  ratio?: number;
  /** Simplification error limit as a fraction of each mesh's radius. */
  error?: number;
};
/**
 * Main viewport: no simplification, quantization and meshopt only (~6x
 * smaller, visually identical). Even an error-bounded meshopt simplification
 * (1e-4) crumpled the rolled collar rim and blotched the rib hem of the
 * sculpted jacket in a side-by-side render, so the full mesh is kept.
 */
export const PREVIEW_LOD: CompressOptions = {};
/** Card thumbnails (240 px): about a tenth of the triangles. */
export const THUMBNAIL_LOD: CompressOptions = { ratio: 0.1, error: 0.004 };
/**
 * Expands a compressed component GLB back to plain float buffers, for tools
 * without a meshopt decoder (Blender's glTF importer, `render_compare.py`).
 * Quantization stays (KHR_mesh_quantization is widely supported).
 */
export async function decompressGLB(glb: ArrayBuffer | Uint8Array) {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const document = await io.readBinary(
    glb instanceof Uint8Array ? glb : new Uint8Array(glb),
  );
  document.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const extension of document.getRoot().listExtensionsUsed())
    if (extension.extensionName === EXTMeshoptCompression.EXTENSION_NAME)
      extension.dispose();
  return io.writeBinary(document);
}
export async function compressGLB(
  glb: ArrayBuffer | Uint8Array,
  options: CompressOptions = {},
) {
  await Promise.all([
    MeshoptEncoder.ready,
    MeshoptDecoder.ready,
    MeshoptSimplifier.ready,
  ]);
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({
      "meshopt.encoder": MeshoptEncoder,
      "meshopt.decoder": MeshoptDecoder,
    });
  const document = await io.readBinary(
    glb instanceof Uint8Array ? glb : new Uint8Array(glb),
  );
  document.setLogger(new Logger(Logger.Verbosity.WARN));
  const transforms = [weld()];
  if (options.ratio !== undefined)
    transforms.push(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: options.ratio,
        error: options.error ?? 0.0004,
      }),
    );
  transforms.push(
    meshopt({
      encoder: MeshoptEncoder,
      level: "high",
      quantizePosition: 14,
      quantizeNormal: 8,
    }),
  );
  await document.transform(...transforms);
  const out = await io.writeBinary(document);
  // A standalone ArrayBuffer (hashing and writing must not see a larger pool).
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
