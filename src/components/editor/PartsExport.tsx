import { useState } from "react";
import { CharacterConfig } from "../../types/config";
import { usePartsExport } from "../../printing/usePartsExport";
import { build3MF, buildStlZip } from "../../printing/exporters/parts";
function save(data: Uint8Array | ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Export block of the review dialog: one model, or one body per color. */
export function PartsExport({
  config,
  title,
  disabled,
}: {
  config: CharacterConfig;
  title: string;
  disabled?: boolean;
}) {
  const [fit, setFit] = useState(false);
  const ex = usePartsExport(config, fit ? 0.15 : 0);
  const [mode, setMode] = useState<"3mf" | "zip">("3mf");
  const parts = ex.result?.parts;
  return (
    <section className="parts-export" aria-label="Export by color">
      <h3>Export by color</h3>
      <p>
        Every color becomes its own closed body, so you can print with several
        filaments or glue the parts together.
      </p>
      <div className="parts-mode" role="group" aria-label="Export format">
        <button className={mode === "3mf" ? "active" : ""} aria-pressed={mode === "3mf"} onClick={() => setMode("3mf")}>
          3MF (colors)
        </button>
        <button className={mode === "zip" ? "active" : ""} aria-pressed={mode === "zip"} onClick={() => setMode("zip")}>
          ZIP of STL
        </button>
      </div>
      <label className="parts-gap">
        <input type="checkbox" checked={fit} onChange={(e) => setFit(e.target.checked)} />
        <span>0.15 mm assembly gap between colors (parts slip together; takes about a minute)</span>
      </label>
      {!parts && (
        <button className="outline-button" disabled={ex.busy || disabled} onClick={ex.run}>
          {ex.busy ? "Splitting…" : "Split into colors"}
        </button>
      )}
      {ex.message && <p role="status" className="parts-status">{ex.message}</p>}
      {parts && (
        <>
          <ul className="parts-list">
            {parts.map((p) => (
              <li key={p.id}>
                <span className="parts-chip" style={{ background: p.color }} />
                <b>{p.name}</b>
                <span>
                  {(p.volume / 1000).toFixed(2)} cm³
                  {p.pieces > 1 ? ` · ${p.pieces} pieces` : ""}
                </span>
                <button
                  className="text-button"
                  onClick={() => save(p.stl, `${p.id}.stl`, "model/stl")}
                  aria-label={`Download ${p.name} STL`}
                >
                  STL
                </button>
                {p.warnings.map((w) => (
                  <small key={w}>{w}</small>
                ))}
              </li>
            ))}
          </ul>
          <p className="parts-status">
            {parts.length} bodies · {ex.result!.colors} colors ·{" "}
            {(ex.result!.totalVolume / 1000).toFixed(2)} cm³
          </p>
          <button
            className="primary-button"
            onClick={() =>
              mode === "3mf"
                ? save(build3MF(parts, title), "chibi-colors.3mf", "model/3mf")
                : save(buildStlZip(parts), "chibi-parts.zip", "application/zip")
            }
          >
            Download {mode === "3mf" ? "3MF" : "ZIP"} <span>↓</span>
          </button>
          {ex.result!.notes.map((n) => (
            <p key={n} className="honest-note">
              {n}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
