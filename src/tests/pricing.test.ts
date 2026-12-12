import { it, expect } from "vitest";
import { defaults } from "../types/config";
import { figurePrice, setPrice, pricing, unavailableParts, money } from "../commerce/pricing";
import { buildOrderRequest } from "../commerce/order";
import { toddlerPreset, petPreset } from "../commerce/presets";
const plain = () => structuredClone(defaults);
const fig = (kind: "human" | "pet" | "toddler", config = plain()) => ({ id: kind, kind, config });
it("prices base types and itemised extras", () => {
  const c = plain();
  c.accessories.style = "glasses";
  c.gear.hand = "hammer";
  c.giftBox.enabled = true;
  c.prints["torso-front"] = { assetId: "stars", scale: 1, rotation: 0, offsetX: 0, offsetY: 0, tint: "#fff", accent: "#000", mirror: false };
  const p = figurePrice("human", c);
  expect(p.base).toBe(1200);
  expect(p.total).toBe(1200 + 2 * pricing.extras.accessory + pricing.extras.print + pricing.extras.giftBox);
  expect(figurePrice("pet", plain()).total).toBe(300);
  expect(figurePrice("toddler", plain()).total).toBe(250);
});
it("applies 12.5 % for two and 20 % for three to the cheapest positions", () => {
  const two = setPrice([fig("human"), fig("pet")]);
  expect(two.rate).toBe(0.125);
  expect(two.figures[0].discount).toBe(0);
  expect(two.figures[1].discount).toBe(Math.round(300 * 0.125));
  const three = setPrice([fig("toddler"), fig("human"), fig("pet")]);
  expect(three.rate).toBe(0.2);
  expect(three.figures.map((f) => f.discount)).toEqual([50, 0, 60]);
  expect(three.total).toBe(three.subtotal - 110);
  expect(setPrice([fig("human")]).discountTotal).toBe(0);
});
it("flags unavailable parts and formats money", () => {
  const c = plain();
  c.gear.hand = "hammer";
  expect(unavailableParts(c, { ...pricing, unavailable: ["hammer"] })).toEqual(["hammer"]);
  expect(unavailableParts(c)).toEqual([]);
  expect(money(1200)).toContain("₴");
});
it("builds an order request that is honest and holds every figure", () => {
  const r = buildOrderRequest([fig("human"), fig("toddler", toddlerPreset()), fig("pet", petPreset("cat"))], "hi");
  expect(r.kind).toBe("order-request");
  expect(r.notice).toMatch(/not a payment/);
  expect(r.figures).toHaveLength(3);
  expect(r.totals.discountRate).toBe(0.2);
  expect(JSON.stringify(r)).not.toMatch(/@|https?:/);
});
it("has presets for toddlers and pets", () => {
  expect(toddlerPreset().body.height).toBeLessThan(18);
  expect(petPreset("bunny").companion.kind).toBe("bunny");
});
