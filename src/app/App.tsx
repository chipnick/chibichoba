import { useEffect, useMemo, useRef, useState } from "react";
import { Viewport } from "../components/viewport/Viewport";
import { PresetCard } from "../components/editor/PresetCard";
import { useCharacter } from "../store";
import { parseConfig, serializeConfig, CharacterConfig } from "../types/config";
import {
  catalog,
  categoryInfo,
  Category,
  PresetGroup,
  applyPreset,
  selectedName,
  palettes,
} from "../presets/catalog";
import {
  generateCharacter,
  bounds,
  disposeParts,
  validateCompatibility,
  ENGINE_VERSION,
} from "../geometry/assembly";
import { usePrintPreparation } from "../printing/usePrintPreparation";
function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Swatches({
  title,
  colors,
  value,
  onChange,
}: {
  title: string;
  colors: string[][];
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="swatch-section">
      <div className="swatch-heading">
        <span>{title}</span>
        <span>{colors.find(([, v]) => v === value)?.[0] ?? "Custom"}</span>
      </div>
      <div className="swatches">
        {colors.map(([name, color]) => (
          <button
            key={color}
            title={name}
            aria-label={`${title}: ${name}`}
            aria-pressed={value === color}
            className={value === color ? "selected" : ""}
            style={{ backgroundColor: color }}
            onClick={() => onChange(color)}
          />
        ))}
        <label className="custom-color" title="Choose a custom color">
          <span>＋</span>
          <input
            aria-label={"Custom " + title.toLowerCase()}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}
export default function App() {
  const store = useCharacter(),
    c = store.config;
  const [category, setCategory] = useState<Category>("Hair"),
    [group, setGroup] = useState<PresetGroup>("hair"),
    [view, setView] = useState("Studio"),
    [cameraReset, setCameraReset] = useState(0),
    [name, setName] = useState(
      () => localStorage.getItem("chibi-name") ?? "My little Sunday",
    ),
    [notice, setNotice] = useState(""),
    [review, setReview] = useState(false),
    [production, setProduction] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const print = usePrintPreparation(c);
  const info = categoryInfo.find((v) => v.id === category)!;
  const dimensions = useMemo(() => {
    const p = generateCharacter(c);
    const result = bounds(p);
    disposeParts(p);
    return result;
  }, [c]);
  const compatibility = validateCompatibility(c);
  useEffect(() => {
    localStorage.setItem("chibi-name", name);
  }, [name]);
  useEffect(() => {
    if (review) {
      dialog.current?.showModal();
      dialog.current?.focus();
    } else dialog.current?.close();
  }, [review]);
  function chooseCategory(id: Category) {
    setCategory(id);
    setGroup(categoryInfo.find((v) => v.id === id)!.groups[0].id);
  }
  function saveDesign() {
    download(
      JSON.stringify(
        {
          kind: "chibi-design",
          name,
          engineVersion: ENGINE_VERSION,
          config: c,
        },
        null,
        2,
      ),
      "my-chibi-design.json",
      "application/json",
    );
    setNotice("Design saved. A little keepsake for later.");
  }
  const optionRows = [
    ["Face", selectedName(c, "shape")],
    ["Eyes", selectedName(c, "eyes")],
    ["Hair", selectedName(c, "hair")],
    ["Top", selectedName(c, "tops")],
    ["Bottoms", selectedName(c, "bottoms")],
    ["Shoes", selectedName(c, "shoes")],
    ["Details", selectedName(c, "accessories")],
  ];
  return (
    <div className="studio">
      <header className="site-header">
        <a href="/" className="brand" aria-label="Chibi Studio home">
          <span className="brand-mark">
            c<span>✦</span>
          </span>
          <b>chibi</b>
          <span>studio</span>
        </a>
        <span className="header-note">A little you. A lot of heart.</span>
        <div className="header-actions">
          <button onClick={() => file.current?.click()} className="text-button">
            Open design
          </button>
          <button onClick={saveDesign} className="outline-button">
            Save design <span>↗</span>
          </button>
        </div>
      </header>
      <div className="page-heading">
        <div>
          <span className="eyebrow">THE LITTLE THINGS ARE THE BIG THINGS</span>
          <h1>
            Someone special, <em>made small.</em>
          </h1>
          <p>
            A familiar face. Their favorite outfit. A tiny keepsake that feels
            like them.
          </p>
        </div>
        <div className="saved-state">
          <span className="live-dot" />
          Saved on this device
          <div className="history">
            <button
              aria-label="Undo"
              disabled={!store.past.length}
              onClick={store.undo}
            >
              ↶
            </button>
            <button
              aria-label="Redo"
              disabled={!store.future.length}
              onClick={store.redo}
            >
              ↷
            </button>
          </div>
        </div>
      </div>
      <main className="workshop">
        <aside className="customize-panel">
          <nav className="category-nav" aria-label="Customization categories">
            {categoryInfo.map((v, i) => (
              <button
                key={v.id}
                className={category === v.id ? "active" : ""}
                aria-pressed={category === v.id}
                onClick={() => chooseCategory(v.id)}
              >
                <span>0{i + 1}</span>
                {v.id}
              </button>
            ))}
          </nav>
          <div className="picker-content">
            <div className="picker-heading">
              <span className="eyebrow">
                {category === "Hair"
                  ? "A LITTLE SELF-EXPRESSION"
                  : "MAKE IT FAMILIAR"}
              </span>
              <h2>{info.label}</h2>
              <p>{info.description}</p>
            </div>
            {info.groups.length > 1 && (
              <div className="group-tabs">
                {info.groups.map((g) => (
                  <button
                    key={g.id}
                    className={group === g.id ? "active" : ""}
                    onClick={() => setGroup(g.id)}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            )}
            <div className="preset-grid">
              {catalog
                .filter((p) => p.group === group)
                .map((p) => (
                  <PresetCard
                    key={p.id}
                    preset={p}
                    config={c}
                    onSelect={() => store.set(applyPreset(c, p))}
                  />
                ))}
            </div>
            {category === "Hair" && (
              <Swatches
                title="Hair color"
                colors={palettes.hair}
                value={c.hair.color}
                onChange={(v) => store.patch("hair", "color", v)}
              />
            )}
            {category === "Face" && (
              <>
                <Swatches
                  title="Skin tone"
                  colors={palettes.skin}
                  value={c.face.skinColor}
                  onChange={(v) => store.patch("face", "skinColor", v)}
                />
                {group === "eyes" && (
                  <Swatches
                    title="Eye color"
                    colors={palettes.eyes}
                    value={c.face.eyeColor}
                    onChange={(v) => store.patch("face", "eyeColor", v)}
                  />
                )}
              </>
            )}
            {category === "Outfit" && (
              <>
                <Swatches
                  title={
                    group === "shoes"
                      ? "Shoe color"
                      : group === "bottoms"
                        ? "Bottoms color"
                        : "Outfit color"
                  }
                  colors={
                    group === "shoes"
                      ? palettes.shoes
                      : group === "bottoms"
                        ? palettes.bottoms
                        : palettes.fabric
                  }
                  value={
                    group === "shoes"
                      ? c.clothing.shoeColor
                      : group === "bottoms"
                        ? c.clothing.bottomColor
                        : c.clothing.primaryColor
                  }
                  onChange={(v) =>
                    store.patch(
                      "clothing",
                      group === "shoes"
                        ? "shoeColor"
                        : group === "bottoms"
                          ? "bottomColor"
                          : "primaryColor",
                      v,
                    )
                  }
                />
                <Swatches
                  title="Trim color"
                  colors={palettes.fabric}
                  value={c.clothing.secondaryColor}
                  onChange={(v) => store.patch("clothing", "secondaryColor", v)}
                />
              </>
            )}
            {category === "Base" && (
              <>
                <label className="nameplate-input">
                  A name, a nickname, a little message
                  <input
                    aria-label="Base nameplate"
                    maxLength={10}
                    value={c.base.text}
                    placeholder="Their name…"
                    onChange={(e) =>
                      store.patch(
                        "base",
                        "text",
                        e.target.value.replace(/[^A-Za-z0-9 .-]/g, ""),
                      )
                    }
                  />
                  <small>Up to 10 letters · A–Z, numbers, dots & hyphens</small>
                </label>
                <Swatches
                  title="Base color"
                  colors={palettes.base}
                  value={c.base.color}
                  onChange={(v) => store.patch("base", "color", v)}
                />
              </>
            )}
          </div>
          <button className="surprise-button" onClick={store.randomize}>
            <span>✧</span> Surprise me <span>A little happy accident ↗</span>
          </button>
        </aside>
        <section
          className="character-stage"
          aria-label="Interactive character preview"
        >
          <Viewport config={c} view={view} reset={cameraReset} />
          <div className="stage-caption">
            <span className="live-dot" />
            YOUR ONE-OF-A-KIND LITTLE HUMAN
          </div>
          <div className="edition-tag">
            THE EVERYDAY COLLECTION <span>EST. 2026</span>
          </div>
          <div className="stage-bottom">
            <div className="view-controls">
              {["Studio", "Front", "Side", "Back"].map((v) => (
                <button
                  key={v}
                  className={view === v ? "active" : ""}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {v}
                </button>
              ))}
              <button
                onClick={() => setCameraReset((n) => n + 1)}
                aria-label="Reset view"
              >
                ⟲
              </button>
            </div>
            <p>
              Drag to meet them from every angle <span>·</span> Pinch or scroll
              to zoom
            </p>
          </div>
        </section>
        <aside className="design-summary">
          <span className="eyebrow">YOUR LITTLE ORIGINAL</span>
          <div className="summary-heading">
            <h2>
              Made to be <em>theirs.</em>
            </h2>
            <span>✦</span>
          </div>
          <label className="design-name-label">
            Give your design a name
            <input
              aria-label="Character name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="collection-note">
            <span className="mini-star">✧</span>
            <div>
              <b>{selectedName(c, "looks")}</b>
              <span>Soft forms. Thoughtful little details.</span>
            </div>
          </div>
          <dl className="selected-options">
            {optionRows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="size-note">
            <span className="size-illustration">↕</span>
            <div>
              <b>Small enough to keep close.</b>
              <span>
                Approx. {(dimensions.height / 10).toFixed(1)} cm tall, including
                base
              </span>
            </div>
          </div>
          {c.base.text && (
            <div className="personalized-note">
              A little nameplate: <b>“{c.base.text}”</b>
            </div>
          )}
          {compatibility.length > 0 && (
            <p className="form-error" role="alert">
              {compatibility.join(" ")}
            </p>
          )}
          <button
            className="primary-button review-button"
            disabled={compatibility.length > 0}
            onClick={() => {
              setReview(true);
              print.prepare();
            }}
          >
            Review your little one <span>↗</span>
          </button>
          <button className="save-button" onClick={saveDesign}>
            Save design for later
          </button>
          <p className="honest-note">
            A design to treasure. Review and save an order request.
            <br />
            Online checkout isn’t available yet.
          </p>
          <div className="summary-bottom">
            <button onClick={store.reset}>Start fresh</button>
            <button onClick={() => setProduction((v) => !v)}>
              Production tools
            </button>
          </div>
        </aside>
      </main>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {production && (
        <section className="production-panel">
          <div>
            <span className="eyebrow">PRODUCTION WORKSPACE</span>
            <h2>Prepare the physical figurine</h2>
            <p>
              Uses this design’s actual geometry. All dimensions are in
              millimeters. Physical printing still needs slicer review.
            </p>
          </div>
          <div className="production-actions">
            <button
              className="outline-button"
              disabled={print.busy || compatibility.length > 0}
              onClick={print.prepare}
            >
              {print.busy ? "Preparing…" : "Prepare print mesh"}
            </button>
            <button
              className="outline-button"
              disabled={!print.stl || print.busy}
              onClick={() =>
                print.stl &&
                download(print.stl, "chibi-studio-mm.stl", "model/stl")
              }
            >
              Download STL
            </button>
            <button
              className="text-button"
              onClick={() =>
                download(
                  serializeConfig(c),
                  "chibi-config.json",
                  "application/json",
                )
              }
            >
              Export raw config
            </button>
          </div>
          <p role="status">{print.message}</p>
          {print.report && (
            <>
              <p>
                {print.report.triangles.toLocaleString()} triangles ·{" "}
                {print.report.components} connected body ·{" "}
                {print.report.openEdges} open edges ·{" "}
                {(print.report.volume / 1000).toFixed(2)} cm³
              </p>
              {print.report.warnings.map((w) => (
                <p className="production-warning" key={w}>
                  {w}
                </p>
              ))}
            </>
          )}
        </section>
      )}
      <div className="mobile-review-bar">
        <div>
          <b>{name || "Your little original"}</b>
          <span>
            Approx. {(dimensions.height / 10).toFixed(1)} cm of personality
          </span>
        </div>
        <button
          className="primary-button"
          disabled={compatibility.length > 0}
          onClick={() => {
            setReview(true);
            print.prepare();
          }}
        >
          Review design <span>↗</span>
        </button>
      </div>
      <footer>
        <span>A SMALL FIGURE. A FAMILIAR FEELING.</span>
        <span>
          Thoughtfully made, right in your browser <span>✦</span> Chibi Studio
        </span>
      </footer>
      <dialog
        ref={dialog}
        className="review-dialog"
        aria-labelledby="review-title"
        onCancel={() => setReview(false)}
      >
        <button
          className="dialog-close"
          aria-label="Close review"
          onClick={() => setReview(false)}
        >
          ×
        </button>
        <span className="eyebrow">A LITTLE MOMENT TO LOOK AGAIN</span>
        <h2 id="review-title">Meet {name || "your little original"}.</h2>
        <p className="review-intro">
          Your design, ready for the next little step.
        </p>
        <dl>
          {optionRows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {c.base.text && <p>Nameplate: {c.base.text}</p>}
        <div className="review-check" role="status">
          {print.busy
            ? "Checking this design’s production fit…"
            : print.report
              ? "✓ Digital production check complete."
              : print.message
                ? "This combination needs a maker’s review. Try another style, or save your design for later."
                : "Preparation required."}
        </div>
        <p className="honest-note">
          This saves a local order request with your design and chosen options.
          It does not place an order or take payment. A maker must review
          supports, finishing and colors before production.
        </p>
        <button
          className="primary-button"
          disabled={!print.report || print.busy}
          onClick={() => {
            download(
              JSON.stringify(
                {
                  kind: "chibi-order-request",
                  status: "draft",
                  name,
                  engineVersion: ENGINE_VERSION,
                  config: c,
                  options: Object.fromEntries(optionRows),
                  validation: print.report,
                },
                null,
                2,
              ),
              "chibi-order-request.json",
              "application/json",
            );
            setNotice("Order request saved. No order has been placed.");
            setReview(false);
          }}
        >
          Save order request <span>↓</span>
        </button>
        {!print.busy && !print.report && (
          <button className="outline-button" onClick={print.prepare}>
            Try the production check again
          </button>
        )}
        <button className="save-button" onClick={() => setReview(false)}>
          Keep creating
        </button>
      </dialog>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json,application/json"
        onChange={async (e) => {
          try {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 100000) throw Error("This file is too large.");
            const data = JSON.parse(await f.text());
            store.set(parseConfig(data.config ?? data));
            if (typeof data.name === "string") setName(data.name.slice(0, 40));
            setNotice("Welcome back. Your design is open.");
          } catch (err) {
            setNotice(
              "Could not open design: " +
                (err instanceof Error ? err.message : String(err)),
            );
          } finally {
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}
