import { useEffect, useState } from "react";
import { useCharacter } from "../../store";
import { useSet } from "../../commerce/set";
import { kindLabels, money, pricing, setPrice, unavailableParts } from "../../commerce/pricing";
import { buildOrderRequest } from "../../commerce/order";
const load = (config: ReturnType<typeof useCharacter.getState>["config"]) =>
  useCharacter.setState({ config, past: [], future: [] });
/** Sticky price strip: total, quantity discount and the breakdown behind "i". */
export function PriceBar() {
  const { figures, active } = useSet();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState(false);
  const price = setPrice(figures);
  const missing = figures.flatMap((f) => unavailableParts(f.config));
  return (
    <div className="price-bar" role="region" aria-label="Price">
      <div className="price-main">
        <span className="price-label">{figures.length > 1 ? `Set of ${figures.length}` : "Your figure"}</span>
        <b className="price-total">{money(price.total)}</b>
        {price.discountTotal > 0 && <s className="price-old">{money(price.subtotal)}</s>}
        {price.rate > 0 && figures.length > 1 && <span className="price-chip">−{+(price.rate * 100).toFixed(1)} %</span>}
        <button className="price-info" aria-expanded={open} aria-label="Price breakdown" onClick={() => setOpen(!open)}>
          i
        </button>
        <button className="price-order" onClick={() => setOrder(true)}>
          Request order
        </button>
      </div>
      <p className="price-lead">
        Made to order in up to {pricing.leadTimeDays} working days
        {pricing.deadlineBanner ? ` · ${pricing.deadlineBanner.text}` : ""}
      </p>
      {missing.length > 0 && (
        <p role="alert" className="price-warn">
          Temporarily unavailable: {[...new Set(missing)].join(", ")}
        </p>
      )}
      {open && (
        <div className="price-breakdown">
          {figures.map((f, i) => (
            <div key={f.id} className={i === active ? "current" : ""}>
              <b>
                Figure {i + 1} · {kindLabels[f.kind]}
              </b>
              <span>
                {money(price.figures[i].base)} base
                {price.figures[i].lines.map((l) => ` + ${l.label.toLowerCase()} ${money(l.amount)}`).join("")}
              </span>
              {price.figures[i].discount > 0 && <span>Quantity discount −{money(price.figures[i].discount)}</span>}
              <em>{money(price.figures[i].final)}</em>
            </div>
          ))}
          <p>
            Subtotal {money(price.subtotal)} · discount −{money(price.discountTotal)} · <b>total {money(price.total)}</b>
          </p>
        </div>
      )}
      {order && <OrderDialog onClose={() => setOrder(false)} />}
    </div>
  );
}
function OrderDialog({ onClose }: { onClose: () => void }) {
  const { figures } = useSet();
  const [note, setNote] = useState("");
  const price = setPrice(figures);
  const json = () => JSON.stringify(buildOrderRequest(figures, note), null, 2);
  const download = () => {
    const url = URL.createObjectURL(new Blob([json()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "order-request.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const share = async () => {
    const file = new File([json()], "order-request.json", { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Chibi order request" });
    else download();
  };
  return (
    <div className="commerce-dialog" role="dialog" aria-modal="true" aria-label="Order request">
      <div>
        <h3>Order request</h3>
        <p>
          {figures.length} figure{figures.length > 1 ? "s" : ""} · {money(price.total)}. This is a <b>request for an order, not a payment</b>: nothing is charged and nothing is sent to a server. Save the file and send it to the studio.
        </p>
        <label>
          A note for the studio (optional, no personal data is added)
          <textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="commerce-actions">
          <button className="primary-button" onClick={download}>
            Download order-request.json
          </button>
          <button className="outline-button" onClick={share}>
            Share
          </button>
          <button className="text-button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
/** Figure tabs under the scene: Figure 1 / 2 / +, copy and remove. */
export function FigureTabs() {
  const set = useSet();
  const config = useCharacter((s) => s.config);
  const [adding, setAdding] = useState(false);
  const price = setPrice(set.figures);
  useEffect(() => {
    if (!set.resumeOffer) set.sync(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, set.resumeOffer]);
  const go = (c: ReturnType<typeof useCharacter.getState>["config"] | undefined) => c && load(c);
  return (
    <>
      <div className="figure-tabs" role="tablist" aria-label="Figures in the set">
        {set.figures.map((f, i) => {
          const p = price.figures[i];
          return (
            <button
              key={f.id}
              role="tab"
              aria-selected={i === set.active}
              className={i === set.active ? "active" : ""}
              onClick={() => {
                set.sync(useCharacter.getState().config);
                go(set.select(i));
              }}
            >
              <span>
                Figure {i + 1} <small>{kindLabels[f.kind]}</small>
              </span>
              <span className="tab-price">
                {p.discount > 0 && <s>{money(p.total)}</s>} {money(p.final)}
                {p.discount > 0 && <i className="price-chip">−{+(price.rate * 100).toFixed(1)} %</i>}
              </span>
            </button>
          );
        })}
        {set.figures.length < pricing.maxFigures && (
          <button className="tab-add" aria-label="Add a figure" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            +
          </button>
        )}
      </div>
      {adding && (
        <div className="tab-menu" role="menu">
          {(
            [
              ["Human", "human"],
              ["Toddler", "toddler"],
              ["Cat", "pet", "cat"],
              ["Puppy", "pet", "puppy"],
              ["Bunny", "pet", "bunny"],
              ["Teddy", "pet", "teddy"],
            ] as const
          ).map(([label, kind, pet]) => (
            <button
              key={label}
              role="menuitem"
              onClick={() => {
                set.sync(useCharacter.getState().config);
                go(set.add(kind, pet as never));
                setAdding(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="figure-actions">
        <button onClick={() => (set.sync(useCharacter.getState().config), go(set.copy(set.active)))} disabled={set.figures.length >= pricing.maxFigures}>
          Duplicate
        </button>
        <button onClick={() => go(set.remove(set.active))} disabled={set.figures.length < 2}>
          Remove
        </button>
      </div>
    </>
  );
}
/** At start: continue an unfinished set or begin again. */
export function ResumeDialog() {
  const set = useSet();
  if (!set.resumeOffer) return null;
  return (
    <div className="commerce-dialog" role="dialog" aria-modal="true" aria-label="Unfinished set">
      <div>
        <h3>You have an unfinished set</h3>
        <p>{set.figures.length} figures were saved on this device.</p>
        <div className="commerce-actions">
          <button
            className="primary-button"
            onClick={() => {
              load(set.figures[set.active].config);
              set.dismissResume();
            }}
          >
            Continue the set
          </button>
          <button
            className="outline-button"
            onClick={() => {
              set.fresh();
              useCharacter.getState().reset();
            }}
          >
            Start from scratch
          </button>
        </div>
      </div>
    </div>
  );
}
