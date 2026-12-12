import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { componentSchema, ComponentAsset } from "../src/assets/schema";
import {
  componentLoader,
  productionCharacter,
  assetTransform,
} from "../src/assets/runtime";
import { preparePartSet } from "../src/printing/boolean";
import { encodeMeshParts, decodeProduction } from "../src/assets/codec";
import { encodeMeshPartsV2 } from "./mesh-v2";
import { hairAssets } from "../src/assets/library";
import { faceShapeHead, FaceShapeId } from "../src/presets/faceShapes";
import { defaults, parseConfig } from "../src/types/config";
import { Part } from "../src/geometry/primitives/solids";
import { writeGLB } from "./asset-tools";
import { compressGLB, PREVIEW_LOD, THUMBNAIL_LOD } from "./glb-compress";
const [input, descriptorFile, ...flags] = process.argv.slice(2);
/** The catalog configuration a kit selector was baked for (engine 8). */
function validationConfig(category: string, selector: string) {
  if (!selector.includes("|") && category !== "Base") return undefined;
  const k = selector.split("|");
  const c = structuredClone(defaults);
  if (category === "Bottoms") {
    c.clothing.bottom = k[0] as typeof c.clothing.bottom;
    c.clothing.style = k[1] === "tucked" ? "shirt" : "jacket";
  } else if (category === "Shoes") {
    c.clothing.shoes = k[0] as typeof c.clothing.shoes;
    c.clothing.bottom = k[2] === "tuck" ? "joggers" : k[1] === "shown" ? "shorts" : "jeans";
  } else if (category === "Accessories") {
    c.accessories.style = k[0] as typeof c.accessories.style;
    c.head = faceShapeHead(k[1] as FaceShapeId);
    if (k[0] === "beard") c.face.mouthStyle = k[2] === "clean" ? "wide smile" : "smile";
  } else if (category === "Extras") {
    c.accessories.extra = k[0] as typeof c.accessories.extra;
    c.clothing.style = k[1].replace("top:", "") as typeof c.clothing.style;
    if (k[2]) c.head = faceShapeHead(k[2] as FaceShapeId);
  } else if (category === "Base") {
    c.base.style = selector as typeof c.base.style;
    c.base.text = "";
  } else return undefined;
  return c;
}
if (!input || !descriptorFile)
  throw Error(
    "Usage: npm run assets:import -- mesh.stl|mesh.glb descriptor.json [--dry-run]",
  );
const descriptor = componentSchema
  .omit({ preview: true, production: true, thumbnail: true, source: true })
  .parse(JSON.parse(await readFile(descriptorFile, "utf8")));
const candidate = structuredClone(defaults);
if (descriptor.category === "Hair")
  // Kit selectors are "<style>|<face>|<fit>[|top:<group>]".
  candidate.hair.style = descriptor.compatibility.selector.split(
    "|",
  )[0] as typeof candidate.hair.style;
if (descriptor.category === "Clothing")
  // Kit top variants are "<style>[|nohood]".
  candidate.clothing.style = descriptor.compatibility.selector.split(
    "|",
  )[0] as typeof candidate.clothing.style;
parseConfig(candidate);
const bytes = await readFile(input),
  buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
const slots = new Set(descriptor.materials.map((m) => m.slot)),
  fallback = descriptor.materials[0];
if (!fallback) throw Error("At least one named material slot is required");
const parts: Part[] = [];
if (extname(input).toLowerCase() === ".stl") {
  parts.push({
    name: descriptor.name,
    category: descriptor.category,
    color: fallback.colors[0] ?? "#a89a82",
    materialSlot: fallback.slot,
    geometry: new STLLoader().parse(buffer),
  });
} else if (extname(input).toLowerCase() === ".glb") {
  const gltf = await componentLoader().parseAsync(buffer, "");
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (Array.isArray(o.material))
        throw Error(
          "Split multi-material mesh primitives before importing. Separate GLB mesh primitives are supported.",
        );
      const slot = slots.has(o.userData.materialSlot)
        ? o.userData.materialSlot
        : slots.has(o.material.name)
          ? o.material.name
          : fallback.slot;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (!g.attributes.position)
        throw Error("Component contains an empty mesh");
      parts.push({
        name: o.name || descriptor.name,
        category: descriptor.category,
        color:
          descriptor.materials.find((m) => m.slot === slot)?.colors[0] ??
          "#a89a82",
        materialSlot: slot,
        geometry: g,
      });
      o.geometry.dispose();
      o.material.dispose();
    }
  });
} else throw Error("Only binary GLB or STL component meshes are supported.");
if (!parts.length) throw Error("No mesh primitives found");
/**
 * Close holes of up to four edges. Blender's glTF exporter can drop a
 * near-zero-area sliver that passed the pass's own cleanup, leaving a
 * one-triangle hole (seen on a jacket, a hair variant and the hoodie scarf);
 * the print solid then refuses the part. Larger holes are real defects and
 * are left for the print check to reject.
 */
