import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CharacterConfig } from "../types/config";
import { generateCharacter, disposeParts } from "../geometry/assembly";
import { levels } from "../geometry/body";
import { Part, Quality } from "../geometry/primitives/solids";
import {
  componentFor,
  componentCompatible,
  componentCategories,
} from "./registry";
import { ComponentAsset } from "./schema";
import { decodeMeshParts } from "./codec";
export type AssetResolver = (url: string) => Promise<ArrayBuffer>;
export const defaultAssetResolver: AssetResolver = async (url) => {
  if (!/^\/components\/[a-z0-9-]+\.(glb|meshbin|webp)$/.test(url))
    throw Error("Invalid component asset path");
  if (typeof process !== "undefined" && process.versions?.node) {
    const { readFile } = await import("node:fs/promises");
    const bytes = await readFile(process.cwd() + "/public" + url);
    return bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
  }
  const response = await fetch(url);
  if (!response.ok)
    throw Error(`Component could not be loaded (${response.status})`);
  return response.arrayBuffer();
};
const bytesCache = new Map<string, Promise<ArrayBuffer>>();
export async function assetBytes(
  url: string,
  expectedHash: string,
  resolver: AssetResolver = defaultAssetResolver,
) {
  const key = expectedHash + url;
  let pending = bytesCache.get(key);
  if (!pending) {
    pending = resolver(url)
      .then(async (bytes) => {
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        const hash = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        if (hash !== expectedHash) throw Error("Component checksum mismatch");
        return bytes;
      })
      .catch((e) => {
        bytesCache.delete(key);
        throw e;
      });
    bytesCache.set(key, pending);
    while (bytesCache.size > 32)
      bytesCache.delete(bytesCache.keys().next().value!);
  }
  return pending;
}
export function assetTransform(asset: ComponentAsset, c: CharacterConfig) {
  const l = levels(c),
    h = asset.compatibility.referenceHead;
  const scale =
    ["Head", "Hair", "Face"].includes(asset.category) &&
    asset.compatibility.headScalable
      ? new T.Vector3(
          c.head.width / h.width,
          c.head.depth / h.depth,
          c.head.height / h.height,
        )
      : new T.Vector3(1, 1, 1);
  const position = new T.Vector3(...asset.attachment.position);
  position.z += {
    HAIR_SOCKET: l.headZ,
    HEAD_SOCKET: l.neck,
    NECK_SOCKET: l.neck,
    WAIST_SOCKET: l.waist,
    BASE_SOCKET: c.base.height,
  }[asset.attachment.socket];
  return new T.Matrix4().compose(
    position,
    new T.Quaternion().setFromEuler(new T.Euler(...asset.attachment.rotation)),
    scale,
  );
}
export function selectedAssets(c: CharacterConfig) {
  return componentCategories
    .map((category) => componentFor(c, category))
    .filter((a): a is ComponentAsset => !!a && componentCompatible(a, c));
}
export async function productionCharacter(
  c: CharacterConfig,
  q: Quality = "export",
  resolver: AssetResolver = defaultAssetResolver,
) {
  const assets = selectedAssets(c),
    replaced = new Set(assets.map((a) => a.category));
  const parts = generateCharacter(c, q);
  const keep = parts.filter(
    (p) => !replaced.has(p.category as (typeof assets)[number]["category"]),
  );
  disposeParts(
    parts.filter((p) =>
      replaced.has(p.category as (typeof assets)[number]["category"]),
    ),
  );
  try {
    for (const a of assets) {
      const decoded = decodeMeshParts(
        await assetBytes(a.production.url, a.production.sha256, resolver),
      );
      const matrix = assetTransform(a, c);
      for (const p of decoded) {
        p.geometry.applyMatrix4(matrix);
        keep.push(p);
      }
    }
    return keep;
  } catch (error) {
    disposeParts(keep);
    throw error;
  }
}
export async function loadPreviewComponent(
  asset: ComponentAsset,
  c: CharacterConfig,
  resolver: AssetResolver = defaultAssetResolver,
) {
  const bytes = await assetBytes(
    asset.preview.url,
    asset.preview.sha256,
    resolver,
  );
  const gltf = await new GLTFLoader().parseAsync(bytes, "");
  const object = new T.Group();
  object.add(gltf.scene);
  object.applyMatrix4(assetTransform(asset, c));
  return object;
}
