import * as T from "three";
import { CharacterConfig } from "../types/config";
import { CharacterPreset, applyPreset } from "../presets/catalog";
import { createPreviewModel } from "./model";
import { levels } from "../geometry/body";
// One renderer, one queued job: no per-card WebGL contexts. Cache is bounded and color-aware.
let renderer: T.WebGLRenderer | undefined;
let queue = Promise.resolve();
const cache = new Map<string, string>();
export function thumbnailKey(c: CharacterConfig, p: CharacterPreset) {
  return p.id + JSON.stringify(c);
}
export function renderThumbnail(
  c: CharacterConfig,
  p: CharacterPreset,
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
          if (!renderer) {
            renderer = new T.WebGLRenderer({
              antialias: true,
              alpha: false,
              preserveDrawingBuffer: true,
            });
            renderer.setSize(240, 240);
            renderer.setPixelRatio(1);
            renderer.outputColorSpace = T.SRGBColorSpace;
            renderer.toneMapping = T.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.3;
          }
          const scene = new T.Scene();
          scene.background = new T.Color("#edece3");
          scene.add(new T.AmbientLight("#fff5e7", 2.1));
          const keylight = new T.DirectionalLight("#fff6e6", 3.3);
          keylight.position.set(-60, -100, 150);
          scene.add(keylight);
          const rim = new T.DirectionalLight("#e8efff", 2);
          rim.position.set(70, 70, 110);
          scene.add(rim);
          const model = await createPreviewModel(
            candidate,
            "preview",
            p.previewAdapter,
          );
          try {
            scene.add(model.object);
            const l = levels(candidate);
            const camera = new T.PerspectiveCamera(29, 1, 0.1, 700);
            camera.up.set(0, 0, 1);
            const portrait = p.thumbnail === "portrait",
              outfit = p.thumbnail === "outfit";
            const target =
              p.group === "base"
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
            const distance =
              p.group === "base"
                ? 112
                : p.group === "shoes"
                  ? 85
                  : p.group === "bottoms"
                    ? 112
                    : portrait
                      ? p.group === "hair"
                        ? 158
                        : 130
                      : outfit
                        ? 170
                        : 235;
            camera.position.set(
              distance * 0.19,
              -distance,
              target + distance * (p.group === "base" ? 0.75 : 0.1),
            );
            camera.lookAt(0, 0, target);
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
  renderer?.dispose();
  renderer = undefined;
  cache.clear();
}

if (import.meta.hot) import.meta.hot.dispose(disposeThumbnailRenderer);
