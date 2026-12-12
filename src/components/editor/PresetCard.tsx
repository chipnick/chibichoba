import { useEffect, useRef, useState } from "react";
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
    [failed, setFailed] = useState(false),
    [visible, setVisible] = useState(false),
    [finish, setFinish] = useState(0);
  const ref = useRef<HTMLButtonElement>(null);
  // A step stacks many option groups: render a card's thumbnail only once it
  // is (nearly) on screen, and cancel the queued render when it leaves.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "240px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // The Gloss/Matte switch re-renders the thumbnails in the new finish.
  useEffect(() => {
    const bump = () => setFinish((n) => n + 1);
    window.addEventListener("chibi-finish", bump);
    return () => window.removeEventListener("chibi-finish", bump);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const abort = new AbortController();
    setFailed(false);
    renderThumbnail(config, preset, abort.signal)
      .then((url) => {
        if (!abort.signal.aborted) setSrc(url);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [config, preset, visible, finish]);
  const selected = presetSelected(config, preset);
  return (
    <button
      ref={ref}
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
