import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { componentSchema } from "../src/assets/schema";
import { preparePartSet } from "../src/printing/boolean";
import { encodeMeshParts } from "../src/assets/codec";
import { defaults, parseConfig } from "../src/types/config";
import { Part } from "../src/geometry/primitives/solids";
import { writeGLB } from "./asset-tools";
const [input, descriptorFile, ...flags] = process.argv.slice(2);
if (!input || !descriptorFile)
  throw Error(
    "Usage: npm run assets:import -- mesh.stl|mesh.glb descriptor.json [--dry-run]",
  );
const descriptor = componentSchema
  .omit({ preview: true, production: true, thumbnail: true, source: true })
  .parse(JSON.parse(await readFile(descriptorFile, "utf8")));
const candidate = structuredClone(defaults);
if (descriptor.category === "Hair")
  candidate.hair.style = descriptor.compatibility
    .selector as typeof candidate.hair.style;
if (descriptor.category === "Clothing")
  candidate.clothing.style = descriptor.compatibility
    .selector as typeof candidate.clothing.style;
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
  const gltf = await new GLTFLoader().parseAsync(buffer, "");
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
try {
  const result = await preparePartSet(
    parts.map((p) => ({ ...p, geometry: p.geometry.clone() })),
  );
  const glb = writeGLB(parts),
    production = encodeMeshParts(parts);
  const hash = (b: ArrayBuffer) =>
    createHash("sha256").update(new Uint8Array(b)).digest("hex");
  const component = componentSchema.parse({
    ...descriptor,
    thumbnail: "live",
    preview: {
      url: "/components/" + descriptor.id + ".glb",
      sha256: hash(glb),
    },
    production: {
      url: "/components/" + descriptor.id + ".meshbin",
      sha256: hash(production),
      format: "chibi-mesh-v1",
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
        { id: component.id, valid: result.report.valid, report: result.report },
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
      "public/components/" + component.id + ".meshbin",
      new Uint8Array(production),
    );
    manifest.components = manifest.components.filter(
      (c: { id: string }) => c.id !== component.id,
    );
    manifest.components.push(component);
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    console.log(
      "Registered " +
        component.id +
        "@" +
        component.version +
        " with real preview and production assets.",
    );
  }
} finally {
  parts.forEach((p) => p.geometry.dispose());
}
