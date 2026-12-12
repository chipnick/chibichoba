import { ombreCut } from "../../preview/model";
import type { Manifold, ManifoldToplevel } from "manifold-3d";
import { CharacterConfig } from "../../types/config";
import { Part } from "../../geometry/primitives/solids";
import { productionCharacter } from "../../assets/runtime";
import { disposeParts, validateCompatibility } from "../../geometry/assembly";
import { colorSlot, remapSlot, slotColor } from "../../preview/model";
import {
  initManifold,
  partToManifold,
  manifoldToGeometry,
  keepBodies,
} from "../boolean";
import { validateMesh } from "../validation";
import { exportSTL } from "./stl";
import { zip } from "./zip";

/** One single-color body of the figurine, ready to print or to assemble. */
export type ExportPart = {
  id: string;
  name: string;
  role: string;
  color: string;
  stl: ArrayBuffer;
  positions: Float32Array;
  indices: Uint32Array;
  volume: number;
  triangles: number;
  /** Separate pieces inside this color (e.g. two hands). */
  pieces: number;
  size: [number, number, number];
  warnings: string[];
};

const ROLE_NAMES: Record<string, string> = {
  skin: "Skin",
  hair: "Hair",
  hairTip: "Hair tips",
  eyes: "Eyes",
  fabric: "Top",
  trim: "Trim",
  bottom: "Bottoms",
  bottomHem: "Hems",
  shoes: "Shoes",
  base: "Base",
  headwear: "Hat",
  beanie: "Beanie",
  beanieCuff: "Beanie cuff",
  frames: "Glasses",
  carry: "Bag",
  carryLeather: "Bag leather",
  carryFlap: "Bag flap",
  companion: "Companion",
  companionAccent: "Companion accent",
  face: "Face detail",
  gear: "Gear",
  gearAccent: "Gear accent",
};
/** Lower number = stronger: it keeps its volume, weaker colors are cut around it. */
const PRIORITY: Record<string, number> = {
  eyes: 0,
  face: 0,
  gear: 0.5,
  gearAccent: 0.5,
  hair: 1,
  hairTip: 1,
  headwear: 2,
  beanie: 2,
  beanieCuff: 2,
  frames: 2,
  carry: 2,
  carryLeather: 2,
  carryFlap: 2,
  companion: 2,
  companionAccent: 2,
  accessories: 2,
  extras: 2,
  trim: 3,
  fabric: 4,
  clothing: 4,
  bottom: 5,
  bottomHem: 5,
  bottoms: 5,
  skin: 6,
  head: 6,
  body: 6,
  shoes: 7,
  base: 8,
};

/** Which color body a part belongs to (same slots the preview uses). */
export function partRole(p: Part, c: CharacterConfig) {
  const mapped = remapSlot(
    p.materialSlot ?? colorSlot(p.name, p.category, c) ?? p.color,
    p.category,
  );
  const slot = mapped && slotColor(mapped, c) ? mapped : undefined;
  const color = (slot ? slotColor(slot, c)! : p.color).toLowerCase();
  const role = slot ?? (p.category === "Face" ? "face" : p.category.toLowerCase());
  return { role, color };
}

export type PartsExport = {
  parts: ExportPart[];
  totalVolume: number;
  colors: number;
  notes: string[];
};

export async function preparePartsExport(
  c: CharacterConfig,
  locateFile?: () => string,
  onProgress: (message: string) => void = () => {},
  gap = 0,
): Promise<PartsExport> {
  const compatibility = validateCompatibility(c);
  if (compatibility.length) throw Error(compatibility.join(" "));
  onProgress("Loading solid geometry engine…");
  const raw = await productionCharacter(c, "export");
  return splitByColor(c, raw, locateFile, onProgress, gap);
}

/**
 * Cheap dilation: the union of the body shifted along the 6 axes and the 8
 * diagonals (an octahedron + cube kernel). Real Minkowski sums of a figure
 * this detailed take minutes; this keeps the clearance within ~20 % of `gap`.
 */
