import { useEffect, useRef, useState } from "react";
import { CharacterConfig } from "../../types/config";
import { useCharacter } from "../../store";
import {
  catalog,
  applyPreset,
  selectedName,
} from "../../presets/catalog";
import { palettes, Palette, colorName } from "../../presets/palettes";
import { steps, Section, sectionTitle, colorValue } from "../../presets/steps";
import { PresetCard } from "./PresetCard";
import { StepIcon } from "./StepIcon";
import { GearPicker } from "./GearPicker";
import { PrintsPicker } from "./PrintsPicker";
type ColorSection = Extract<Section, { kind: "color" }>;
type CustomSection = Extract<Section, { kind: "custom" }>;
const hardwareOptions = [
  ["split ring", "Split ring", "The classic double-coil ring"],
  ["lobster clasp", "Lobster clasp", "Clips onto a bag strap or zip"],
  ["carabiner", "Carabiner", "A little coral D with a spring gate"],
] as const;
const designOptions = [
  ["classic", "Classic"],
  ["confetti", "Confetti"],
  ["stars", "Stars"],
  ["hearts", "Hearts"],
  ["stripes", "Stripes"],
] as const;
function ColorChoices({
  title,
  palette,
  value,
  auto,
  onChange,
}: {
  title: string;
  palette: Palette;
  value: string | undefined;
  auto?: string;
  onChange: (color: string | undefined) => void;
}) {
  const current = value?.toLowerCase();
  return (
    <div className="swatches">
      {auto && (
        <button
          className={"auto-swatch " + (!value ? "selected" : "")}
          aria-pressed={!value}
          title={auto}
          onClick={() => onChange(undefined)}
        >
          Auto
        </button>
      )}
      {palette.map(([name, color]) => (
        <button
          key={color}
          title={name}
          aria-label={`${title}: ${name}`}
          aria-pressed={current === color}
          className={current === color ? "selected" : ""}
          style={{ backgroundColor: color }}
          onClick={() => onChange(color)}
        />
      ))}
      <label className="custom-color" title="Choose any color">
        <span>＋</span>
        <input
          aria-label={"Custom " + title.toLowerCase()}
          type="color"
          value={value ?? "#cccccc"}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
function Choice({
  selected,
  title,
  note,
  onClick,
  disabled,
}: {
  selected: boolean;
  title: string;
  note?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={"choice-card " + (selected ? "selected" : "")}
      aria-pressed={selected}
      onClick={onClick}
      disabled={disabled}
    >
      <b>{title}</b>
      {note && <span>{note}</span>}
    </button>
  );
}
/** The value shown on the right of a section heading. */
function sectionValue(s: Section, c: CharacterConfig) {
  if (s.kind === "presets") return selectedName(c, s.group);
  if (s.kind === "color") {
    const value = colorValue(c, s);
    if (!value) return s.auto;
    return colorName(palettes[s.palette], value) ?? "Custom";
  }
  switch (s.control) {
    case "prints":
      return Object.keys(c.prints).length ? Object.keys(c.prints).length + " placed" : "None";
    case "ombre":
      return c.hair.ombre ? "On" : "Off";
    case "companionSide":
      return c.companion.side === "left" ? "Left" : "Right";
    case "nameplate":
      return c.base.text ? `“${c.base.text}”` : "None";
    case "keychain":
      return c.keychain.enabled ? "Keychain" : "On a base";
    case "hardware":
      return hardwareOptions.find(([id]) => id === c.keychain.hardware)?.[1];
    case "giftBox":
      return c.giftBox.enabled ? "Added" : "Not added";
    case "boxName":
      return c.giftBox.name ? `“${c.giftBox.name}”` : undefined;
    case "gear":
      return [c.gear.hand, c.gear.head, c.gear.back, c.gear.neck, c.gear.face].filter((x) => x !== "none").length
        ? [c.gear.hand, c.gear.head, c.gear.back, c.gear.neck, c.gear.face].filter((x) => x !== "none").length + " chosen"
        : "None";
    case "boxDesign":
      return designOptions.find(([id]) => id === c.giftBox.design)?.[1];
    default:
      return undefined;
  }
}
export function StepPanel({
  index,
  onIndex,
  onFinish,
}: {
  index: number;
  onIndex: (i: number) => void;
  onFinish: () => void;
}) {
  const store = useCharacter(),
    c = store.config;
  const step = steps[index];
  const [visited, setVisited] = useState(() => new Set([0]));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setVisited((v) => (v.has(index) ? v : new Set(v).add(index)));
    scroller.current?.scrollTo({ top: 0 });
  }, [index]);
  const patch = (group: string, key: string, value: unknown) =>
    store.patch(group as keyof CharacterConfig, key as never, value);
  function custom(s: CustomSection) {
    switch (s.control) {
      case "gear":
        return <GearPicker config={c} onChange={store.set} />;
      case "companionSide":
        return (
          <div className="choice-row">
            {(["left", "right"] as const).map((side) => (
              <Choice
                key={side}
                selected={c.companion.side === side}
                title={side === "left" ? "On their left" : "On their right"}
                onClick={() => patch("companion", "side", side)}
              />
            ))}
          </div>
        );
      case "prints":
        return <PrintsPicker config={c} onChange={store.set} />;
      case "ombre":
        return (
          <label className="parts-gap">
            <input
              type="checkbox"
              checked={c.hair.ombre}
              onChange={(e) => patch("hair", "ombre", e.target.checked)}
            />
            <span>Gradient: the hair fades into a second color towards the ends (prints as two bodies)</span>
          </label>
        );
      case "nameplate":
        return (
          <label className="nameplate-input">
            A name, a nickname, a little message
            <input
              aria-label="Base nameplate"
              maxLength={10}
              value={c.base.text}
              disabled={c.keychain.enabled}
              placeholder="Their name…"
              onChange={(e) =>
                patch("base", "text", e.target.value.replace(/[^A-Za-z0-9 .-]/g, ""))
              }
            />
            <small>Up to 10 letters · A–Z, numbers, dots & hyphens</small>
          </label>
        );
      case "keychain":
        return (
          <div className="choice-row">
            <Choice
              selected={!c.keychain.enabled}
              title="On a base"
              note="Stands on its plinth, a keepsake for a shelf"
              onClick={() => patch("keychain", "enabled", false)}
            />
            <Choice
              selected={c.keychain.enabled}
              title="Keychain"
              note="A loop on the crown, no base: for keys and bags"
              onClick={() => patch("keychain", "enabled", true)}
            />
          </div>
        );
      case "hardware":
        return (
          <div className="choice-row three">
            {hardwareOptions.map(([id, name, note]) => (
              <Choice
                key={id}
                selected={c.keychain.hardware === id}
                title={name}
                note={note}
                onClick={() => patch("keychain", "hardware", id)}
              />
            ))}
          </div>
        );
      case "giftBox":
        return (
          <div className="choice-row">
            <Choice
              selected={!c.giftBox.enabled}
              title="No box"
              note="Wrapped in tissue, nothing more"
              onClick={() => patch("giftBox", "enabled", false)}
            />
            <Choice
              selected={c.giftBox.enabled}
              title="Gift box"
              note="A window box with their name"
              onClick={() =>
                store.set({
                  ...c,
                  giftBox: {
                    ...c.giftBox,
                    enabled: true,
                    // Start from the nameplate, if there is one.
                    name: c.giftBox.name || c.base.text,
                  },
                })
              }
            />
          </div>
        );
      case "boxName":
        return (
          <label className="nameplate-input">
            Printed big on the front
            <input
              aria-label="Name on the box"
              maxLength={18}
              value={c.giftBox.name}
              placeholder="Their name…"
              onChange={(e) => patch("giftBox", "name", e.target.value)}
            />
            <small>Up to 18 characters, any alphabet</small>
          </label>
        );
      case "boxMessage":
        return (
          <label className="nameplate-input">
            Under the window
            <input
              aria-label="Message on the box"
              maxLength={40}
              value={c.giftBox.message}
              placeholder="Happy birthday, little one!"
              onChange={(e) => patch("giftBox", "message", e.target.value)}
            />
            <small>Up to 40 characters</small>
          </label>
        );
      case "boxDesign":
        return (
          <div className="design-chips">
            {designOptions.map(([id, name]) => (
              <button
                key={id}
                className={c.giftBox.design === id ? "active" : ""}
                aria-pressed={c.giftBox.design === id}
                onClick={() => patch("giftBox", "design", id)}
              >
                <span className={"design-dot design-" + id} />
                {name}
              </button>
            ))}
          </div>
        );
    }
  }
  function body(s: Section) {
    if (s.kind === "presets")
      return (
        <div className="preset-grid">
          {catalog
            .filter((p) => p.group === s.group)
            .map((p) => (
              <PresetCard
                key={p.id}
                preset={p}
                config={c}
                onSelect={() => store.set(applyPreset(c, p))}
              />
            ))}
        </div>
      );
    if (s.kind === "color")
      return (
        <ColorChoices
          title={sectionTitle(s, c)}
          palette={palettes[s.palette]}
          value={colorValue(c, s as ColorSection)}
          auto={s.auto}
          onChange={(v) => patch(s.group, s.key, v)}
        />
      );
    return custom(s);
  }
  const sections = step.sections.filter((s) => !s.visible || s.visible(c));
  const blocked =
    c.keychain.enabled && (step.id === "base" || step.id === "companion");
  const last = index === steps.length - 1;
  return (
    <aside className="customize-panel">
      <nav className="step-rail" aria-label="Design steps">
        {steps.map((s, i) => (
          <button
            key={s.id}
            className={
              (i === index ? "active " : "") + (visited.has(i) && i !== index ? "visited" : "")
            }
            aria-current={i === index ? "step" : undefined}
            onClick={() => onIndex(i)}
          >
            <span className="step-icon">
              <StepIcon id={s.id} />
              <span className="step-number">{i + 1}</span>
            </span>
            <span className="step-label">{s.label}</span>
          </button>
        ))}
      </nav>
      <div className="step-body">
        <div className="picker-content" ref={scroller}>
          <div className="picker-heading">
            <span className="eyebrow">
              STEP {index + 1} OF {steps.length}
            </span>
            <h2>{step.title}</h2>
            <p>{step.description}</p>
          </div>
          {blocked && (
            <p className="step-note">
              A keychain hangs from its loop, so it has no base
              {step.id === "companion" ? " and no companion" : ""}. Switch back
              in step {steps.findIndex((s) => s.id === "keychain") + 1} to stand
              it on a base.
            </p>
          )}
          {sections.map((s, j) => (
            <section
              key={step.id + j}
              className={"step-section " + (blocked ? "is-blocked" : "")}
              aria-label={sectionTitle(s, c)}
            >
              <h3>
                <span className="section-number">
                  {index + 1}.{j + 1}
                </span>
                <span className="section-title">
                  {sectionTitle(s, c)}
                  {s.kind === "custom" && s.optional && <small> (optional)</small>}
                </span>
                <span className="section-value">{sectionValue(s, c)}</span>
              </h3>
              {body(s)}
            </section>
          ))}
        </div>
        <div className="step-footer">
          <button
            className="icon-button"
            title="Surprise me: a little happy accident"
            aria-label="Surprise me"
            onClick={store.randomize}
          >
            ✧
          </button>
          <button
            className="text-button"
            disabled={index === 0}
            onClick={() => onIndex(index - 1)}
          >
            ← Back
          </button>
          <button
            className="primary-button next-button"
            onClick={() => (last ? onFinish() : onIndex(index + 1))}
          >
            {last ? (
              <>
                Review your little one <span>↗</span>
              </>
            ) : (
              <>
                Next: {steps[index + 1].label} <span>→</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
