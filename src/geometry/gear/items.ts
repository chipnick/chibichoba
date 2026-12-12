/**
 * Hobby and work gear: things a figure holds, wears on the head or carries on
 * the back. Every recipe is a handful of solid primitives in millimetres, in a
 * local frame with +Z up and -Y to the front of the figure:
 *  - hand: origin at the centre of the right palm, the handle passes through the fist;
 *  - head: origin at the crown, hats sink a few mm into the head (written for the
 *    default 40 mm wide head, scaled sideways to the real one);
 *  - back: origin on the back of the torso at chest height, the item extends toward +Y;
 *  - neck: origin at the collar front, the torso surface is at local y = -2, the item hangs down;
 *  - face: origin on the eye line, 7.9 mm behind the face front (surface at y ~ -3 centre, +1 at x = 10);
 *    pieces must reach to y >= +1.5 at the sides so they fuse with the head.
 * Colors: "gear" and "accent" follow the user's two gear colors; any other
 * string is a fixed hex (metal, wood, rubber).
 */
export type GearSlot = "hand" | "head" | "back" | "neck" | "face";
export type GearGroup = "work" | "sport" | "music" | "creative" | "games" | "travel";
type V3 = [number, number, number];
export type Prim = {
  k: "box" | "cyl" | "ball";
  c: V3;
  /** box: [w, d, h]; cyl: [r, h, rTop?]; ball: [rx, ry, rz]. */
  s: number[];
  slot: string;
  axis?: "x" | "y" | "z";
  rot?: V3;
};
export type GearItem = {
  id: string;
  slot: GearSlot;
  group: GearGroup;
  name: string;
  uk: string;
  /** Default colors when the item is picked. */
  color: string;
  accent: string;
  prims: Prim[];
};
const METAL = "#b4bac3",
  DARK = "#2e2e33",
  WOOD = "#a9744a",
  GOLD = "#e6b422",
  RUBBER = "#3a3a3f";
const box = (c: V3, s: V3, slot = "gear", rot?: V3): Prim => ({ k: "box", c, s, slot, rot });
const cyl = (
  c: V3,
  r: number,
  h: number,
  slot = "gear",
  axis: "x" | "y" | "z" = "z",
  rTop?: number,
  rot?: V3,
): Prim => ({ k: "cyl", c, s: [r, h, rTop ?? r], slot, axis, rot });
const ball = (c: V3, r: number | V3, slot = "gear", rot?: V3): Prim => ({
  k: "ball",
  c,
  s: typeof r === "number" ? [r, r, r] : r,
  slot,
  rot,
});
const A = "accent";
const it = (
  id: string,
  slot: GearSlot,
  group: GearGroup,
  name: string,
  uk: string,
  color: string,
  accent: string,
  prims: Prim[],
): GearItem => ({ id, slot, group, name, uk, color, accent, prims });
const hand = (...a: [string, GearGroup, string, string, string, string, Prim[]]) =>
  it(a[0], "hand", a[1], a[2], a[3], a[4], a[5], a[6]);
const head = (...a: [string, GearGroup, string, string, string, string, Prim[]]) =>
  it(a[0], "head", a[1], a[2], a[3], a[4], a[5], a[6]);
const neck = (...a: [string, GearGroup, string, string, string, string, Prim[]]) =>
  it(a[0], "neck", a[1], a[2], a[3], a[4], a[5], a[6]);
const face = (...a: [string, GearGroup, string, string, string, string, Prim[]]) =>
  it(a[0], "face", a[1], a[2], a[3], a[4], a[5], a[6]);
const back = (...a: [string, GearGroup, string, string, string, string, Prim[]]) =>
  it(a[0], "back", a[1], a[2], a[3], a[4], a[5], a[6]);

/** A half ring in the XZ plane, built from straight boxes (a headphone band). */
const arc = (r: number, cz: number, a0: number, a1: number, n: number, slot: string, th = 2): Prim[] =>
  Array.from({ length: n }, (_, i) => {
    const t0 = a0 + ((a1 - a0) * i) / n,
      t1 = a0 + ((a1 - a0) * (i + 1)) / n,
      tm = (t0 + t1) / 2,
      len = 2 * r * Math.sin((t1 - t0) / 2) + 0.8;
    return box([r * Math.cos(tm), 0, cz + r * Math.sin(tm)], [len, th, th], slot, [0, -tm - Math.PI / 2, 0]);
  });