function dilate(m: ManifoldToplevel, x: Manifold, gap: number, keep: <M extends Manifold>(v: M) => M) {
  const dirs: [number, number, number][] = [];
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) {
    const n = Math.hypot(a, b, c);
    if (n && (n === 1 || n > 1.7)) dirs.push([(a / n) * gap, (b / n) * gap, (c / n) * gap]);
  }
  return m.Manifold.union([x, ...dirs.map((d) => keep(x.translate(d)))]);
}
/** Thin relief layers (eyes, brows...) stack flush by design: no gap between them. */
const DETAIL = new Set(["face", "eyes", "brows", "mouth", "nose", "cheeks"]);
export async function splitByColor(
  c: CharacterConfig,
  raw: Part[],
  locateFile?: () => string,
  onProgress: (message: string) => void = () => {},
  /** Clearance (mm) left between neighbouring colors so printed parts slip together. */
  gap = 0,
): Promise<PartsExport> {
  const m: ManifoldToplevel = await initManifold(locateFile);
  const trash: Manifold[] = [];
  const keep = <M extends Manifold>(x: M) => (trash.push(x), x);
  try {
    onProgress("Sorting parts by color…");
    const groups = new Map<
      string,
      { role: string; color: string; solids: Manifold[] }
    >();
    const cuts: Manifold[] = [];
    for (const p of raw) {
      const solid = keep(partToManifold(m, p));
      if (p.operation === "subtract") {
        cuts.push(solid);
        continue;
      }
      const { role, color } = partRole(p, c);
      const add = (r: string, col: string, s: Manifold) => {
        const id = r + "-" + col.slice(1);
        const g = groups.get(id) ?? { role: r, color: col, solids: [] };
        g.solids.push(s);
        groups.set(id, g);
      };
      if (role === "hair" && c.hair.ombre) {
        // Ombre: everything below the cut is its own body in the tip color.
        const [top, tip] = solid.splitByPlane([0, 0, 1], ombreCut(c));
        keep(top);
        keep(tip);
        if (!top.isEmpty()) add("hair", color, top);
        if (!tip.isEmpty()) add("hairTip", c.hair.tipColor.toLowerCase(), tip);
        continue;
      }
      add(role, color, solid);
    }
    const ordered = [...groups.entries()].sort(
      (a, b) => (PRIORITY[a[1].role] ?? 4) - (PRIORITY[b[1].role] ?? 4),
    );
    const parts: ExportPart[] = [];
    let occupied: Manifold | undefined;
    let wide: Manifold | undefined;
    let n = 0;
    for (const [id, g] of ordered) {
      onProgress(`Building color ${++n} of ${ordered.length}…`);
      let shape = keep(m.Manifold.union(g.solids));
      for (const cut of cuts) shape = keep(shape.subtract(cut));
      // Weaker colors give way to stronger ones: bodies meet on a shared
      // surface instead of overlapping.
      let mine = shape;
      const detail = DETAIL.has(g.role);
      if (occupied) mine = keep(shape.subtract(!detail && wide ? wide : occupied));
      occupied = keep(occupied ? occupied.add(shape) : shape);
      if (gap > 0 && !detail) {
        // With a gap, later (weaker) colors also back off by `gap` mm all round.
        const grown = keep(dilate(m, shape, gap, keep));
        wide = keep(wide ? wide.add(grown) : grown);
      }
      mine = keep(keepBodies(m, mine));
      const original = keep(mine.asOriginal());
      mine = keep(original.simplify(0.01));
      if (mine.isEmpty() || mine.volume() < 0.05) continue;
      const geometry = manifoldToGeometry(mine);
      try {
        const check = validateMesh(geometry);
        const errors = check.errors.filter((e) => !/disconnected bodies/.test(e));
        if (errors.length)
          throw Error(`${ROLE_NAMES[g.role] ?? g.role}: ${errors.join("; ")}`);
        const warnings: string[] = [];
        const s = check.dimensions;
        const thinnest = Math.min(s.width, s.depth, s.height);
        if (thinnest < 0.8)
          warnings.push(`Thinnest extent ${thinnest.toFixed(2)} mm (< 0.8 mm): check in the slicer.`);
        const name =
          (ROLE_NAMES[g.role] ?? g.role[0].toUpperCase() + g.role.slice(1)) +
          (ROLE_NAMES[g.role] ? "" : " " + g.color);
        parts.push({
          id,
          name,
          role: g.role,
          color: g.color,
          stl: exportSTL(geometry),
          positions: new Float32Array(geometry.attributes.position.array),
          indices: new Uint32Array(geometry.index!.array),
          volume: check.volume,
          triangles: check.triangles,
          pieces: Math.max(1, check.components),
          size: [s.width, s.depth, s.height],
          warnings,
        });
      } finally {
        geometry.dispose();
      }
    }
    // Several bodies can share a role (face details): tell them apart by color.
    const seen = new Map<string, number>();
    parts.forEach((p) => seen.set(p.name, (seen.get(p.name) ?? 0) + 1));
    parts.forEach((p) => {
      if (seen.get(p.name)! > 1) p.name += " " + p.color.toUpperCase();
    });
    if (!parts.length) throw Error("Nothing to export.");
    return {
      parts,
      totalVolume: parts.reduce((v, p) => v + p.volume, 0),
      colors: new Set(parts.map((p) => p.color)).size,
      notes: [
        "Each color is a separate closed body; colors meet on shared surfaces without overlapping.",
        "Pegs, sockets and print gaps for glued assembly are not added yet.",
      ],
    };
  } finally {
    trash.forEach((x) => {
      try {
        x.delete();
      } catch {
        /* already freed */
      }
    });
    disposeParts(raw);
  }
}

