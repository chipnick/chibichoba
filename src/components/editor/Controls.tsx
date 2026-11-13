import { useCharacter } from "../../store";
import { CharacterConfig } from "../../types/config";
type Group = Exclude<keyof CharacterConfig, "version">;
export function Controls({ category }: { category: string }) {
  const { config, patch } = useCharacter();
  const slider = (
    g: Group,
    k: string,
    label: string,
    min: number,
    max: number,
    step = 0.1,
    unit = "",
  ) => (
    <label className="control" key={k}>
      <span>
        {label}
        <output>
          {String((config[g] as unknown as Record<string, unknown>)[k])}
          {unit}
        </output>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number((config[g] as unknown as Record<string, unknown>)[k])}
        onChange={(e) => patch(g, k as never, +e.target.value)}
      />
    </label>
  );
  const select = (g: Group, k: string, label: string, values: string[]) => (
    <label className="control" key={k}>
      <span>{label}</span>
      <select
        value={String((config[g] as unknown as Record<string, unknown>)[k])}
        onChange={(e) => patch(g, k as never, e.target.value)}
      >
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const color = (g: Group, k: string, label: string) => (
    <label className="color-control" key={k}>
      <span>{label}</span>
      <input
        aria-label={label}
        type="color"
        value={String((config[g] as unknown as Record<string, unknown>)[k])}
        onChange={(e) => patch(g, k as never, e.target.value)}
      />
    </label>
  );
  return (
    <div className="controls">
      {category === "Head" && (
        <>
          {slider("head", "width", "Width", 34, 48, 0.5, " mm")}
          {slider("head", "height", "Height", 36, 48, 0.5, " mm")}
          {slider("head", "depth", "Depth", 30, 42, 0.5, " mm")}
          {slider("head", "roundness", "Face roundness", 0, 1)}
          {slider("head", "cheekFullness", "Cheek fullness", 0, 1)}
          {slider("head", "jawWidth", "Jaw width", 0.65, 1, 0.01)}
          {slider("head", "chinRoundness", "Chin roundness", 0, 1)}
          {slider("head", "foreheadSize", "Forehead", 0, 1)}
          {color("face", "skinColor", "Skin tone")}
        </>
      )}
      {category === "Face" && (
        <>
          {select("face", "eyeStyle", "Eye style", ["round", "oval", "happy"])}
          {slider("face", "eyeSize", "Eye size", 3, 5.5)}
          {slider("face", "eyeSpacing", "Eye spacing", 10, 18)}
          {slider("face", "eyeHeight", "Eye height", -2, 4)}
          {slider("face", "eyeRotation", "Eye rotation", -15, 15, 1, "°")}
          {slider("face", "pupilSize", "Pupil size", 0.35, 0.8, 0.05)}
          {color("face", "eyeColor", "Iris color")}
          {select("face", "noseStyle", "Nose", [
            "rounded",
            "button",
            "sculpted",
          ])}
          {select("face", "mouthStyle", "Expression", [
            "neutral",
            "smile",
            "wide smile",
            "surprised",
            "sad",
          ])}
        </>
      )}
      {category === "Hair" && (
        <>
          {select("hair", "style", "Sculpted hairstyle", [
            "short straight",
            "short wavy",
            "layered",
            "long straight",
            "curly",
          ])}
          <div className="hair-swatches">
            {[
              "#4b3029",
              "#25252c",
              "#bc8250",
              "#d3b587",
              "#825953",
              "#adb2ba",
            ].map((c) => (
              <button
                key={c}
                aria-label={"Hair color " + c}
                className={config.hair.color === c ? "selected" : ""}
                style={{ background: c }}
                onClick={() => patch("hair", "color", c)}
              />
            ))}
          </div>
          {color("hair", "color", "Custom color")}
          {slider("hair", "length", "Length", 4, 18, 0.5, " mm")}
          {slider("hair", "volume", "Volume", 1, 4)}
          {slider("hair", "thickness", "Lock thickness", 2, 4)}
          {slider("hair", "hairline", "Hairline", 0, 5)}
          {slider("hair", "parting", "Parting", -1, 1)}
          {slider("hair", "strandCount", "Sculpted locks", 7, 16, 1)}
          {slider("hair", "waveIntensity", "Wave intensity", 0, 1)}
          {slider("hair", "curlIntensity", "Curl intensity", 0, 1)}
        </>
      )}
      {category === "Clothing" && (
        <>
          {select("clothing", "style", "Wardrobe", [
            "hoodie",
            "t-shirt",
            "jacket",
          ])}
          {color("clothing", "primaryColor", "Fabric color")}
          {color("clothing", "secondaryColor", "Trim & laces")}
          <p className="hint">
            Each outfit has its own sculpted sleeves, collar, and fabric
            details.
          </p>
        </>
      )}
      {category === "Body" && (
        <>
          {slider("body", "height", "Torso height", 20, 29, 0.5, " mm")}
          {slider("body", "shoulderWidth", "Shoulders", 20, 28, 0.5, " mm")}
          {slider("body", "torsoWidth", "Torso width", 16, 24, 0.5, " mm")}
          {slider("body", "armLength", "Arm length", 16, 23, 0.5, " mm")}
          {slider("body", "legLength", "Leg length", 13, 21, 0.5, " mm")}
        </>
      )}
      {category === "Accessories" && (
        <>
          <label className="toggle">
            <span>Sculpted round glasses</span>
            <input
              type="checkbox"
              checked={config.accessories.glasses}
              onChange={(e) =>
                patch("accessories", "glasses", e.target.checked)
              }
            />
          </label>
          <p className="hint">
            Raised frames become physical geometry in your print.
          </p>
        </>
      )}
      {category === "Base" && (
        <>
          {select("base", "style", "Display base", [
            "circular",
            "rounded rectangle",
          ])}
          {slider("base", "diameter", "Diameter", 42, 64, 1, " mm")}
          {slider("base", "height", "Height", 3, 7, 0.5, " mm")}
          {slider("base", "bevel", "Edge bevel", 0.4, 1.4, 0.1, " mm")}
          <label className="control">
            <span>
              Nameplate <output>{config.base.text.length}/10</output>
            </span>
            <input
              aria-label="Nameplate text"
              type="text"
              maxLength={10}
              placeholder="A little name…"
              value={config.base.text}
              onChange={(e) =>
                patch(
                  "base",
                  "text",
                  e.target.value.replace(/[^A-Za-z0-9 .-]/g, ""),
                )
              }
            />
          </label>
          {select("base", "textMode", "Lettering", ["embossed", "engraved"])}
          <p className="hint">
            Bold 3.4 mm lettering. Latin letters, numbers, spaces, dots and
            hyphens. Minimum scaled letter size: 2.6 mm; estimated stroke: 0.4
            mm. Engraving appears in the prepared STL.
          </p>
        </>
      )}
    </div>
  );
}