export const gearItems: GearItem[] = [
  // ---- Work ---------------------------------------------------------------
  hand("hammer", "work", "Hammer", "Молоток", "#c0392b", "#8a8f98", [
    cyl([0, 0, 3], 1.2, 15, WOOD),
    box([0, 0, 10.5], [8.4, 3.2, 3.6], METAL),
    box([-3.8, 0, 10.5], [1.8, 2.6, 3], A),
  ]),
  hand("wrench", "work", "Wrench", "Гайковий ключ", "#b4bac3", "#e8242b", [
    box([0, 0, 3], [2.2, 1.2, 15], "gear"),
    cyl([0, 0, 10.8], 3.4, 1.4, "gear", "y"),
    box([0, 0, 13.4], [2.4, 1.4, 1.8], A),
  ]),
  hand("flashlight", "work", "Flashlight", "Ліхтарик", "#2e2e33", "#ffd21f", [
    cyl([0, 0, 1], 1.7, 10, "gear"),
    cyl([0, 0, 7.6], 2.9, 3.2, A, "z", 2.2),
    cyl([0, 0, 9.4], 2.0, 0.8, "#fff6c2"),
  ]),
  hand("clipboard", "work", "Clipboard", "Планшет з паперами", "#8b5e3c", "#f4f1ea", [
    box([0, -0.8, 2.5], [9, 1.2, 12], "gear"),
    box([0, -1.6, 2.5], [7.6, 0.6, 10.2], A),
    box([0, -1.0, 8.6], [3.6, 1.8, 1.4], METAL),
  ]),
  hand("spatula", "work", "Spatula", "Лопатка кухаря", "#8a8f98", "#e8242b", [
    cyl([0, 0, 2], 0.9, 13, METAL),
    box([0, 0, 10.6], [5.2, 0.9, 5.2], "accent"),
  ]),
  hand("briefcase", "work", "Briefcase", "Портфель", "#4a3426", "#c9a24a", [
    box([0, 0, -1.2], [1.6, 8, 1.4], A),
    box([0, 0, -6.8], [4.2, 11, 9], "gear"),
    box([0, -2.2, -4.6], [4.6, 2, 1], A),
  ]),
  hand("laptop", "work", "Laptop", "Ноутбук", "#9aa3ad", "#2e2e33", [
    box([0, -1.6, 1.5], [12, 1.3, 8.6], "gear"),
    box([0, -2.3, 1.5], [10.4, 0.4, 7], A),
    box([0, 0, 1.5], [12, 1.6, 1.2], "gear"),
  ]),
  hand("tablet", "work", "Tablet", "Планшет", "#2e2e33", "#4fc3f7", [
    box([0, -1.0, 2], [8.4, 1.2, 11.4], "gear"),
    box([0, -1.7, 2], [7, 0.4, 9.6], A),
  ]),
  hand("microphone", "work", "Microphone", "Мікрофон", "#2e2e33", "#b4bac3", [
    cyl([0, 0, 1], 1.4, 10, "gear"),
    ball([0, 0, 7.8], 3.1, A),
    cyl([0, 0, 5.6], 2.2, 1, "gear"),
  ]),
  hand("camera", "work", "Camera", "Фотоапарат", "#2e2e33", "#b4bac3", [
    box([0, -1, 1.5], [9.6, 4.6, 5.6], "gear"),
    cyl([0, -4.4, 1.5], 2.1, 2.6, A, "y"),
    box([-2.8, -1, 4.9], [2.4, 2.4, 1.2], "gear"),
  ]),
  // ---- Creative -----------------------------------------------------------
  hand("paintbrush", "creative", "Paintbrush", "Пензлик", "#a9744a", "#e8242b", [
    cyl([0, 0, 2.5], 0.95, 14, "gear"),
    cyl([0, 0, 10.6], 1.25, 3.2, METAL),
    cyl([0, 0, 13.4], 1.3, 3, A, "z", 0.2),
  ]),
  hand("palette", "creative", "Paint palette", "Палітра", "#d9b48a", "#e8242b", [
    ball([0, -1.2, 2], [6.4, 0.9, 5.2], "gear"),
    ball([-2.4, -2.1, 3.6], [1.2, 0.9, 1.2], A),
    ball([1.4, -2.1, 4.4], [1.2, 0.9, 1.2], "#4fa3ff"),
    ball([3.2, -2.1, 1.6], [1.2, 0.9, 1.2], "#ffd21f"),
  ]),
  hand("book", "creative", "Book", "Книжка", "#2f5fd0", "#f4f1ea", [
    box([0, -1.2, 2.5], [8.4, 2.6, 11], "gear"),
    box([0.3, -1.2, 2.5], [8.0, 2.2, 10.6], A),
    box([-4.1, -1.2, 2.5], [0.9, 2.8, 11.4], "gear"),
  ]),
  // ---- Sport ---------------------------------------------------------------
  hand("football", "sport", "Football", "Футбольний м'яч", "#f4f1ea", "#2e2e33", [
    ball([0, -1.0, 2.8], 4.4, "gear"),
    ball([0, -4.5, 3.4], [1.6, 0.7, 1.6], A),
    ball([3.6, -1.2, 5.6], [1.5, 0.7, 1.5], A),
  ]),
  hand("basketball", "sport", "Basketball", "Баскетбольний м'яч", "#ff7a1a", "#2e2e33", [
    ball([0, -1.0, 2.8], 4.6, "gear"),
    box([0, -1.0, 2.8], [9.6, 0.7, 0.7], A),
    box([0, -1.0, 2.8], [0.7, 9.6, 0.7], A),
  ]),
  hand("tennis-racket", "sport", "Tennis racket", "Тенісна ракетка", "#4cc23f", "#f4f1ea", [
    cyl([0, 0, 1], 1.0, 8, RUBBER),
    ball([0, 0, 10.5], [5.4, 0.8, 6.8], "gear"),
    ball([0, -0.3, 10.5], [3.8, 0.9, 5.2], A),
  ]),
  hand("baseball-bat", "sport", "Baseball bat", "Бейсбольна бита", "#c8a06a", "#e8242b", [
    cyl([0, 0, 0], 1.0, 8, "gear", "z", 1.0),
    cyl([0, 0, 8.0], 1.6, 9, "gear", "z", 1.0),
    cyl([0, 0, 2], 1.15, 2.2, A),
  ]),
  hand("trophy", "sport", "Trophy", "Кубок", "#e6b422", "#8a5a1a", [
    cyl([0, 0, 1.7], 0.9, 6, "gear"),
    cyl([0, 0, 5.2], 1.4, 1.4, "gear", "z", 4.2),
    cyl([0, 0, 8.2], 4.3, 5, "gear", "z", 4.8),
    box([0, 0, -1.6], [5.2, 5.2, 1.6], A),
  ]),
  // ---- Music --------------------------------------------------------------
  hand("ukulele", "music", "Ukulele", "Укулеле", "#d9a066", "#3a2a1c", [
    cyl([0, 0, 3], 0.9, 14, A),
    ball([0, -0.6, -5.5], [3.9, 1.4, 5.2], "gear"),
    ball([0, -1.5, -5.5], [1.2, 0.5, 1.2], A),
    box([0, 0, 11], [1.8, 1.2, 2.6], A),
  ]),
  // ---- Games --------------------------------------------------------------
  hand("gamepad", "games", "Game controller", "Геймпад", "#e8242b", "#2e2e33", [
    box([0, -1.0, 1.5], [10, 3, 4.4], "gear"),
    ball([-4.4, -1.0, 1.5], [2, 1.6, 2.6], "gear"),
    ball([4.4, -1.0, 1.5], [2, 1.6, 2.6], "gear"),
    cyl([-3, -2.9, 2], 0.9, 0.8, A, "y"),
    cyl([3, -2.9, 2], 0.9, 0.8, A, "y"),
  ]),
  // ---- Travel -------------------------------------------------------------
  hand("umbrella", "travel", "Umbrella", "Парасоля", "#e8242b", "#2e2e33", [
    cyl([0, 0, 4], 0.65, 20, A),
    cyl([0, 0, 14], 9.5, 3.6, "gear", "z", 0.3),
    ball([0, 0, 16.2], 0.9, A),
  ]),
  hand("suitcase", "travel", "Suitcase", "Валіза", "#2f9bd6", "#2e2e33", [
    box([0, 0, -1.6], [1.6, 7, 3], A),
    box([0, 0, -9.6], [5.2, 12, 14.4], "gear"),
    box([0, 0, -9.6], [5.6, 12.4, 1.2], A),
  ]),
  hand("fishing-rod", "travel", "Fishing rod", "Вудка", "#7a5a3a", "#e8242b", [
    cyl([0, 0, 2], 0.9, 8, RUBBER),
    cyl([0, -2.57, 12.5], 0.75, 15, "gear", "z", 0.5, [0.35, 0, 0]),
    cyl([0, -1.6, 3.6], 1.6, 1.4, A, "x"),
  ]),
  hand("telescope", "travel", "Telescope", "Телескоп", "#2f5fd0", "#c9a24a", [
    cyl([0, -1.5, 3], 2.0, 10, "gear", "y", 2.0, [Math.PI - 0.9, 0, 0]),
    cyl([0, -5.4, 7.9], 2.7, 3.6, A, "y", 2.7, [Math.PI - 0.9, 0, 0]),
    cyl([0, 0, 0], 1.0, 6, METAL),
  ]),
  // ---- Head ----------------------------------------------------------------
  head("chef-hat", "work", "Chef hat", "Ковпак кухаря", "#fbfbfb", "#e8242b", [
    cyl([0, 0, -1.5], 12.6, 5, "gear"),
    ball([0, 0, 5.5], [13.4, 13.4, 7.5], "gear"),
    cyl([0, 0, -2], 12.9, 1.6, A),
  ]),
  head("hard-hat", "work", "Hard hat", "Каска", "#ffd21f", "#2e2e33", [
    ball([0, 0, -1], [13.9, 14.4, 10], "gear"),
    cyl([0, 0, -6], 15.2, 1.2, "gear"),
    box([0, -14.4, -5.4], [12, 7, 1.2], "gear"),
    box([0, -1, 8.6], [2.4, 20, 2.2], A),
  ]),
  head("headphones", "music", "Headphones", "Навушники", "#e8242b", "#2e2e33", [
    ...arc(14.2, -12.5, 0.12, Math.PI - 0.12, 12, "gear", 2.4),
    cyl([-14.2, 0, -12.5], 4.6, 3.6, A, "x"),
    cyl([14.2, 0, -12.5], 4.6, 3.6, A, "x"),
    cyl([-15.5, 0, -12.5], 4.8, 1.2, "gear", "x"),
    cyl([15.5, 0, -12.5], 4.8, 1.2, "gear", "x"),
  ]),
  head("graduation-cap", "creative", "Graduation cap", "Академічна шапочка", "#2e2e33", "#e6b422", [
    cyl([0, 0, -2.2], 11.8, 6.4, "gear"),
    box([0, 0, 1.6], [25, 25, 1.6], "gear", [0, 0, Math.PI / 4]),
    ball([0, 0, 3], 1.2, A),
    ball([8, -8, 1.2], 1.3, A),
    cyl([8, -8, -1.2], 0.55, 3, A),
  ]),
  head("straw-hat", "travel", "Straw hat", "Солом'яний капелюх", "#e3c887", "#e8242b", [
    cyl([0, 0, -4.2], 21, 1.3, "gear"),
    cyl([0, 0, -0.8], 12.2, 7.6, "gear", "z", 11.2),
    cyl([0, 0, -2.6], 12.5, 1.6, A),
  ]),
  head("party-hat", "games", "Party hat", "Святковий ковпак", "#ff4fa3", "#ffd21f", [
    cyl([0, 0, 6], 9.2, 19, "gear", "z", 0.4),
    ball([0, 0, 15.8], 2.2, A),
    cyl([0, 0, -2.2], 9.4, 1.6, A),
  ]),
  head("peaked-cap", "work", "Peaked cap", "Кашкет з козирком", "#2f4a8a", "#e6b422", [
    cyl([0, 0, -1.6], 12.8, 5.6, "gear"),
    cyl([0, 0, 1.4], 14.2, 1.6, "gear", "z", 12.6),
    box([0, -13.6, -4.2], [14, 8, 1.2], DARK),
    ball([0, -12.6, -1.4], 1.7, A),
  ]),
  head("bike-helmet", "sport", "Cycling helmet", "Велошолом", "#4cc23f", "#fbfbfb", [
    ball([0, 0.4, -2.2], [13.8, 14.8, 9.8], "gear"),
    box([0, 0, 5.4], [3, 20, 1.6], A),
    box([0, -14, -7], [12.6, 4, 1.2], "gear"),
  ]),
  head("cat-ears", "games", "Cat ears", "Котячі вушка", "#ff4fa3", "#fbfbfb", [
    cyl([-7.2, 0, 3.4], 4.4, 8, "gear", "z", 0.4, [0, -0.22, 0]),
    cyl([7.2, 0, 3.4], 4.4, 8, "gear", "z", 0.4, [0, 0.22, 0]),
    cyl([-6.4, -1.2, 2.4], 2.4, 5, A, "z", 0.2, [0, -0.2, 0]),
    cyl([6.4, -1.2, 2.4], 2.4, 5, A, "z", 0.2, [0, 0.2, 0]),
    cyl([0, 0, -1.4], 12.6, 5.6, "gear", "z"),
  ]),
  // ---- Back ----------------------------------------------------------------
  back("cape", "games", "Hero cape", "Плащ героя", "#e8242b", "#ffd21f", [
    box([0, 1.4, -3], [19, 2.4, 22], "gear"),
    box([0, 0.4, 7.6], [13, 2, 2.6], A),
  ]),
  back("wings", "games", "Angel wings", "Крильця", "#fbfbfb", "#ffd21f", [
    ball([-9.5, 2.6, 2], [8.6, 1.6, 11], "gear", [0, -0.3, -0.35]),
    ball([9.5, 2.6, 2], [8.6, 1.6, 11], "gear", [0, 0.3, 0.35]),
    cyl([0, 1, 2], 2.4, 2.4, A, "y"),
  ]),
  back("skateboard-back", "sport", "Skateboard", "Скейтборд", "#ff7a1a", "#2e2e33", [
    box([0, 2.1, -2], [6.6, 1.6, 24], "gear"),
    cyl([-2.2, 3.7, 6], 1.5, 1.4, DARK, "x"),
    cyl([2.2, 3.7, 6], 1.5, 1.4, DARK, "x"),
    cyl([-2.2, 3.7, -10], 1.5, 1.4, DARK, "x"),
    cyl([2.2, 3.7, -10], 1.5, 1.4, DARK, "x"),
  ]),
  back("guitar-back", "music", "Guitar on the back", "Гітара за спиною", "#d9a066", "#3a2a1c", [
    ball([0, 2.4, -8.5], [6.6, 1.7, 8], "gear"),
    ball([0, 2.4, -4], [4.6, 1.7, 4.6], "gear"),
    box([0, 2.4, 6.5], [2.0, 1.3, 14], A),
    box([0, 2.4, 14.4], [2.8, 1.3, 3], A),
    ball([0, 4.0, -8.5], [1.5, 0.5, 1.5], A),
  ]),
  back("diving-tanks", "sport", "Diving tanks", "Акваланг", "#2f9bd6", "#ffd21f", [
    cyl([-3.5, 3.4, -3], 2.7, 17, "gear"),
    cyl([3.5, 3.4, -3], 2.7, 17, "gear"),
    cyl([-3.5, 3.4, 6.2], 1.2, 2.2, A),
    cyl([3.5, 3.4, 6.2], 1.2, 2.2, A),
    box([0, 3.4, 3], [6, 1.4, 1.6], METAL),
  ]),
  back("surfboard", "sport", "Surfboard", "Дошка для серфінгу", "#ffd21f", "#2f9bd6", [
    ball([0, 3.0, -1], [5.6, 1.5, 17], "gear", [0.0, 0, 0]),
    box([0, 4.4, -1], [1.2, 0.5, 28], A),
  ]),
];