function closeTinyHoles(g: T.BufferGeometry) {
  const geo = g.clone();
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  const w = mergeVertices(geo, 1e-5);
  geo.dispose();
  const idx = Array.from(w.index!.array);
  // Directed half-edges; a boundary half-edge has no twin.
  const half = new Set<string>();
  for (let i = 0; i < idx.length; i += 3)
    for (let j = 0; j < 3; j++) half.add(idx[i + j] + ">" + idx[i + ((j + 1) % 3)]);
  // Follow the boundary the other way round (the hole's own winding).
  const next = new Map<number, number>();
  for (const e of half) {
    const [a, b] = e.split(">").map(Number);
    if (!half.has(b + ">" + a)) next.set(b, a);
  }
  let closed = 0;
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [start];
    seen.add(start);
    let v = next.get(start)!;
    while (v !== start && loop.length < 6 && next.has(v)) {
      loop.push(v);
      seen.add(v);
      v = next.get(v)!;
    }
    if (v !== start || loop.length > 4) continue;
    for (let k = 1; k + 1 < loop.length; k++) idx.push(loop[0], loop[k], loop[k + 1]);
    closed++;
  }
  if (!closed) {
    w.dispose();
    return g;
  }
  w.setIndex(idx);
  w.computeVertexNormals();
  console.error(`Closed ${closed} tiny hole(s)`);
  return w;
}
for (const p of parts) p.geometry = closeTinyHoles(p.geometry);
try {
  // Production: container v2 (16-bit positions + meshopt) unless --v1. The
  // print check runs on the decoded container, i.e. exactly what is shipped.
  const v1 = flags.includes("--v1");
  const production = v1 ? encodeMeshParts(parts) : await encodeMeshPartsV2(parts);
  const shipped = await decodeProduction(production);
  // Kit hair is printed on its head: a fringe trimmed above glasses may only
  // touch the scalp. Validate it together with the matching kit head (same
  // face shape and ear mode), exactly as the figure combines them.
  const support: Part[] = [];
  const selector = descriptor.compatibility.selector;
  if (descriptor.category === "Hair" && selector.includes("|")) {
    const [style, shape] = selector.split("|");
    const ears = hairAssets[style as keyof typeof hairAssets]?.tags.includes("ears");
    const headId = `head-${shape}-${ears ? "ears" : "plain"}`;
    const manifest = JSON.parse(await readFile(resolve("src/assets/manifest.json"), "utf8"));
    const head = manifest.components.find((c: { id: string }) => c.id === headId);
    if (!head) throw Error(`Kit head ${headId} is missing: build the heads first`);
    support.push(
      ...(await decodeProduction(
        (await readFile("public" + head.production.url)).buffer.slice(0) as ArrayBuffer,
      )),
    );
  }
  // Kit bottoms, footwear, accessories, extras and plinths (engine 8) only
  // form one body with the figure: two shoes, a bag on its strap, a beanie
  // over the hair. Validate them inside the figure of their variant, composed
  // exactly as productionCharacter() ships it, with this component in place
  // of its category.
  const figureConfig = validationConfig(descriptor.category, selector);
  if (figureConfig) {
    const config = parseConfig(figureConfig);
    const figure = await productionCharacter(config, "export");
    // The component is checked in its own socket frame: bring the figure there.
    const toSocket = assetTransform(
      { ...descriptor, preview: { url: "", sha256: "" } } as unknown as ComponentAsset,
      config,
    ).invert();
    for (const p of figure)
      if (p.category === descriptor.category) p.geometry.dispose();
      else {
        p.geometry.applyMatrix4(toSocket);
        support.push(p);
      }
  }
  const result = await preparePartSet([...shipped, ...support]);
  // Preview: welded, quantized and meshopt-compressed; plus a light LOD for
  // card thumbnails.
  const raw = writeGLB(parts),
    glb = await compressGLB(raw, PREVIEW_LOD),
    lod = await compressGLB(raw, THUMBNAIL_LOD);
  const hash = (b: ArrayBuffer) =>
    createHash("sha256").update(new Uint8Array(b)).digest("hex");
  const component = componentSchema.parse({
    ...descriptor,
    thumbnail: "live",
    preview: {
      url: "/components/" + descriptor.id + ".glb",
      sha256: hash(glb),
      lod: {
        url: "/components/" + descriptor.id + "-lod1.glb",
        sha256: hash(lod),
      },
    },
    production: {
      url: "/components/" + descriptor.id + ".meshbin",
      sha256: hash(production),
      format: v1 ? "chibi-mesh-v1" : "chibi-mesh-v2",
      validated: true,
      report: {
        triangles: result.report.triangles,
        components: result.report.components,
        volume: result.report.volume,
      },
    },
    source: {
      kind: "imported",
      description:
        "Imported " +
        extname(input) +
        " component; normalized GLB and independent closed production solids verified.",
    },
  });
  if (flags.includes("--dry-run")) {
    console.log(
      JSON.stringify(
        {
          id: component.id,
          valid: result.report.valid,
          report: result.report,
          bytes: {
            preview: glb.byteLength,
            lod: lod.byteLength,
            production: production.byteLength,
          },
        },
        null,
        2,
      ),
    );
  } else {
    const manifestPath = resolve("src/assets/manifest.json"),
      manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const existing = manifest.components.find(
      (c: { id: string; version: string }) => c.id === component.id,
    );
    if (existing && existing.version === component.version)
      throw Error(
        "Asset ID/version already exists. Bump the version before replacing a component.",
      );
    await mkdir("public/components", { recursive: true });
    await writeFile(
      "public/components/" + component.id + ".glb",
      new Uint8Array(glb),
    );
    await writeFile(
      "public/components/" + component.id + "-lod1.glb",
      new Uint8Array(lod),
    );
    await writeFile(
      "public/components/" + component.id + ".meshbin",
      new Uint8Array(production),
    );
    manifest.components = manifest.components.filter(
      (c: { id: string }) => c.id !== component.id,
    );
    manifest.components.push(component);
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const kb = (b: ArrayBuffer) => (b.byteLength / 1024).toFixed(0) + " KB";
    console.log(
      "Registered " +
        component.id +
        "@" +
        component.version +
        ` (preview ${kb(glb)}, thumbnail LOD ${kb(lod)}, production ${kb(production)}).`,
    );
  }
} finally {
  parts.forEach((p) => p.geometry.dispose());
}
