import { PriceBar, FigureTabs, ResumeDialog } from "../components/commerce/CommerceBar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Viewport } from "../components/viewport/Viewport";
import { StepPanel } from "../components/editor/StepPanel";
import { PartsExport } from "../components/editor/PartsExport";
import { steps } from "../presets/steps";
import { useCharacter } from "../store";
import { parseConfig, serializeConfig } from "../types/config";
import { selectedName } from "../presets/catalog";
import {
  generateCharacter,
  bounds,
  disposeParts,
  validateCompatibility,
  ENGINE_VERSION,
} from "../geometry/assembly";
import { usePrintPreparation } from "../printing/usePrintPreparation";
import { fitNotes } from "../assets/library";
import { geometrySignature } from "../preview/model";
function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function App() {
  const store = useCharacter(),
    c = store.config;
  const [stepIndex, setStepIndex] = useState(0),
    [view, setView] = useState("Studio"),
    [cameraReset, setCameraReset] = useState(0),
    [name, setName] = useState(
      () => localStorage.getItem("chibi-name") ?? "My little Sunday",
    ),
    [notice, setNotice] = useState(""),
    [review, setReview] = useState(false),
    [production, setProduction] = useState(false),
    [glossy, setGlossy] = useState(
      () => localStorage.getItem("chibi-gloss") !== "matte",
    ),
    [sheet, setSheet] = useState(false),
    [tour, setTour] = useState(
      () => localStorage.getItem("chibi-tour") !== "done",
    ),
    [tourStep, setTourStep] = useState(0),
    [hint, setHint] = useState(true);
  const file = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const print = usePrintPreparation(c);
  // Colors, the gift box and keychain hardware never change the size: only
  // rebuild when the geometry does (typing a name on the box stays smooth).
  const signature = geometrySignature(c);
  const dimensions = useMemo(() => {
    const p = generateCharacter(c);
    const result = bounds(p);
    disposeParts(p);
    return result;
  }, [signature]);
  const compatibility = validateCompatibility(c);
  useEffect(() => {
    localStorage.setItem("chibi-gloss", glossy ? "gloss" : "matte");
    window.dispatchEvent(new Event("chibi-finish"));
  }, [glossy]);
  useEffect(() => {
    localStorage.setItem("chibi-name", name);
  }, [name]);
  useEffect(() => {
    if (review) {
      dialog.current?.showModal();
      dialog.current?.focus();
    } else dialog.current?.close();
  }, [review]);
  function openReview() {
    setReview(true);
    print.prepare();
  }
  const step = steps[stepIndex];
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
    ["Carry", selectedName(c, "extras")],
    [
      "Companion",
      c.keychain.enabled ? "—" : selectedName(c, "companion"),
    ],
    [
      "Format",
      c.keychain.enabled
        ? "Keychain · " + c.keychain.hardware
        : selectedName(c, "base"),
    ],
    [
      "Gift box",
      c.giftBox.enabled
        ? c.giftBox.design[0].toUpperCase() +
          c.giftBox.design.slice(1) +
          (c.giftBox.name.trim() ? ` · “${c.giftBox.name.trim()}”` : "")
        : "Not added",
    ],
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
          <div className="history header-history">
            <button aria-label="Undo" disabled={!store.past.length} onClick={store.undo}>
              ↶
            </button>
            <button aria-label="Redo" disabled={!store.future.length} onClick={store.redo}>
              ↷
            </button>
          </div>
          <button onClick={() => file.current?.click()} className="text-button desktop-only">
            Open design
          </button>
          <button onClick={saveDesign} className="outline-button desktop-only">
            Save design <span>↗</span>
          </button>
          <button
            className="header-icon mobile-only"
            aria-label="Save design"
            onClick={saveDesign}
          >
            ⤓
          </button>
          <button
            className="header-icon mobile-only"
            aria-label="Design details"
            aria-expanded={sheet}
            onClick={() => setSheet((v) => !v)}
          >
            ☰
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
      <PriceBar />
      <ResumeDialog />
      <main className="workshop">
        <StepPanel
          index={stepIndex}
          onIndex={setStepIndex}
          onFinish={openReview}
        />
        <section
          className="character-stage"
          aria-label="Interactive character preview"
        >
          <div
            className="stage-touch"
            onPointerDown={() => setHint(false)}
          >
          <Viewport
            config={c}
            view={view}
            reset={cameraReset}
            focus={step.focus}
            showBox={step.id === "box" && c.giftBox.enabled}
            glossy={glossy}
          />
          </div>
          <FigureTabs />
          <div className="stage-caption">
            <span className="live-dot" />
            {stepIndex + 1} · {step.label.toUpperCase()} — YOUR ONE-OF-A-KIND
            LITTLE HUMAN
          </div>
          {hint && (
            <div className="gesture-hint" aria-hidden="true">
              <span>☝</span> Drag to rotate · pinch to zoom
            </div>
          )}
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
              <button
                className={"finish-toggle " + (glossy ? "active" : "")}
                aria-pressed={glossy}
                title="Preview finish: glossy resin or matte PLA"
                onClick={() => setGlossy((v) => !v)}
              >
                {glossy ? "Gloss" : "Matte"}
              </button>
            </div>
            <p>
              Drag to meet them from every angle <span>·</span> Pinch or scroll
              to zoom
            </p>
          </div>
        </section>
        <aside className={"design-summary " + (sheet ? "is-open" : "")}>
          <button className="sheet-close mobile-only" aria-label="Close details" onClick={() => setSheet(false)}>
            ×
          </button>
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
                Approx. {(dimensions.height / 10).toFixed(1)} cm tall,{" "}
                {c.keychain.enabled ? "without the loop" : "including base"}
              </span>
            </div>
          </div>
          {fitNotes(c).length > 0 && (
            <ul className="fit-notes" aria-label="Automatic fitting">
              {fitNotes(c).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {c.base.text && !c.keychain.enabled && (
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
            onClick={openReview}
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
          onClick={openReview}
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
      {tour && (
        <div className="tour" role="dialog" aria-label="Quick tour">
          <div className="tour-card">
            <div className="tour-top">
              <span>{tourStep + 1} / 3</span>
              <button
                onClick={() => {
                  localStorage.setItem("chibi-tour", "done");
                  setTour(false);
                }}
              >
                Skip
              </button>
            </div>
            <b>{["Your figurine", "Pick, and see it at once", "Go step by step"][tourStep]}</b>
            <p>
              {
                [
                  "Drag with a finger to turn it around, pinch to zoom.",
                  "Tap any card or color: it appears on the figurine immediately.",
                  "Use Next at the bottom, or tap a step number. Gloss/Matte switches the finish.",
                ][tourStep]
              }
            </p>
            <button
              className="primary-button"
              onClick={() => {
                if (tourStep < 2) setTourStep(tourStep + 1);
                else {
                  localStorage.setItem("chibi-tour", "done");
                  setTour(false);
                }
              }}
            >
              {tourStep < 2 ? "Next" : "Got it"}
            </button>
          </div>
        </div>
      )}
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
        {c.base.text && !c.keychain.enabled && <p>Nameplate: {c.base.text}</p>}
        {c.keychain.enabled && (
          <p>
            Keychain: printed loop on the crown, {c.keychain.hardware} included.
          </p>
        )}
        {c.giftBox.enabled && (
          <p>
            Gift box: {c.giftBox.design} design
            {c.giftBox.name.trim() && <>, “{c.giftBox.name.trim()}”</>}
            {c.giftBox.message.trim() && <> — “{c.giftBox.message.trim()}”</>}
          </p>
        )}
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
        <PartsExport config={c} title={name || "Chibi Studio figurine"} disabled={compatibility.length > 0} />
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
