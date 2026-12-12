import { CharacterConfig } from "../types/config";
import { zip, ZipFile } from "../printing/exporters/zip";
import { printMarkup, printUrl } from "./source";
import { zoneById, zoneSize } from "./zones";
export const A4 = { w: 210, h: 297 };
export const CUT_LINE_MM = 0.3;
export const BLEED_MM = 1;
const MARGIN = 10,
  GAP = 6;
const enc = new TextEncoder();
const hex2cmyk = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 100];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((x) => Math.round(x * 100));
};
export type DecalEntry = {
  zone: string;
  label: string;
  assetId: string;
  /** Printed artwork square, mm. */
  sizeMm: number;
  zoneMm: [number, number];
  offsetMm: [number, number];
  rotation: number;
  mirror: boolean;
  tint: string;
  accent: string;
  cmyk: { tint: number[]; accent: number[] };
};
/** The prints placed on the figure, in real millimetres. */
export function decalEntries(c: CharacterConfig, mirrorAll = false): DecalEntry[] {
  const out: DecalEntry[] = [];
  for (const [id, p] of Object.entries(c.prints)) {
    const z = zoneById.get(id as never);
    if (!z || !p) continue;
    const [w, h] = zoneSize(z, c);
    out.push({
      zone: id,
      label: z.label,
      assetId: p.assetId,
      sizeMm: +(Math.min(w, h) * p.scale).toFixed(2),
      zoneMm: [w, h],
      offsetMm: [+((p.offsetX * w) / 2).toFixed(2), +((p.offsetY * h) / 2).toFixed(2)],
      rotation: p.rotation,
      mirror: p.mirror !== mirrorAll,
      tint: p.tint,
      accent: p.accent,
      cmyk: { tint: hex2cmyk(p.tint), accent: hex2cmyk(p.accent) },
    });
  }
  return out;
}
function art(e: DecalEntry, x: number, y: number) {
  const colors = { tint: e.tint, accent: e.accent };
  const s = e.sizeMm;
  const markup = printMarkup(e.assetId, colors);
  const inner = markup
    ? markup.replace("<svg ", `<svg x="0" y="0" width="${s}mm" height="${s}mm" `)
    : `<image href="${printUrl(e.assetId, colors) ?? ""}" x="0" y="0" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>`;
  const flip = e.mirror ? ` translate(${s} 0) scale(-1 1)` : "";
  return `<g transform="translate(${x} ${y})${flip}">${inner}</g>`;
}
const reg = (x: number, y: number) =>
  `<g stroke="#000" stroke-width="0.2"><circle cx="${x}" cy="${y}" r="2"/><path d="M${x - 3} ${y}H${x + 3}M${x} ${y - 3}V${y + 3}"/></g>`;
/** A4 sheet at 1:1 (user units are millimetres). */
export function decalSheetSvg(entries: DecalEntry[]) {
  let x = MARGIN + 4,
    y = MARGIN + 4,
    row = 0;
  const items: string[] = [];
  for (const e of entries) {
    const box = e.sizeMm + 2 * BLEED_MM;
    if (x + box > A4.w - MARGIN - 4) {
      x = MARGIN + 4;
      y += row + GAP + 5;
      row = 0;
    }
    const ax = x + BLEED_MM,
      ay = y + BLEED_MM;
    items.push(
      `<g id="${e.zone}">` +
        `<rect x="${x}" y="${y}" width="${box}" height="${box}" fill="none" stroke="#00aeef" stroke-width="0.1" stroke-dasharray="1 1"/>` +
        art(e, ax, ay) +
        `<rect x="${ax}" y="${ay}" width="${e.sizeMm}" height="${e.sizeMm}" rx="0.6" fill="none" stroke="#ec008c" stroke-width="${CUT_LINE_MM}"/>` +
        `<text x="${x}" y="${y + box + 3}" font-family="Arial, sans-serif" font-size="2.2" fill="#000">${e.label} · ${e.sizeMm} mm${e.mirror ? " · mirrored" : ""}</text></g>`,
    );
    x += box + GAP;
    row = Math.max(row, box);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${A4.w}mm" height="${A4.h}mm" viewBox="0 0 ${A4.w} ${A4.h}">
<rect width="${A4.w}" height="${A4.h}" fill="#fff"/>
${reg(MARGIN, MARGIN)}${reg(A4.w - MARGIN, MARGIN)}${reg(MARGIN, A4.h - MARGIN)}${reg(A4.w - MARGIN, A4.h - MARGIN)}
${items.join("\n")}
<text x="${MARGIN}" y="${A4.h - 3}" font-family="Arial, sans-serif" font-size="2.4" fill="#000">Chibi Studio decal sheet · A4 · 1:1 · cut line ${CUT_LINE_MM} mm magenta · bleed ${BLEED_MM} mm</text>
</svg>`;
}
/** The zone outline at 1:1 with the print's place on it, to position the decal. */
export function zoneTemplateSvg(e: DecalEntry) {
  const [w, h] = e.zoneMm,
    pad = 8;
  const cx = w / 2 + e.offsetMm[0],
    cy = h / 2 - e.offsetMm[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * pad}mm" height="${h + 2 * pad}mm" viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}">
<rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="0.2"/>
<path d="M${w / 2} ${-1} l-1.5 -2.5 h3z" fill="#000"/><text x="${w / 2}" y="${-4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="2.2">TOP</text>
<text x="${w / 2}" y="${h + 5}" text-anchor="middle" font-family="Arial, sans-serif" font-size="2.2">${e.label} (${e.zone.includes("back") ? "BACK" : "FRONT"}) ${w} × ${h} mm</text>
<g transform="translate(${cx} ${cy}) rotate(${e.rotation})"><rect x="${-e.sizeMm / 2}" y="${-e.sizeMm / 2}" width="${e.sizeMm}" height="${e.sizeMm}" fill="none" stroke="#ec008c" stroke-width="${CUT_LINE_MM}" stroke-dasharray="1 0.6"/><path d="M${-e.sizeMm / 2} 0H${e.sizeMm / 2}M0 ${-e.sizeMm / 2}V${e.sizeMm / 2}" stroke="#ec008c" stroke-width="0.1"/></g>
</svg>`;
}
export type Rasterize = (e: DecalEntry, dpi: number) => Promise<Uint8Array>;
/** Everything for the decal printer, as ZIP entries. */
export async function buildDecalFiles(
  c: CharacterConfig,
  opts: { mirror?: boolean; rasterize?: Rasterize } = {},
): Promise<ZipFile[]> {
  const entries = decalEntries(c, !!opts.mirror);
  if (!entries.length) throw Error("Place at least one print first.");
  const files: ZipFile[] = [{ name: "decal-sheet.svg", data: enc.encode(decalSheetSvg(entries)) }];
  for (const e of entries) {
    files.push({ name: `template-${e.zone}.svg`, data: enc.encode(zoneTemplateSvg(e)) });
    if (opts.rasterize) files.push({ name: `${e.zone}-600dpi.png`, data: await opts.rasterize(e, 600) });
  }
  files.push({
    name: "manifest.json",
    data: enc.encode(
      JSON.stringify(
        {
          sheet: { size: "A4", widthMm: A4.w, heightMm: A4.h, cutLineMm: CUT_LINE_MM, bleedMm: BLEED_MM },
          mirrorForWaterSlide: !!opts.mirror,
          decals: entries,
        },
        null,
        2,
      ),
    ),
  });
  return files;
}
export const buildDecalZip = (files: ZipFile[]) => zip(files);