const esc = (s: string) =>
  s.replace(/[<>&"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const num = (v: number) => String(+v.toFixed(5));

/** 3MF with one named object per color and its display color (mm, Z up). */
export function build3MF(parts: ExportPart[], title = "Chibi Studio figurine") {
  const enc = new TextEncoder();
  const objects = parts
    .map((p, i) => {
      const v: string[] = [],
        t: string[] = [];
      for (let k = 0; k < p.positions.length; k += 3)
        v.push(
          `<vertex x="${num(p.positions[k])}" y="${num(p.positions[k + 1])}" z="${num(p.positions[k + 2])}"/>`,
        );
      for (let k = 0; k < p.indices.length; k += 3)
        t.push(
          `<triangle v1="${p.indices[k]}" v2="${p.indices[k + 1]}" v3="${p.indices[k + 2]}"/>`,
        );
      return `<object id="${i + 2}" type="model" name="${esc(p.name)}" pid="1" pindex="${i}"><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`;
    })
    .join("\n");
  const bases = parts
    .map((p) => `<base name="${esc(p.name)}" displaycolor="${p.color.toUpperCase()}FF"/>`)
    .join("");
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${esc(title)}</metadata>
<metadata name="Application">Chibi Studio</metadata>
<resources>
<basematerials id="1">${bases}</basematerials>
${objects}
</resources>
<build>${parts.map((_, i) => `<item objectid="${i + 2}"/>`).join("")}</build>
</model>`;
  return zip([
    {
      name: "[Content_Types].xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`,
      ),
    },
    {
      name: "_rels/.rels",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
      ),
    },
    { name: "3D/3dmodel.model", data: enc.encode(model) },
  ]);
}

/** ZIP of one binary STL per color plus manifest.json. */
export function buildStlZip(parts: ExportPart[]) {
  const enc = new TextEncoder();
  const files = parts.map((p) => ({
    name: `${p.id}.stl`,
    data: new Uint8Array(p.stl),
  }));
  const manifest = {
    kind: "chibi-parts",
    unit: "mm",
    parts: parts.map((p) => ({
      file: `${p.id}.stl`,
      name: p.name,
      color: p.color,
      volumeMm3: +p.volume.toFixed(2),
      pieces: p.pieces,
      sizeMm: p.size.map((x) => +x.toFixed(2)),
      warnings: p.warnings,
    })),
  };
  return zip([
    ...files,
    { name: "manifest.json", data: enc.encode(JSON.stringify(manifest, null, 2)) },
  ]);
}
