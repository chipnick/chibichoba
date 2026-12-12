import * as T from "three";
import { CharacterConfig } from "../types/config";
import { CharacterPreset, applyPreset } from "../presets/catalog";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createPreviewModel, applyFinish } from "./model";
import { levels } from "../geometry/body";
import { gearFrame, GearSlot } from "../geometry/gear";
import { companionAnchor } from "../geometry/companion";
// One renderer, one queued job: no per-card WebGL contexts. Cache is bounded and color-aware.
let renderer: T.WebGLRenderer | undefined;
let envMap: T.Texture | undefined;
/** Same finish as the main viewport (its Gloss/Matte switch). */
const isGlossy = () => localStorage.getItem("chibi-gloss") !== "matte";
let queue = Promise.resolve();
const cache = new Map<string, string>();
export function thumbnailKey(c: CharacterConfig, p: CharacterPreset) {
  return p.id + (isGlossy() ? "g" : "m") + JSON.stringify(c);
}
export function renderThumbnail(
  c: CharacterConfig,
  p: CharacterPreset,
  /** A card that scrolled away or changed cancels its queued render. */
  signal?: AbortSignal,
): Promise<string> {
  const candidate = applyPreset(c, p),
    key = thumbnailKey(candidate, p);
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    queue = queue
      .catch(() => {})
      .then(async () => {
        try {
          const existing = cache.get(key);
          if (existing) {
            resolve(existing);
            return;
          }
          if (signal?.aborted) {
            reject(new DOMException("Thumbnail no longer needed", "AbortError"));
            return;
          }
          if (!renderer) {
            renderer = new T.WebGLRenderer({
              antialias: true,
              alpha: false,
              preserveDrawingBuffer: true,
            });
            renderer.setSize(280, 280);
            renderer.setPixelRatio(1);
            renderer.outputColorSpace = T.SRGBColorSpace;
            renderer.toneMapping = T.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.05;
          }
          if (!envMap) {
            const pmrem = new T.PMREMGenerator(renderer);
            const room = new RoomEnvironment();
            envMap = pmrem.fromScene(room, 0.04).texture;
            room.dispose();
            pmrem.dispose();
          }
          const scene = new T.Scene();
          scene.background = new T.Color("#e9eef5");
          scene.environment = envMap!;
          scene.environmentIntensity = 0.9;
          scene.add(new T.AmbientLight("#ffffff", 0.5));
          const keylight = new T.DirectionalLight("#ffffff", 2.4);
          keylight.position.set(-60, -100, 150);
          scene.add(keylight);
          const rim = new T.DirectionalLight("#cfe0ff", 1.6);
          rim.position.set(70, 70, 110);
          scene.add(rim);
          const model = await createPreviewModel(
            candidate,
            "preview",
            p.previewAdapter,
          );
          try {
            scene.add(model.object);
            applyFinish(model.object, isGlossy());
            const l = levels(candidate);
            const camera = new T.PerspectiveCamera(29, 1, 0.1, 700);
            camera.up.set(0, 0, 1);
            const portrait = p.thumbnail === "portrait",
              outfit = p.thumbnail === "outfit";
            // Companions are framed close, beside the shoes.
            const pet =
              p.group === "companion" && candidate.companion.kind !== "none"
                ? companionAnchor(candidate)
                : undefined;
            const cx = pet ? pet.x * 0.85 : 0;
            const target = pet
              ? l.floor + 7
              : p.group === "base"
                ? l.floor + 2
                : p.group === "shoes"
                  ? l.floor + 7
                  : p.group === "bottoms"
                    ? (l.waist + l.floor) / 2
                    : portrait
                      ? l.headZ + 1
                      : outfit
                        ? (l.waist + l.floor) / 2 + 7
                        : l.headZ * 0.65;
            const distance = pet
              ? 70
              : p.group === "companion"
                ? 190
                : p.group === "base"
                ? 112
                : p.group === "shoes"
                  ? 72
                  : p.group === "bottoms"
                    ? 112
                    : portrait
                      ? // Engine 5 head is ~0.64x the engine 4 size: frame it tighter.
                        p.group === "hair"
                        ? 112
                        : 92
                      : outfit
                        ? 170
                        : 235;
            if (p.id.startsWith("gear-")) {
              // Close on the item: at the palm, on the crown, or from behind.
              const slot = p.id.split("-")[1] as GearSlot;
              const at = new T.Vector3().setFromMatrixPosition(
                gearFrame(candidate, slot) ?? new T.Matrix4(),
              );
              const d = { hand: 62, head: 80, back: 95, neck: 62, face: 56 }[slot];
              const tz = { hand: at.z + 1, head: at.z - 5, back: at.z - 2, neck: at.z - 6, face: at.z }[slot];
              const side = slot === "back" ? 1 : -1;
              camera.position.set(at.x + d * 0.2, side * d, tz + d * 0.1);
              camera.lookAt(at.x, 0, tz);
              renderer.render(scene, camera);
              const gearUrl = renderer.domElement.toDataURL("image/webp", 0.85);
              cache.set(key, gearUrl);
              resolve(gearUrl);
              return;
            }
            camera.position.set(
              cx + distance * 0.19,
              -distance,
              target + distance * (p.group === "base" ? 0.75 : pet ? 0.3 : 0.1),
            );
            camera.lookAt(cx, 0, target);
            renderer.render(scene, camera);
            const url = renderer.domElement.toDataURL("image/webp", 0.85);
            cache.set(key, url);
            while (cache.size > 160) cache.delete(cache.keys().next().value!);
            resolve(url);
          } finally {
            model.dispose();
          }
        } catch (error) {
          reject(error);
        }
        await new Promise<void>((r) => setTimeout(r, 0));
      });
  });
}
export function disposeThumbnailRenderer() {
  envMap?.dispose();
  envMap = undefined;
  renderer?.dispose();
  renderer = undefined;
  cache.clear();
}

if (import.meta.hot) import.meta.hot.dispose(disposeThumbnailRenderer);
