import { useState } from "react";
import { CharacterConfig } from "../../types/config";
import { printLibrary, textId, TEXT_FONTS } from "../../prints/library";
import { printZones, zoneById, zoneSize } from "../../prints/zones";
import { printUrl } from "../../prints/source";
import { DecalExport } from "./DecalExport";
type Print = NonNullable<CharacterConfig["prints"][keyof CharacterConfig["prints"]]>;
type ZoneId = keyof CharacterConfig["prints"];
const fresh = (assetId: string): Print => ({
  assetId,
  scale: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  tint: "#ffffff",
  accent: "#1f2a44",
  mirror: false,
});
/** "Front print / Back print": none, catalog, upload or text, per zone. */
export function PrintsPicker({
  config,
  onChange,
}: {
  config: CharacterConfig;
  onChange: (c: CharacterConfig) => void;
}) {
  const [zone, setZone] = useState<ZoneId>("torso-front");
  const [mode, setMode] = useState<"catalog" | "text">("catalog");
  const [text, setText] = useState("");
  const [font, setFont] = useState(0);
  const z = zoneById.get(zone)!;
  const print = config.prints[zone];
  const [w, h] = zoneSize(z, config);
  const set = (next: Print | undefined) => {
    const prints = { ...config.prints };
    if (next) prints[zone] = next;
    else delete prints[zone];
    onChange({ ...config, prints });
  };
  const choose = (id: string) => set({ ...(print ?? fresh(id)), assetId: id });
  const patch = (k: keyof Print, v: number | string | boolean) =>
    print && set({ ...print, [k]: v } as Print);
  const colors = { tint: print?.tint ?? "#ffffff", accent: print?.accent ?? "#1f2a44" };
  return (
    <div className="prints-picker">
      <div className="print-zones" role="tablist" aria-label="Print zone">
        {printZones.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={zone === p.id}
            className={zone === p.id ? "active" : ""}
            onClick={() => setZone(p.id)}
          >
            {p.label}
            {config.prints[p.id] ? " •" : ""}
          </button>
        ))}
      </div>
      <p className="print-zone-note">
        {z.note}: {w} × {h} mm
      </p>
      <div className="print-modes" role="group" aria-label="Print source">
        <button className={!print ? "active" : ""} onClick={() => set(undefined)}>
          No print
        </button>
        {(["catalog", "text"] as const).map((m) => (
          <button key={m} className={mode === m ? "active" : ""} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m === "catalog" ? "Catalog" : "Text"}
          </button>
        ))}
      </div>
      {mode === "catalog" && (
        <div className="print-grid">
          {printLibrary
            .filter((p) => p.zones.includes(zone))
            .map((p) => (
              <button
                key={p.id}
                className={"print-card" + (print?.assetId === p.id ? " selected" : "")}
                aria-label={p.name}
                aria-pressed={print?.assetId === p.id}
                onClick={() => choose(p.id)}
              >
                <img alt="" src={printUrl(p.id, { tint: "#e8242b", accent: "#1f2a44" })} />
                <span>{p.name}</span>
              </button>
            ))}
        </div>
      )}
      {mode === "text" && (
        <div className="print-text">
          <input
            aria-label="Print text"
            maxLength={10}
            placeholder="Name or number…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) choose(textId(font, e.target.value));
            }}
          />
          <select
            aria-label="Font"
            value={font}
            onChange={(e) => {
              setFont(+e.target.value);
              if (text.trim()) choose(textId(+e.target.value, text));
            }}
          >
            {TEXT_FONTS.map((f, i) => (
              <option key={f} value={i}>
                {f}
              </option>
            ))}
          </select>
        </div>
      )}
      {print && (
        <div className="print-controls">
          {(
            [
              ["scale", "Size", 0.3, 2, 0.05],
              ["rotation", "Rotation", -180, 180, 5],
              ["offsetX", "Left / right", -1, 1, 0.05],
              ["offsetY", "Up / down", -1, 1, 0.05],
            ] as const
          ).map(([k, label, min, max, step]) => (
            <label key={k}>
              <span>{label}</span>
              <input type="range" min={min} max={max} step={step} value={print[k]} onChange={(e) => patch(k, +e.target.value)} />
            </label>
          ))}
          <label className="print-color">
            <span>Color</span>
            <input type="color" value={colors.tint} onChange={(e) => patch("tint", e.target.value)} />
            <input type="color" aria-label="Accent color" value={colors.accent} onChange={(e) => patch("accent", e.target.value)} />
          </label>
          <label className="parts-gap">
            <input type="checkbox" checked={print.mirror} onChange={(e) => patch("mirror", e.target.checked)} />
            <span>Mirror (for water-slide decals printed onto the resin)</span>
          </label>
        </div>
      )}
      <DecalExport config={config} />
    </div>
  );
}
