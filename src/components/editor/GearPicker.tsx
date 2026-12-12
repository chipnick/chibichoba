import { useMemo, useState } from "react";
import { CharacterConfig } from "../../types/config";
import { applyPreset, CharacterPreset } from "../../presets/catalog";
import { resolveFit } from "../../geometry/fit";
import { gearItems, gearGroups, GearGroup, GearSlot } from "../../geometry/gear";
import { PresetCard } from "./PresetCard";
const slots: { id: GearSlot; label: string }[] = [
  { id: "hand", label: "In hand" },
  { id: "head", label: "On the head" },
  { id: "back", label: "On the back" },
  { id: "neck", label: "Around the neck" },
  { id: "face", label: "On the face" },
];
/** A catalog-style preset for one gear item; it is never part of the printed catalog test. */
function gearPreset(
  item: (typeof gearItems)[number],
  config: CharacterConfig,
): CharacterPreset {
  const freeHands = item.slot !== "hand" || !resolveFit(config).pocketPose;
  return {
    id: `gear-${item.slot}-${item.id}`,
    category: "Accessories",
    group: "extras",
    name: item.name,
    description: item.uk,
    thumbnail: "full",
    selectedWhen: (c) => c.gear[item.slot] === item.id,
    parameters: {
      gear: { [item.slot]: item.id, color: item.color, accent: item.accent },
      // A held item needs a free hand: hands-in-pockets tops switch to a T-shirt.
      ...(freeHands ? {} : { clothing: { style: "t-shirt" as const } }),
    },
    production: { generator: "sculpt-v2", available: true },
  };
}
export function GearPicker({
  config,
  onChange,
}: {
  config: CharacterConfig;
  onChange: (next: CharacterConfig) => void;
}) {
  const [group, setGroup] = useState<GearGroup | "all">("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      gearItems.filter(
        (i) =>
          (group === "all" || i.group === group) &&
          (!q || (i.name + " " + i.uk).toLowerCase().includes(q)),
      ),
    [group, q],
  );
  const pocket = resolveFit(config).pocketPose;
  return (
    <div className="gear-picker">
      <div className="gear-filters" role="group" aria-label="Gear categories">
        {gearGroups.map((g) => (
          <button
            key={g.id}
            className={group === g.id ? "active" : ""}
            aria-pressed={group === g.id}
            onClick={() => setGroup(g.id)}
          >
            {g.label}
          </button>
        ))}
      </div>
      <input
        className="gear-search"
        type="search"
        placeholder="Search: hammer, молоток, guitar…"
        aria-label="Search gear"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {slots.map((slot) => {
        const items = visible.filter((i) => i.slot === slot.id);
        const current = config.gear[slot.id];
        return (
          <div key={slot.id} className="gear-slot">
            <div className="gear-slot-head">
              <h4>{slot.label}</h4>
              <button
                className={"gear-none " + (current === "none" ? "active" : "")}
                aria-pressed={current === "none"}
                onClick={() =>
                  onChange({ ...config, gear: { ...config.gear, [slot.id]: "none" } })
                }
              >
                None
              </button>
            </div>
            {slot.id === "hand" && pocket && (
              <p className="step-note">
                Hands are in pockets in this top. Picking a held item switches to a T-shirt.
              </p>
            )}
            {items.length ? (
              <div className="preset-grid">
                {items.map((i) => {
                  const p = gearPreset(i, config);
                  return (
                    <PresetCard
                      key={p.id}
                      preset={p}
                      config={config}
                      onSelect={() => onChange(applyPreset(config, p))}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="gear-empty">Nothing here for this filter.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
