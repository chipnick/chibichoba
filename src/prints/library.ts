/**
 * Bundled print catalog: original vector artwork on a 100 x 100 canvas.
 * `{c}` is the print's main color and `{a}` its accent; the zone decides the size.
 */
export type PrintZoneId = "torso-front" | "torso-back" | "chest-badge" | "lower-back";
export type PrintDef = {
  id: string;
  name: string;
  tags: string[];
  zones: PrintZoneId[];
  body: string;
};
const BIG: PrintZoneId[] = ["torso-front", "torso-back", "lower-back"];
const ALL: PrintZoneId[] = [...BIG, "chest-badge"];
const BADGE: PrintZoneId[] = ["chest-badge", "torso-front"];
const star = (cx: number, cy: number, r: number, f = "{c}") => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const rr = i % 2 ? r * 0.42 : r,
      a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  });
  return `<polygon points="${pts.join(" ")}" fill="${f}"/>`;
};
const heart = (cx: number, cy: number, s: number, f = "{c}") =>
  `<path transform="translate(${cx} ${cy}) scale(${s})" d="M0 18 C-30 -2 -18 -26 0 -10 C18 -26 30 -2 0 18Z" fill="${f}"/>`;
const gear = (cx: number, cy: number, r: number, f = "{c}") => {
  let d = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    d += `<rect x="${cx - r * 0.18}" y="${cy - r}" width="${r * 0.36}" height="${r * 0.45}" fill="${f}" transform="rotate(${(a * 180) / Math.PI} ${cx} ${cy})"/>`;
  }
  return d + `<circle cx="${cx}" cy="${cy}" r="${r * 0.78}" fill="${f}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="{a}"/>`;
};
const dots = (cols: number, r: number, f = "{c}") => {
  let s = "";
  const step = 100 / cols;
  for (let y = 0; y < cols; y++)
    for (let x = 0; x < cols; x++)
      s += `<circle cx="${step * (x + 0.5) + (y % 2 ? step / 2 : 0) - (y % 2 ? step / 2 : 0)}" cy="${step * (y + 0.5)}" r="${r}" fill="${f}"/>`;
  return s;
};
const stripes = (n: number, vertical = false) =>
  Array.from({ length: n }, (_, i) => {
    const t = 100 / n;
    return i % 2 === 0
      ? vertical
        ? `<rect x="${i * t}" y="0" width="${t}" height="100" fill="{c}"/>`
        : `<rect x="0" y="${i * t}" width="100" height="${t}" fill="{c}"/>`
      : "";
  }).join("");
const rrect = (inner: string) =>
  `<rect x="2" y="2" width="96" height="96" rx="14" fill="{a}"/><g>${inner}</g>`;
