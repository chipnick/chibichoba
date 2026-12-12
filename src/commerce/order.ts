import { SetFigure } from "./set";
import { figurePrice, pricing, setPrice, unavailableParts } from "./pricing";
import { decalEntries } from "../prints/export";
/**
 * The order request: a plain JSON file. It is a request for a quote, not a
 * payment, and holds no personal data (add contact details when you send it).
 */
export function buildOrderRequest(figures: SetFigure[], note = "") {
  const price = setPrice(figures);
  return {
    kind: "order-request",
    notice: "This is a request for an order, not a payment. Nothing has been charged or sent anywhere.",
    createdAt: new Date().toISOString(),
    currency: pricing.currency,
    leadTimeDays: pricing.leadTimeDays,
    note,
    totals: { subtotal: price.subtotal, discount: price.discountTotal, total: price.total, discountRate: price.rate },
    figures: figures.map((f, i) => ({
      index: i + 1,
      type: f.kind,
      price: { ...figurePrice(f.kind, f.config), discount: price.figures[i].discount, final: price.figures[i].final },
      unavailableParts: unavailableParts(f.config),
      decals: decalEntries(f.config),
      config: f.config,
    })),
  };
}
