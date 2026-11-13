import { useEffect, useState } from "react";
import { CharacterConfig } from "../../types/config";
import { CharacterPreset, presetSelected } from "../../presets/catalog";
import { renderThumbnail } from "../../preview/thumbnails";
export function PresetCard({
  preset,
  config,
  onSelect,
}: {
  preset: CharacterPreset;
  config: CharacterConfig;
  onSelect: () => void;
}) {
  const [src, setSrc] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    renderThumbnail(config, preset)
      .then((url) => {
        if (alive) setSrc(url);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [config, preset]);
  const selected = presetSelected(config, preset);
  return (
    <button
      className={"preset-card " + (selected ? "is-selected" : "")}
      aria-label={preset.name}
      title={preset.description}
      aria-pressed={selected}
      onClick={onSelect}
      disabled={!preset.production.available || failed}
    >
      <div className={"preset-image " + (!src ? "loading" : "")}>
        {src ? (
          <img src={src} alt={preset.name} loading="lazy" />
        ) : (
          <span>{failed ? "Preview unavailable" : "Preparing preview…"}</span>
        )}
        {selected && <span className="selection-check">✓</span>}
      </div>
      <span className="preset-name">{preset.name}</span>
      {!preset.production.available && <small>Coming soon</small>}
    </button>
  );
}