const G = "gear";
const TAU = Math.PI * 2;
const ring = (r: number, cz: number, n: number, slot: string, th: number) => arc(r, cz, 0, TAU, n, slot, th);
gearItems.push(
  // ---- Work and hobbies in hand ---------------------------------------------
  hand("syringe", "work", "Syringe", "Шприц", "#e8f4ff", "#e8242b", [
    cyl([0, 0, 2], 1.5, 8, G),
    cyl([0, 0, 2.6], 1.55, 3.4, A),
    cyl([0, 0, 8.5], 0.75, 5, METAL),
    box([0, 0, 11], [4.4, 1.2, 0.9], G),
    cyl([0, 0, -4.6], 0.5, 5.6, METAL),
  ]),
  hand("saw", "work", "Hand saw", "Пилка", "#a9744a", "#b4bac3", [
    box([0, 0, 0], [1.8, 3.4, 5.2], G),
    box([0, 0, 8.4], [0.9, 3.8, 13], A),
  ]),
  hand("scissors", "work", "Hair scissors", "Ножиці перукаря", "#b4bac3", "#e8242b", [
    box([-0.9, 0, 6.5], [1.1, 0.9, 13], METAL, [0, 0, 0.1]),
    box([0.9, 0, 6.5], [1.1, 0.9, 13], METAL, [0, 0, -0.1]),
    cyl([-1.9, 0, -1.4], 1.9, 1.1, A, "y"),
    cyl([1.9, 0, -1.4], 1.9, 1.1, A, "y"),
  ]),
  hand("tray", "work", "Serving tray", "Піднос офіціанта", "#b4bac3", "#e8242b", [
    cyl([0, 0, 3.5], 1.0, 8, G),
    cyl([0, 0, 7.2], 8, 0.9, G),
    cyl([-2.4, 0, 9.4], 1.6, 3.6, "#cfeaff"),
    cyl([2.8, 0, 9.0], 1.5, 2.8, A),
  ]),
  hand("cake", "work", "Cake", "Торт", "#f6d9c2", "#e8242b", [
    cyl([0, 0, 1.6], 1.0, 3.4, METAL),
    cyl([0, 0, 3.2], 5.2, 0.9, METAL),
    cyl([0, 0, 5.6], 3.8, 4, G),
    cyl([0, 0, 7.9], 4.0, 1.0, "#fbfbfb"),
    ball([0, 0, 9.0], 1.1, A),
  ]),
  hand("watering-can", "work", "Watering can", "Лійка", "#4cc23f", "#2e2e33", [
    cyl([0, 0, -3, ], 3.6, 7, G),
    box([0, 0, 1.6], [1.6, 5, 3.4], G),
    cyl([0, -6.4, -1.6], 1.0, 6.6, G, "y", 1.4, [-0.45, 0, 0]),
    cyl([0, -9.4, -0.3], 1.9, 1.0, A, "y", 1.9, [-0.45, 0, 0]),
  ]),
  hand("pitchfork", "work", "Pitchfork", "Вила", "#a9744a", "#b4bac3", [
    cyl([0, 0, 3], 0.9, 16, G),
    box([0, 0, 11.4], [6.2, 1.1, 1.1], A),
    cyl([-2.6, 0, 14.4], 0.55, 5, A),
    cyl([0, 0, 14.4], 0.55, 5, A),
    cyl([2.6, 0, 14.4], 0.55, 5, A),
  ]),
  hand("steering-wheel", "work", "Steering wheel", "Кермо", "#2e2e33", "#e8242b", [
    ...ring(4.6, 2.5, 14, G, 1.7),
    cyl([0, 0, 2.5], 1.5, 1.6, A, "y"),
    box([0, 0, 2.5], [9, 1.0, 1.0], G),
    box([0, 0, 2.5], [1.0, 1.0, 9], G),
  ]),
  hand("parcel", "work", "Parcel", "Посилка", "#c8a47c", "#f4f1ea", [
    box([0, -2.5, 1.5], [9, 6, 7], G),
    box([0, -2.5, 1.5], [9.4, 1.4, 7.4], A),
    box([0, -2.5, 1.5], [1.4, 6.4, 7.4], A),
  ]),
  hand("calculator", "work", "Calculator", "Калькулятор", "#2e2e33", "#4fc3f7", [
    box([0, -1.2, 1.5], [6, 1.6, 9.6], G),
    box([0, -2.0, 5.2], [4.6, 0.5, 2.4], A),
    box([0, -2.0, 0.2], [4.6, 0.5, 5], "#8a8f98"),
  ]),
  hand("magnifier", "work", "Magnifying glass", "Лупа", "#a9744a", "#b4bac3", [
    cyl([0, 0, 2.3], 0.9, 10.6, G),
    ...ring(3.9, 11.2, 12, A, 1.5),
    cyl([0, 0, 11.2], 3.2, 0.7, "#cfeaff", "y"),
  ]),
  hand("flask", "work", "Lab flask", "Колба", "#cfeaff", "#4cc23f", [
    cyl([0, -1, 1.5], 3.4, 6, G, "z", 1.1),
    cyl([0, -1, 6.4], 1.1, 3.8, G),
    cyl([0, -1, 0.4], 3.3, 2.6, A, "z", 2.6),
  ]),
  hand("microscope", "work", "Microscope", "Мікроскоп", "#2e2e33", "#b4bac3", [
    box([0, -1, -1.6], [5.4, 5.6, 1.6], G),
    cyl([0, 0.6, 3.5], 0.95, 9, G),
    cyl([0, -1.6, 6.4], 1.2, 6, A, "z", 1.2, [0.35, 0, 0]),
    box([0, -1, 2.4], [4.2, 3.6, 0.9], A),
  ]),
  hand("gavel", "work", "Gavel", "Молоток судді", "#8b5e3c", "#c9a24a", [
    cyl([0, 0, 2], 0.9, 9, G),
    cyl([0, 0, 8.2], 1.9, 6, G, "x"),
    cyl([-2.3, 0, 8.2], 2.1, 0.8, A, "x"),
    cyl([2.3, 0, 8.2], 2.1, 0.8, A, "x"),
  ]),
  hand("clapperboard", "creative", "Clapperboard", "Хлопавка", "#2e2e33", "#f4f1ea", [
    box([0, -1.2, 1.5], [9, 1.0, 7.5], G),
    box([0, -1.4, 6.1], [9.4, 1.6, 2.4], A, [0.12, 0, 0]),
    box([0, -1.8, 2.5], [6.6, 0.5, 3.4], A),
  ]),
  hand("blueprint", "work", "Blueprint roll", "Рулон креслень", "#f4f1ea", "#2f5fd0", [
    cyl([0, -0.8, 1], 2.4, 13, G),
    cyl([0, -0.8, 5], 2.6, 1.2, A),
    cyl([0, -0.8, -3.2], 2.6, 1.2, A),
  ]),
  hand("drumstick", "music", "Drumstick", "Барабанна паличка", "#d9b48a", "#8a5a1a", [
    cyl([0, 0, 2], 0.85, 14, G, "z", 0.65),
    ball([0, 0, 9.2], 1.1, A),
  ]),
  hand("boxing-glove", "sport", "Boxing glove", "Боксерська рукавичка", "#e8242b", "#fbfbfb", [
    ball([0, -1, 2.2], [3.6, 3.4, 4.2], G),
    ball([-2.9, -2.2, 1.2], [1.4, 1.4, 1.8], G),
    cyl([0, 0, -1.8], 2.8, 2.2, A),
  ]),
  hand("volleyball", "sport", "Volleyball", "Волейбольний м'яч", "#fbfbfb", "#2f5fd0", [
    ball([0, -1.0, 2.8], 4.4, G),
    box([0, -1.0, 2.8], [9.2, 0.7, 0.7], A),
    box([0, -1.0, 2.8], [0.7, 9.2, 0.7], A, [0.9, 0, 0]),
  ]),
  hand("chess-king", "games", "Chess king", "Шаховий король", "#2e2e33", "#e6b422", [
    cyl([0, 0, -2.4], 2.6, 1.4, G),
    cyl([0, 0, 1.8], 1.4, 7, G, "z", 0.9),
    cyl([0, 0, 5.6], 2.0, 1.0, A),
    box([0, 0, 7.6], [0.9, 0.9, 3.2], A),
    box([0, 0, 8.0], [2.8, 0.9, 0.9], A),
  ]),
  hand("yarn", "creative", "Yarn and needles", "Клубок і спиці", "#ff4fa3", "#b4bac3", [
    ball([0, -2, 1.5], 3.8, G),
    cyl([-1.2, -2, 6], 0.5, 10, A, "z", 0.5, [0, 0.35, 0]),
    cyl([1.2, -2, 6], 0.5, 10, A, "z", 0.5, [0, -0.35, 0]),
  ]),
  hand("bouquet", "travel", "Bouquet", "Букет", "#ff4fa3", "#ffd21f", [
    cyl([0, 0, 1], 1.0, 8, "#3f9f3f"),
    cyl([0, 0, 3.6], 0.5, 7, "#f4f1ea", "z", 3.4),
    ball([-2, 0, 6.8], 1.9, G),
    ball([2, 0, 6.8], 1.9, A),
    ball([0, -1.6, 7.4], 1.9, G),
    ball([0, 1.6, 7.2], 1.9, A),
    ball([0, 0, 8.2], 1.7, G),
  ]),
  hand("balloon", "games", "Balloon", "Повітряна кулька", "#e8242b", "#ffd21f", [
    cyl([0, 0, 5.5], 0.45, 11, "#f4f1ea"),
    ball([0, 0, 15], [3.8, 3.8, 4.8], G),
    cyl([0, 0, 10.2], 0.2, 1.4, A, "z", 0.9),
  ]),
  // ---- Head -----------------------------------------------------------------
  head("nurse-cap", "work", "Nurse cap", "Шапочка медика", "#fbfbfb", "#e8242b", [
    cyl([0, 0, -1, ], 10.8, 5.2, G),
    box([0, -10.4, -0.6], [3.2, 0.9, 1.0], A),
    box([0, -10.4, -0.6], [1.0, 0.9, 3.2], A),
    cyl([0, 0, -3.4], 11.4, 1.4, G),
  ]),
  head("beret", "creative", "Beret", "Берет", "#e8242b", "#2e2e33", [
    ball([0.8, 0, -1.4], [13.6, 13.6, 5.2], G),
    cyl([0, 0, 3.6], 0.9, 2.2, A),
  ]),
  head("fire-helmet", "work", "Fire helmet", "Каска пожежника", "#e8242b", "#ffd21f", [
    ball([0, 0, -1], [13.9, 14.4, 9.5], G),
    box([0, 15, -6.4], [16, 8, 1.2], G, [-0.3, 0, 0]),
    box([0, 0, 8.2], [2, 22, 2.2], A),
    cyl([0, -13.8, 0.6], 3.2, 1.2, A, "y"),
  ]),
  head("cowboy-hat", "travel", "Cowboy hat", "Ковбойський капелюх", "#8b5e3c", "#e6b422", [
    cyl([0, 0, -4.4], 20, 1.1, G),
    cyl([0, 0, 0], 11.8, 8.4, G, "z", 10),
    cyl([0, 0, -2.6], 12.2, 1.6, A),
  ]),
  head("wizard-hat", "games", "Wizard hat", "Капелюх чарівника", "#4b2fa8", "#ffd21f", [
    cyl([0, 0, 8], 12, 22, G, "z", 0.5),
    cyl([0, 0, -3.6], 18, 1.0, G),
    cyl([0, 0, -2.2], 12.2, 2.0, A),
    ball([0, -9.6, 2.5], 1.5, A),
  ]),
  head("crown", "games", "Crown", "Корона", "#e6b422", "#e8242b", [
    cyl([0, 0, -1.2], 12.2, 3.8, G),
    ...Array.from({ length: 6 }, (_, i) =>
      cyl([11 * Math.cos((i * TAU) / 6), 11 * Math.sin((i * TAU) / 6), 2.6], 2.3, 5.2, G, "z", 0.3),
    ),
    ball([0, -12.2, -1.2], 1.3, A),
  ]),
  head("santa-hat", "games", "Santa hat", "Ковпак Санти", "#e8242b", "#fbfbfb", [
    cyl([0, 0, 5], 12.4, 18, G, "z", 1.5),
    cyl([0, 0, -2.6], 12.9, 3.2, "#fbfbfb"),
    ball([0, 0, 14.6], 2.2, "#fbfbfb"),
  ]),
  head("sailor-cap", "travel", "Sailor cap", "Матроска", "#fbfbfb", "#2f5fd0", [
    cyl([0, 0, -1.4], 12, 4.6, G),
    cyl([0, 0, 1.4], 12.6, 1.0, G),
    cyl([0, 0, -3], 12.3, 1.4, A),
  ]),
  head("top-hat", "games", "Top hat", "Циліндр", "#2e2e33", "#e8242b", [
    cyl([0, 0, -4.4], 17, 1.0, G),
    cyl([0, 0, 2.4], 10.8, 13, G),
    cyl([0, 0, -2.4], 11.2, 2.2, A),
  ]),
  head("viking-helmet", "games", "Viking helmet", "Шолом вікінга", "#b4bac3", "#f4f1ea", [
    ball([0, 0, -1.2], [13.6, 14, 8.6], G),
    cyl([-10.6, 0, 2.6], 1.9, 9, A, "z", 0.6, [0, -0.9, 0]),
    cyl([10.6, 0, 2.6], 1.9, 9, A, "z", 0.6, [0, 0.9, 0]),
    box([0, -13.3, -3.4], [1.6, 1.4, 6], G),
  ]),
  // ---- Back -------------------------------------------------------------------
  back("skis", "sport", "Skis", "Лижі", "#2f5fd0", "#fbfbfb", [
    box([-2.4, 2.4, 0], [1.9, 0.9, 32], G),
    box([2.4, 2.4, 0], [1.9, 0.9, 32], G),
    box([-2.4, 3.0, 0], [1.9, 0.4, 8], A),
    box([2.4, 3.0, 0], [1.9, 0.4, 8], A),
  ]),
  back("snowboard", "sport", "Snowboard", "Сноуборд", "#7a42d1", "#ffd21f", [
    box([0, 2.4, -1], [7.6, 1.2, 26], G),
    box([0, 3.4, 4], [5, 1.4, 2.4], A),
    box([0, 3.4, -6], [5, 1.4, 2.4], A),
  ]),
  back("jetpack", "games", "Jetpack", "Реактивний ранець", "#b4bac3", "#ff7a1a", [
    cyl([-3.8, 4, -1], 3.0, 14, G),
    cyl([3.8, 4, -1], 3.0, 14, G),
    box([0, 3.4, 2], [8, 1.6, 2], METAL),
    cyl([-3.8, 4, -9.6], 1.2, 3.2, A, "z", 2.2),
    cyl([3.8, 4, -9.6], 1.2, 3.2, A, "z", 2.2),
  ]),
  back("tent-roll", "travel", "Tent roll", "Намет", "#4cc23f", "#2e2e33", [
    cyl([0, 4.2, -4], 3.2, 19, G, "x"),
    cyl([-5, 4.2, -4], 3.4, 1.4, A, "x"),
    cyl([5, 4.2, -4], 3.4, 1.4, A, "x"),
  ]),
  back("butterfly-wings", "games", "Butterfly wings", "Крила метелика", "#ff4fa3", "#7a42d1", [
    ball([-8.6, 2.8, 4.5], [7.8, 1.2, 8.6], G, [0, -0.2, -0.4]),
    ball([8.6, 2.8, 4.5], [7.8, 1.2, 8.6], G, [0, 0.2, 0.4]),
    ball([-6.6, 2.8, -5.2], [5.2, 1.2, 6.4], A, [0, 0.15, 0.3]),
    ball([6.6, 2.8, -5.2], [5.2, 1.2, 6.4], A, [0, -0.15, -0.3]),
    cyl([0, 1.6, 0], 1.6, 12, METAL),
  ]),
  // ---- Neck -----------------------------------------------------------------
  neck("bow-tie", "work", "Bow tie", "Метелик", "#e8242b", "#fbfbfb", [
    cyl([2.8, -2.6, -1.8], 2.2, 4.8, G, "x", 0.6),
    cyl([-2.8, -2.6, -1.8], 2.2, 4.8, G, "x", 0.6, [0, 0, Math.PI]),
    ball([0, -2.8, -1.8], 1.3, A),
  ]),
  neck("necktie", "work", "Necktie", "Краватка", "#2f5fd0", "#fbfbfb", [
    ball([0, -2.8, -1.2], 1.5, G),
    box([0, -2.6, -6.2], [2.6, 3.2, 8], G),
    box([0, -2.6, -10.4], [3.4, 3.2, 3], G),
    box([0, -4.0, -7], [2.6, 0.5, 1.2], A),
  ]),
  neck("medal", "sport", "Gold medal", "Золота медаль", "#2f5fd0", "#e6b422", [
    box([0, -2.6, -4.2], [2.4, 3.2, 8.4], G),
    cyl([0, -3.2, -9.4], 3.3, 1.6, A, "y"),
    cyl([0, -4.0, -9.4], 2.3, 0.6, "#f6d453", "y"),
  ]),
  neck("lanyard-badge", "work", "Badge on a lanyard", "Бейдж", "#2f5fd0", "#fbfbfb", [
    box([0, -2.6, -4.6], [3.2, 3.2, 9.2], G),
    box([0, -3.2, -11], [6, 1.6, 7.6], A),
    box([0, -4.1, -10], [4.6, 0.4, 2.6], "#8a8f98"),
  ]),
  neck("whistle", "sport", "Whistle", "Свисток", "#e8242b", "#b4bac3", [
    box([0, -2.6, -4], [1.6, 3.2, 8], G),
    cyl([0, -3.4, -8.6], 1.7, 5, A, "x"),
    box([2.8, -3.4, -8.6], [2.4, 1.6, 1.6], A),
  ]),
  neck("heart-pendant", "games", "Heart pendant", "Кулон-серце", "#e8242b", "#e6b422", [
    box([0, -2.6, -3.4], [1.1, 3.2, 6.8], A),
    ball([-1.3, -3.4, -7.4], 1.7, G),
    ball([1.3, -3.4, -7.4], 1.7, G),
    cyl([0, -3.4, -8.8], 0.3, 3.4, G, "z", 3.2),
  ]),
  neck("stethoscope", "work", "Stethoscope", "Стетоскоп", "#2e2e33", "#b4bac3", [
    box([-2.4, -2.6, -4.6], [1.0, 3.2, 9.2], G),
    box([2.4, -2.6, -4.6], [1.0, 3.2, 9.2], G),
    box([0, -2.6, -9.4], [5.8, 3.2, 1.0], G),
    box([0, -2.6, -11.6], [1.0, 3.2, 4], G),
    cyl([0, -3.2, -14.2], 2.6, 1.8, A, "y"),
  ]),
  // ---- Face -------------------------------------------------------------------
  face("swim-goggles", "sport", "Swimming goggles", "Окуляри для плавання", "#4fc3f7", "#2e2e33", [
    cyl([-5.2, -1.5, 0], 4.2, 7, "#cfeaff", "y"),
    cyl([5.2, -1.5, 0], 4.2, 7, "#cfeaff", "y"),
    cyl([-5.2, -2.9, 0], 4.9, 2.6, G, "y"),
    cyl([5.2, -2.9, 0], 4.9, 2.6, G, "y"),
    box([0, -3.6, 0.4], [3.4, 1.6, 1.6], A),
    box([-10.4, 0, 0], [1.6, 9, 1.6], A),
    box([10.4, 0, 0], [1.6, 9, 1.6], A),
  ]),
  face("vr-headset", "games", "VR headset", "VR-окуляри", "#2e2e33", "#4fc3f7", [
    box([0, -0.8, 0.5], [22, 12, 9], G),
    box([0, -6.9, 0.5], [20, 0.8, 7.4], A),
    box([-11.2, 2.2, 0.5], [1.8, 8, 3.4], G),
    box([11.2, 2.2, 0.5], [1.8, 8, 3.4], G),
  ]),
  face("clown-nose", "games", "Clown nose", "Ніс клоуна", "#e8242b", "#ffffff", [
    ball([0, -3.2, -3.0], 2.7, G),
  ]),
  face("moustache", "games", "Moustache", "Вуса", "#3a2a1c", "#2e2e33", [
    ball([-2.6, -3.0, -4.6], [2.8, 2.4, 1.2], G, [0, 0, 0.3]),
    ball([2.6, -3.0, -4.6], [2.8, 2.4, 1.2], G, [0, 0, -0.3]),
    ball([0, -3.0, -4.4], [1.3, 2.4, 1.2], G),
  ]),
  face("surgical-mask", "work", "Face mask", "Маска", "#8ed3f0", "#fbfbfb", [
    box([0, -1.6, -5.2], [17, 8, 7.5], G),
    box([0, -5.6, -5.2], [14, 0.4, 0.9], A),
    box([-9.2, 1.8, -3.6], [1.2, 6, 3], A),
    box([9.2, 1.8, -3.6], [1.2, 6, 3], A),
  ]),
  face("eyepatch", "games", "Eyepatch", "Пов'язка пірата", "#2e2e33", "#2e2e33", [
    cyl([4.6, -3.8, 0.3], 3.3, 3.8, G, "y"),
    box([0, -1.2, 1.0], [17, 5.6, 0.9], A),
  ]),
  face("3d-glasses", "creative", "3D glasses", "3D-окуляри", "#e8242b", "#fbfbfb", [
    box([-5.2, -1, 0], [9.6, 6, 6.6], A),
    box([5.2, -1, 0], [9.6, 6, 6.6], A),
    box([-5.2, -4.2, 0], [7, 0.9, 4.6], G),
    box([5.2, -4.2, 0], [7, 0.9, 4.6], "#4fa3ff"),
    box([-10.4, 0, 0], [1.4, 9, 1.4], A),
    box([10.4, 0, 0], [1.4, 9, 1.4], A),
  ]),
face("square-glasses", "creative", "Square glasses", "Квадратні окуляри", "#2e2e33", "#cfeaff", [
    box([-5.2, -2.2, 0], [7.4, 1.0, 5.6], G),
    box([5.2, -2.2, 0], [7.4, 1.0, 5.6], G),
    box([-5.2, -2.7, 0], [5.6, 0.6, 3.8], "#cfeaff"),
    box([5.2, -2.7, 0], [5.6, 0.6, 3.8], "#cfeaff"),
    box([0, -2.2, 1.2], [3.4, 1.0, 0.9], G),
    box([-10.2, 0, 1.2], [1.0, 9, 0.9], G),
    box([10.2, 0, 1.2], [1.0, 9, 0.9], G),
  ]),
  face("cat-eye-glasses", "creative", "Cat-eye glasses", "Окуляри котяче око", "#e8242b", "#cfeaff", [
    ball([-5.2, -2.4, 0], [3.9, 0.9, 2.8], G, [0, 0.25, 0]),
    ball([5.2, -2.4, 0], [3.9, 0.9, 2.8], G, [0, -0.25, 0]),
    ball([-5.2, -2.9, 0], [3.0, 0.5, 2.0], "#cfeaff"),
    ball([5.2, -2.9, 0], [3.0, 0.5, 2.0], "#cfeaff"),
    box([0, -2.2, 0.8], [3.0, 1.0, 0.9], G),
    box([-10.2, 0, 1.2], [1.0, 9, 0.9], G),
    box([10.2, 0, 1.2], [1.0, 9, 0.9], G),
  ]),
  face("aviator-glasses", "travel", "Aviator glasses", "Авіатори", "#e6b422", "#7a8fa6", [
    ball([-5.0, -2.4, -0.4], [4.4, 0.9, 3.9], METAL),
    ball([5.0, -2.4, -0.4], [4.4, 0.9, 3.9], METAL),
    ball([-5.0, -2.9, -0.4], [3.6, 0.5, 3.1], A),
    ball([5.0, -2.9, -0.4], [3.6, 0.5, 3.1], A),
    box([0, -2.4, 1.6], [2.6, 0.9, 0.7], METAL),
    box([-10.2, 0, 1.4], [1.0, 9, 0.8], METAL),
    box([10.2, 0, 1.4], [1.0, 9, 0.8], METAL),
  ]),
  face("heart-glasses", "games", "Heart glasses", "Окуляри-сердечка", "#ff4fa3", "#ffc1dc", [
    ball([-6.8, -2.4, 0.8], 2.6, G),
    ball([-3.6, -2.4, 0.8], 2.6, G),
    ball([6.8, -2.4, 0.8], 2.6, G),
    ball([3.6, -2.4, 0.8], 2.6, G),
    ball([-5.2, -2.4, -2.0], [3.2, 1.0, 2.6], G),
    ball([5.2, -2.4, -2.0], [3.2, 1.0, 2.6], G),
    box([-10.2, 0, 1.2], [1.0, 9, 0.9], G),
    box([10.2, 0, 1.2], [1.0, 9, 0.9], G),
  ]),
  face("monocle", "games", "Monocle", "Монокль", "#e6b422", "#cfeaff", [
    cyl([4.8, -2.0, 0.3], 3.9, 4.6, G, "y"),
    cyl([4.8, -4.4, 0.3], 3.2, 0.9, A, "y"),
  ]),
);

