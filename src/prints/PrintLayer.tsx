import { useEffect } from "react";
import * as T from "three";
import { CharacterConfig } from "../types/config";
import { buildDecal } from "./decal";
import { printUrl } from "./source";
import { zoneById } from "./zones";
const textures = new Map<string, Promise<T.Texture>>();
function load(url: string) {
  let t = textures.get(url);
  if (!t)
    textures.set(
      url,
      (t = new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 768;
          const g = canvas.getContext("2d")!;
          const k = Math.min(768 / (img.naturalWidth || 768), 768 / (img.naturalHeight || 768));
          const w = (img.naturalWidth || 768) * k,
            h = (img.naturalHeight || 768) * k;
          g.drawImage(img, (768 - w) / 2, (768 - h) / 2, w, h);
          const tex = new T.CanvasTexture(canvas);
          tex.colorSpace = T.SRGBColorSpace;
          tex.anisotropy = 8;
          resolve(tex);
        };
        img.onerror = () => reject(new Error("Print image could not be read"));
        img.src = url;
      })),
    );
  return t;
}
/** Adds the print decals to a built figurine (no geometry rebuild). */
export function usePrintDecals(root: T.Object3D | undefined, config: CharacterConfig, revision: unknown) {
  const key = JSON.stringify(config.prints) + "|" + config.clothing.style + "|" + config.body.torsoWidth + "|" + config.body.height + "|" + config.body.legLength;
  useEffect(() => {
    if (!root) return;
    let live = true;
    const added: T.Mesh[] = [];
    (async () => {
      for (const [id, print] of Object.entries(config.prints)) {
        const zone = zoneById.get(id as never);
        if (!zone || !print) continue;
        const url = printUrl(print.assetId, { tint: print.tint, accent: print.accent });
        if (!url) continue;
        try {
          const tex = await load(url);
          if (!live) return;
          const mesh = buildDecal(root, zone, print, config, tex);
          if (mesh) {
            root.add(mesh);
            added.push(mesh);
          }
        } catch {
          /* an unreadable image simply shows nothing */
        }
      }
    })();
    return () => {
      live = false;
      for (const m of added) {
        root.remove(m);
        m.geometry.dispose();
        (m.material as T.Material).dispose();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, key, revision]);
}
