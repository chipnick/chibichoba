import { CharacterConfig } from "../types/config";
/**
 * Prices and rules of the set. Everything a shop owner would change lives in
 * this one object (currency UAH). No server, no payment: a request only.
 */
export const pricing = {
  currency: "UAH",
  /** Base price per figure type. */
  base: { human: 1200, pet: 300, toddler: 250 } as Record<FigureKind, number>,
  /** Extras added to a figure. */
  extras: { accessory: 60, print: 80, photoFace: 0, giftBox: 150 },
  maxFigures: 6,
  /**
   * Discount by number of figures, applied to every figure except the single
   * most expensive one (the cheapest positions get the discount).
   */
  discountByCount: { 1: 0, 2: 0.125, 3: 0.2, 4: 0.2, 5: 0.2, 6: 0.2 } as Record<number, number>,
  /** Production time shown to the customer. */
  leadTimeDays: 14,
  /** Optional banner, e.g. { text: "Order by 20 December for Christmas" }. */
  deadlineBanner: null as null | { text: string },
  /** Gear / print ids that are temporarily out of stock. */
  unavailable: [] as string[],
};
export type FigureKind = "human" | "pet" | "toddler";
export const kindLabels: Record<FigureKind, string> = { human: "Human", pet: "Pet", toddler: "Toddler" };
export type Line = { label: string; amount: number };
export type FigurePrice = { base: number; lines: Line[]; total: number };
/** What is extra on a figure, itemised. */
export function figurePrice(kind: FigureKind, c: CharacterConfig, p = pricing): FigurePrice {
  const lines: Line[] = [];
  const accessories =
    (c.accessories.style !== "none" ? 1 : 0) +
    (c.accessories.extra !== "none" ? 1 : 0) +
    (c.companion.kind !== "none" ? 1 : 0) +
    [c.gear.hand, c.gear.head, c.gear.back, c.gear.neck, c.gear.face].filter((x) => x !== "none").length;
  if (accessories) lines.push({ label: `Accessories × ${accessories}`, amount: accessories * p.extras.accessory });
  const prints = Object.keys(c.prints).length;
  if (prints) lines.push({ label: `Prints × ${prints}`, amount: prints * p.extras.print });
  if (c.giftBox.enabled) lines.push({ label: "Gift box", amount: p.extras.giftBox });
  const base = p.base[kind];
  return { base, lines, total: base + lines.reduce((s, l) => s + l.amount, 0) };
}
export type SetPrice = {
  figures: (FigurePrice & { discount: number; final: number })[];
  subtotal: number;
  discountTotal: number;
  total: number;
  rate: number;
};
/** Totals of the whole set with the quantity discount on the cheapest positions. */
export function setPrice(items: { kind: FigureKind; config: CharacterConfig }[], p = pricing): SetPrice {
  const priced = items.map((i) => figurePrice(i.kind, i.config, p));
  const n = Math.min(items.length, p.maxFigures);
  const rate = p.discountByCount[n] ?? p.discountByCount[p.maxFigures] ?? 0;
  const priciest = priced.reduce((best, x, i) => (x.total > priced[best].total ? i : best), 0);
  const figures = priced.map((f, i) => {
    const discount = i === priciest || items.length < 2 ? 0 : Math.round(f.total * rate);
    return { ...f, discount, final: f.total - discount };
  });
  const subtotal = priced.reduce((s, f) => s + f.total, 0);
  const discountTotal = figures.reduce((s, f) => s + f.discount, 0);
  return { figures, subtotal, discountTotal, total: subtotal - discountTotal, rate };
}
export const money = (n: number, p = pricing) =>
  new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 }).format(n) + " " + (p.currency === "UAH" ? "₴" : p.currency);
/** Ids used by a design that are marked out of stock. */
export function unavailableParts(c: CharacterConfig, p = pricing) {
  const used = [c.gear.hand, c.gear.head, c.gear.back, c.gear.neck, c.gear.face, ...Object.values(c.prints).map((x) => x?.assetId ?? "")];
  return used.filter((id) => id && p.unavailable.includes(id));
}