gearItems.push(
  hand("violin", "music", "Violin", "Скрипка", "#a9501f", "#2e2e33", [
    ball([0, -1.2, 5], [3.4, 1.4, 4.2], G),
    ball([0, -1.2, 10.2], [2.8, 1.4, 3.2], G),
    box([0, -1.2, 15.4], [1.3, 1.1, 6], A),
    box([0, -1.2, 5], [0.5, 1.6, 8], METAL),
    box([0, -2.6, 2.6], [0.4, 0.8, 5], A),
  ]),
  hand("badminton", "sport", "Badminton racket", "Ракетка для бадмінтону", "#2f5fd0", "#f4f1ea", [
    cyl([0, 0, 4.5], 0.8, 13, G),
    ...ring(4.4, 12.4, 14, G, 1.0),
    box([0, 0, 12.4], [7.6, 0.4, 0.4], A),
    box([0, 0, 12.4], [0.4, 0.4, 7.6], A),
    cyl([0, 0, 7.4], 1.1, 1.4, A),
  ]),
  hand("metal-detector", "travel", "Metal detector", "Металошукач", "#2e2e33", "#ffd21f", [
    cyl([0, 0, 4], 0.9, 22, G),
    box([0, -1.6, 13], [1.4, 4.4, 1.2], A),
    cyl([0, -1.5, -6.6], 4.4, 1.0, A),
  ]),
 hand("drone", "games", "Drone", "Дрон", "#2e2e33", "#4fc3f7", [
    box([0, -1, 3.2], [3.6, 3.6, 1.6], G),
    box([0, -1, 3.2], [11, 0.9, 0.9], G),
    box([0, -1, 3.2], [0.9, 11, 0.9], G),
    cyl([-5.4, -1, 3.7], 2.4, 0.5, A),
    cyl([5.4, -1, 3.7], 2.4, 0.5, A),
    cyl([-1, -6.4, 3.7], 2.4, 0.5, A),
    cyl([-1, 4.4, 3.7], 2.4, 0.5, A),
    cyl([0, -1, 1.5], 0.9, 2.2, G),
  ]),
  hand("pointer", "work", "Pointer", "Указка", "#2e2e33", "#e8242b", [
    cyl([0, 0, 6], 0.55, 16, G),
    cyl([0, 0, 14.4], 0.7, 1.6, A),
  ]),
  hand("baton", "music", "Conductor's baton", "Диригентська паличка", "#f4f1ea", "#8a5a1a", [
    cyl([0, 0, 0.4], 1.0, 3.4, A),
    cyl([0, 0, 8], 0.38, 11.6, G),
  ]),
  hand("jug", "work", "Jug", "Глечик", "#c8a47c", "#8a5a1a", [
    cyl([0, -1.2, 1.2], 3.2, 7.2, G, "z", 3.6),
    cyl([0, -1.2, 5.8], 2.0, 2.6, G, "z", 1.6),
    box([2.6, 0.4, 2.4], [1.0, 1.0, 4.4], A),
  ]),
  hand("thermometer", "work", "Thermometer", "Градусник", "#fbfbfb", "#e8242b", [
    cyl([0, 0, 4], 0.7, 11, G),
    cyl([0, 0, 7], 0.35, 5, A),
    ball([0, 0, -1.4], 1.1, A),
  ]),
  hand("badge-light", "work", "Flashlight", "Ліхтарик", "#2e2e33", "#ffd21f", [
    cyl([0, 0, 2.6], 1.5, 8.4, G),
    cyl([0, 0, 7.4], 2.4, 2.2, A),
    cyl([0, 0, 8.6], 1.9, 0.5, "#fffbd0"),
  ]),
  head("pilot-cap", "travel", "Pilot cap", "Фуражка пілота", "#2f5fd0", "#e6b422", [
    cyl([0, 0, -1.2], 11.6, 4.4, G),
    cyl([0, 0, 2.2], 12.6, 1.6, G),
    box([0, -12.4, -0.2], [11, 6, 0.9], A, [0.25, 0, 0]),
    cyl([0, -11.6, 0.4], 1.6, 0.9, A, "y"),
  ]),
  head("space-helmet", "games", "Space helmet", "Космічний шолом", "#f4f1ea", "#4fc3f7", [
    ball([0, 0, -2], [14.4, 14.4, 11.4], G),
    ball([0, -3.4, -1.4], [11.8, 11.6, 7.4], A),
    cyl([0, 0, -8.8], 13.2, 2.4, "#b4bac3"),
  ]),
  head("chef-toque", "work", "Tall chef toque", "Ковпак кухаря", "#fbfbfb", "#e8242b", [
    cyl([0, 0, -1.6], 11.2, 4.2, G),
    ball([0, 0, 6.4], [11, 11, 6], G),
    cyl([0, 0, -3.4], 11.6, 1.2, A),
  ]),
  back("telescope-tripod", "creative", "Telescope on tripod", "Телескоп", "#2e2e33", "#b4bac3", [
    cyl([0, 4.2, 2], 2.0, 22, G, "z", 2.2, [0.2, 0, 0]),
    cyl([0, 4.4, 13], 2.4, 3.2, A),
    box([0, 3.2, -9], [8, 0.9, 0.9], A),
    box([0, 3.2, -4], [0.9, 0.9, 10], A),
  ]),
);
export const gearById = new Map(gearItems.map((i) => [i.id, i]));
export const gearGroups: { id: GearGroup | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "work", label: "Work" },
  { id: "sport", label: "Sport" },
  { id: "music", label: "Music" },
  { id: "creative", label: "Creative" },
  { id: "games", label: "Games" },
  { id: "travel", label: "Travel" },
];