export const printLibrary: PrintDef[] = [
  { id: "stripes-h", name: "Horizontal stripes", tags: ["pattern"], zones: BIG, body: stripes(7) },
  { id: "stripes-v", name: "Vertical stripes", tags: ["pattern"], zones: BIG, body: stripes(7, true) },
  { id: "stripes-diag", name: "Diagonal stripes", tags: ["pattern"], zones: BIG, body: `<g transform="rotate(-45 50 50)">${stripes(9)}</g>`.replace('width="100"', 'width="140"') },
  { id: "chevron", name: "Chevron", tags: ["pattern"], zones: BIG, body: `<path d="M0 25 L50 55 L100 25 L100 45 L50 75 L0 45Z M0 55 L50 85 L100 55 L100 75 L50 100 L0 75Z" fill="{c}"/>` },
  { id: "polka", name: "Polka dots", tags: ["pattern"], zones: BIG, body: dots(5, 7) },
  { id: "checks", name: "Checks", tags: ["pattern"], zones: BIG, body: Array.from({ length: 36 }, (_, i) => ((i % 6) + Math.floor(i / 6)) % 2 ? "" : `<rect x="${(i % 6) * 16.66}" y="${Math.floor(i / 6) * 16.66}" width="16.66" height="16.66" fill="{c}"/>`).join("") },
  { id: "plaid", name: "Plaid", tags: ["pattern"], zones: BIG, body: `<g opacity=".8"><rect x="10" width="14" height="100" fill="{c}"/><rect x="58" width="14" height="100" fill="{c}"/><rect y="10" width="100" height="14" fill="{a}"/><rect y="58" width="100" height="14" fill="{a}"/></g>` },
  { id: "camo", name: "Camouflage", tags: ["pattern", "military"], zones: BIG, body: `<g fill="{c}"><ellipse cx="25" cy="25" rx="22" ry="14"/><ellipse cx="70" cy="40" rx="26" ry="13"/><ellipse cx="40" cy="70" rx="24" ry="15"/><ellipse cx="85" cy="85" rx="16" ry="12"/></g><g fill="{a}"><ellipse cx="55" cy="15" rx="14" ry="9"/><ellipse cx="15" cy="55" rx="12" ry="9"/><ellipse cx="78" cy="68" rx="12" ry="8"/></g>` },
  { id: "waves", name: "Waves", tags: ["pattern", "sea"], zones: BIG, body: [20, 45, 70].map((y) => `<path d="M0 ${y} q12.5 -18 25 0 t25 0 t25 0 t25 0" fill="none" stroke="{c}" stroke-width="8"/>`).join("") },
  { id: "zigzag", name: "Zigzag", tags: ["pattern"], zones: BIG, body: [25, 55, 85].map((y) => `<polyline points="0,${y} 17,${y - 14} 33,${y} 50,${y - 14} 67,${y} 83,${y - 14} 100,${y}" fill="none" stroke="{c}" stroke-width="8"/>`).join("") },
  { id: "stars", name: "Stars", tags: ["shape"], zones: ALL, body: star(25, 28, 18) + star(75, 28, 18) + star(50, 72, 24) },
  { id: "star-big", name: "Big star", tags: ["shape"], zones: ALL, body: star(50, 52, 44) },
  { id: "hearts", name: "Hearts", tags: ["shape"], zones: ALL, body: heart(28, 32, 1.1) + heart(72, 32, 1.1) + heart(50, 72, 1.5) },
  { id: "heart-big", name: "Big heart", tags: ["shape"], zones: ALL, body: heart(50, 50, 2.6) },
  { id: "smiley", name: "Smiley", tags: ["smile", "fun"], zones: ALL, body: `<circle cx="50" cy="50" r="46" fill="{c}"/><circle cx="35" cy="40" r="6" fill="{a}"/><circle cx="65" cy="40" r="6" fill="{a}"/><path d="M26 58 Q50 86 74 58" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/>` },
  { id: "smiley-wink", name: "Winking smiley", tags: ["smile", "fun"], zones: ALL, body: `<circle cx="50" cy="50" r="46" fill="{c}"/><circle cx="35" cy="40" r="6" fill="{a}"/><path d="M58 40 L74 40" stroke="{a}" stroke-width="6" stroke-linecap="round"/><path d="M26 58 Q50 86 74 58" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/>` },
  { id: "sun", name: "Sun", tags: ["shape", "travel"], zones: ALL, body: `<circle cx="50" cy="50" r="22" fill="{c}"/>` + Array.from({ length: 12 }, (_, i) => `<rect x="47" y="4" width="6" height="16" rx="3" fill="{c}" transform="rotate(${i * 30} 50 50)"/>`).join("") },
  { id: "moon", name: "Moon and star", tags: ["shape"], zones: ALL, body: `<path d="M62 8 A44 44 0 1 0 92 66 A36 36 0 1 1 62 8Z" fill="{c}"/>` + star(76, 30, 10, "{a}") },
  { id: "lightning", name: "Lightning bolt", tags: ["shape", "sport"], zones: ALL, body: `<polygon points="58,4 20,56 46,56 38,96 82,40 54,40" fill="{c}"/>` },
  { id: "flower", name: "Flower", tags: ["shape", "garden"], zones: ALL, body: Array.from({ length: 6 }, (_, i) => `<ellipse cx="50" cy="26" rx="14" ry="22" fill="{c}" transform="rotate(${i * 60} 50 50)"/>`).join("") + `<circle cx="50" cy="50" r="12" fill="{a}"/>` },
  { id: "paw", name: "Paw print", tags: ["animals"], zones: ALL, body: `<ellipse cx="50" cy="66" rx="22" ry="18" fill="{c}"/><ellipse cx="22" cy="42" rx="9" ry="12" fill="{c}"/><ellipse cx="42" cy="26" rx="9" ry="12" fill="{c}"/><ellipse cx="62" cy="26" rx="9" ry="12" fill="{c}"/><ellipse cx="80" cy="42" rx="9" ry="12" fill="{c}"/>` },
  { id: "emblem-cross", name: "Medical cross", tags: ["medic", "doctor", "nurse"], zones: ALL, body: rrect(`<rect x="38" y="16" width="24" height="68" fill="{c}"/><rect x="16" y="38" width="68" height="24" fill="{c}"/>`) },
  { id: "emblem-gear", name: "Gear", tags: ["engineer", "mechanic", "work"], zones: ALL, body: gear(50, 50, 44) },
  { id: "emblem-wrench", name: "Wrench", tags: ["mechanic", "work"], zones: ALL, body: `<g transform="rotate(-45 50 50)"><rect x="43" y="30" width="14" height="66" rx="5" fill="{c}"/><path d="M28 4 h44 v22 a22 22 0 0 1 -44 0z M43 4 v20 h14 v-20z" fill="{c}"/></g>` },
  { id: "emblem-note", name: "Music note", tags: ["music", "musician"], zones: ALL, body: `<ellipse cx="32" cy="76" rx="16" ry="12" fill="{c}"/><ellipse cx="74" cy="66" rx="16" ry="12" fill="{c}"/><rect x="42" y="14" width="8" height="62" fill="{c}"/><rect x="84" y="8" width="8" height="58" fill="{c}"/><polygon points="42,14 92,4 92,24 42,34" fill="{c}"/>` },
  { id: "emblem-ball", name: "Ball", tags: ["sport", "football"], zones: ALL, body: `<circle cx="50" cy="50" r="46" fill="{c}"/><polygon points="50,28 68,41 61,62 39,62 32,41" fill="{a}"/><path d="M50 28 V6 M68 41 L90 34 M61 62 L74 82 M39 62 L26 82 M32 41 L10 34" stroke="{a}" stroke-width="4"/>` },
  { id: "emblem-book", name: "Open book", tags: ["school", "teacher", "reading"], zones: ALL, body: `<path d="M50 24 C36 12 18 12 6 18 V82 C18 76 36 76 50 88 C64 76 82 76 94 82 V18 C82 12 64 12 50 24Z" fill="{c}"/><path d="M50 24 V88" stroke="{a}" stroke-width="4"/>` },
  { id: "emblem-anchor", name: "Anchor", tags: ["sea", "sailor"], zones: ALL, body: `<circle cx="50" cy="18" r="9" fill="none" stroke="{c}" stroke-width="6"/><rect x="46" y="26" width="8" height="62" fill="{c}"/><rect x="28" y="38" width="44" height="7" fill="{c}"/><path d="M12 62 C16 90 84 90 88 62" fill="none" stroke="{c}" stroke-width="8"/>` },
  { id: "emblem-camera", name: "Camera", tags: ["photo", "creative"], zones: ALL, body: `<rect x="6" y="26" width="88" height="62" rx="10" fill="{c}"/><rect x="30" y="14" width="26" height="16" rx="4" fill="{c}"/><circle cx="50" cy="57" r="21" fill="{a}"/><circle cx="50" cy="57" r="12" fill="{c}"/>` },
  { id: "emblem-controller", name: "Game controller", tags: ["games", "gamer"], zones: ALL, body: `<rect x="6" y="30" width="88" height="46" rx="22" fill="{c}"/><rect x="22" y="46" width="22" height="7" fill="{a}"/><rect x="29.5" y="38.5" width="7" height="22" fill="{a}"/><circle cx="68" cy="44" r="5" fill="{a}"/><circle cx="80" cy="56" r="5" fill="{a}"/>` },
  { id: "emblem-pizza", name: "Pizza slice", tags: ["food", "cook"], zones: ALL, body: `<path d="M50 94 L8 18 Q50 -2 92 18Z" fill="{c}"/><circle cx="38" cy="32" r="6" fill="{a}"/><circle cx="62" cy="34" r="6" fill="{a}"/><circle cx="50" cy="58" r="6" fill="{a}"/>` },
  { id: "emblem-leaf", name: "Leaf", tags: ["garden", "eco"], zones: ALL, body: `<path d="M10 90 C6 40 40 8 92 8 C94 60 64 92 10 90Z" fill="{c}"/><path d="M10 90 L66 34" stroke="{a}" stroke-width="5"/>` },
  { id: "emblem-rocket", name: "Rocket", tags: ["space", "science"], zones: ALL, body: `<path d="M50 4 C70 22 72 52 64 72 H36 C28 52 30 22 50 4Z" fill="{c}"/><circle cx="50" cy="38" r="9" fill="{a}"/><path d="M36 62 L18 84 L38 76Z M64 62 L82 84 L62 76Z" fill="{c}"/><path d="M42 78 H58 L50 98Z" fill="{a}"/>` },
  { id: "emblem-paw-badge", name: "Paw badge", tags: ["animals", "vet"], zones: BADGE, body: `<circle cx="50" cy="50" r="46" fill="{a}"/><g transform="translate(14 14) scale(.72)"><ellipse cx="50" cy="66" rx="22" ry="18" fill="{c}"/><ellipse cx="22" cy="42" rx="9" ry="12" fill="{c}"/><ellipse cx="42" cy="26" rx="9" ry="12" fill="{c}"/><ellipse cx="62" cy="26" rx="9" ry="12" fill="{c}"/><ellipse cx="80" cy="42" rx="9" ry="12" fill="{c}"/></g>` },
  { id: "badge-star", name: "Star badge", tags: ["badge", "sheriff"], zones: BADGE, body: `<circle cx="50" cy="50" r="46" fill="{a}"/>` + star(50, 52, 34) },
  { id: "badge-shield", name: "Shield badge", tags: ["badge", "police", "school"], zones: BADGE, body: `<path d="M50 4 L90 16 V48 C90 74 70 90 50 98 C30 90 10 74 10 48 V16Z" fill="{c}"/><path d="M50 14 L80 23 V48 C80 68 66 80 50 88Z" fill="{a}"/>` },
  { id: "badge-crest", name: "House crest", tags: ["badge", "school"], zones: BADGE, body: `<path d="M12 8 H88 V52 C88 76 68 90 50 98 C32 90 12 76 12 52Z" fill="{c}"/><path d="M12 8 H88 V30 H12Z" fill="{a}"/>` + star(50, 62, 18, "{a}") },
  { id: "badge-number", name: "Team number 10", tags: ["badge", "sport", "team"], zones: BADGE, body: `<circle cx="50" cy="50" r="46" fill="{a}"/><text x="50" y="66" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="46" fill="{c}">10</text>` },
  { id: "team-logo", name: "Team logo placeholder", tags: ["sport", "team"], zones: ALL, body: `<circle cx="50" cy="50" r="46" fill="{c}"/><circle cx="50" cy="50" r="36" fill="none" stroke="{a}" stroke-width="4"/><text x="50" y="62" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="34" fill="{a}">FC</text>` },
  { id: "epaulets", name: "Epaulet bars", tags: ["uniform", "military", "pilot"], zones: BADGE, body: `<rect x="8" y="22" width="84" height="12" fill="{c}"/><rect x="8" y="44" width="84" height="12" fill="{c}"/><rect x="8" y="66" width="84" height="12" fill="{c}"/>` },
  { id: "number-7", name: "Number 7", tags: ["sport", "team"], zones: BIG, body: `<text x="50" y="82" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="96" fill="{c}">7</text>` },
  { id: "number-23", name: "Number 23", tags: ["sport", "team"], zones: BIG, body: `<text x="50" y="76" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="68" fill="{c}">23</text>` },
  { id: "crown-print", name: "Crown", tags: ["shape", "fun"], zones: ALL, body: `<path d="M8 76 L14 28 L34 50 L50 18 L66 50 L86 28 L92 76Z" fill="{c}"/><rect x="8" y="80" width="84" height="12" rx="3" fill="{a}"/>` },
  { id: "skull", name: "Little skull", tags: ["fun", "pirate", "rock"], zones: ALL, body: `<path d="M50 6 C24 6 12 26 14 46 C15 56 22 60 28 64 V82 H72 V64 C78 60 85 56 86 46 C88 26 76 6 50 6Z" fill="{c}"/><circle cx="36" cy="44" r="9" fill="{a}"/><circle cx="64" cy="44" r="9" fill="{a}"/><path d="M50 56 L44 68 H56Z" fill="{a}"/>` },
  { id: "cloud-rain", name: "Cloud and rain", tags: ["weather", "fun"], zones: ALL, body: `<path d="M24 62 a16 16 0 0 1 4 -31 a22 22 0 0 1 42 4 a14 14 0 0 1 4 27Z" fill="{c}"/>` + [30, 48, 66].map((x) => `<rect x="${x}" y="70" width="6" height="18" rx="3" fill="{a}" transform="rotate(15 ${x} 70)"/>`).join("") },
];
export const printById = new Map(printLibrary.map((p) => [p.id, p]));
export type PrintColors = { tint: string; accent: string };
const esc = (t: string) => t.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
export const TEXT_FONTS = ["Arial Black", "Georgia", "Courier New", "Trebuchet MS"] as const;
/** Printed text id: "text:<font index>:<up to 10 letters>". */
export function textId(font: number, text: string) {
  return `text:${font}:${text.replace(/[^A-Za-z0-9 .!-]/g, "").slice(0, 10)}`;
}
/** Complete SVG document (100 x 100 viewBox) for a catalog print or a text id. */
export function printSvg(id: string, colors: PrintColors): string | undefined {
  let body: string | undefined;
  if (id.startsWith("text:")) {
    const [, f, ...rest] = id.split(":");
    const text = rest.join(":");
    if (!text.trim()) return undefined;
    const size = Math.min(60, 168 / Math.max(3, text.length));
    body = `<text x="50" y="${50 + size * 0.35}" text-anchor="middle" font-family="${TEXT_FONTS[Number(f)] ?? TEXT_FONTS[0]}, sans-serif" font-weight="900" font-size="${size.toFixed(1)}" fill="{c}">${esc(text)}</text>`;
  } else body = printById.get(id)?.body;
  if (!body) return undefined;
  const filled = body.split("{c}").join(colors.tint).split("{a}").join(colors.accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${filled}</svg>`;
}
