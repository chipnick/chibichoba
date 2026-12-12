import { PrintColors, printSvg } from "./library";
/** The image URL (a data URL: nothing is fetched) of a bundled print or a text id. */
export function printUrl(id: string, colors: PrintColors): string | undefined {
  const svg = printSvg(id, colors);
  return svg ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) : undefined;
}
/** Raw SVG markup of a bundled print. */
export const printMarkup = (id: string, colors: PrintColors) => printSvg(id, colors);
