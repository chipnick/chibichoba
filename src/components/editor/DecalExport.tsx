import { useState } from "react";
import { CharacterConfig } from "../../types/config";
import { buildDecalFiles, buildDecalZip, DecalEntry } from "../../prints/export";
import { printUrl } from "../../prints/source";
/** Draws one print at the given dpi (transparent PNG), mirrored when asked. */
async function rasterize(e: DecalEntry, dpi: number) {
  const px = Math.max(8, Math.round((e.sizeMm / 25.4) * dpi));
  const img = new Image();
  img.src = printUrl(e.assetId, { tint: e.tint, accent: e.accent }) ?? "";
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const g = canvas.getContext("2d")!;
  if (e.mirror) g.setTransform(-1, 0, 0, 1, px, 0);
  const k = Math.min(px / (img.naturalWidth || px), px / (img.naturalHeight || px));
  const w = (img.naturalWidth || px) * k,
    h = (img.naturalHeight || px) * k;
  g.drawImage(img, (px - w) / 2, (px - h) / 2, w, h);
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(Error("PNG failed"))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}
export function DecalExport({ config }: { config: CharacterConfig }) {
  const [mirror, setMirror] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const placed = Object.keys(config.prints).length;
  const run = async () => {
    setBusy(true);
    setMessage("");
    try {
      const files = await buildDecalFiles(config, { mirror, rasterize });
      const url = URL.createObjectURL(new Blob([buildDecalZip(files) as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "chibi-decals.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed");
    }
    setBusy(false);
  };
  return (
    <section className="parts-export" aria-label="Decal export">
      <h3>Export decals</h3>
      <p>A4 sheet at 1:1 with cut lines and registration marks, a 600 dpi PNG and a template for every zone.</p>
      <label className="parts-gap">
        <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
        <span>Mirror the artwork (water-slide decals are printed reversed)</span>
      </label>
      <button className="primary-button" disabled={busy || !placed} onClick={run}>
        {busy ? "Preparing…" : placed ? "Export decals (ZIP)" : "Place a print first"}
      </button>
      {message && <p role="status" className="parts-status">{message}</p>}
    </section>
  );
}
