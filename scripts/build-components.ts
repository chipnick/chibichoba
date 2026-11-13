import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { defaults } from "../src/types/config";
import { generateHair } from "../src/geometry/hair";
import { generateClothing } from "../src/geometry/clothing";
import { levels } from "../src/geometry/body";
import { preparePartSet } from "../src/printing/boolean";
import { encodeMeshParts } from "../src/assets/codec";
import { ComponentAsset, componentSchema } from "../src/assets/schema";
import { colorSlot } from "../src/preview/model";
import { writeGLB } from "./asset-tools";
const hash = (b: ArrayBuffer) =>
  createHash("sha256").update(new Uint8Array(b)).digest("hex");
await mkdir("public/components", { recursive: true });
const imported: ComponentAsset[] = await readFile(
  "src/assets/manifest.json",
  "utf8",
)
  .then((data) =>
    JSON.parse(data).components.filter(
      (a: ComponentAsset) => a.source.kind === "imported",
    ),
  )
  .catch(() => []);
const assets: ComponentAsset[] = [];
const hairs = [
    "short straight",
    "short messy",
    "short wavy",
    "long straight",
    "curly",
    "bob",
    "ponytail",
    "side parted",
    "layered",
  ] as const,
  tops = ["hoodie", "t-shirt", "jacket", "sweater", "shirt"] as const;
for (const category of ["Hair", "Clothing"] as const) {
  for (const style of category === "Hair" ? hairs : tops) {
    const proposedId =
      (category === "Hair" ? "hair-" : "top-") + style.replaceAll(" ", "-");
    const replacement = imported.find((a) => a.id === proposedId);
    if (replacement) {
      assets.push(replacement);
      continue;
    }
    const c = structuredClone(defaults);
    if (category === "Hair") c.hair.style = style as typeof c.hair.style;
    else c.clothing.style = style as typeof c.clothing.style;
    const l = levels(c),
      anchor = category === "Hair" ? l.headZ : l.waist;
    const parts =
      category === "Hair"
        ? generateHair({ config: c, z: l.headZ, q: "export" })
        : generateClothing({ config: c, q: "export" });
    for (const p of parts) {
      p.geometry.translate(0, 0, -anchor);
      p.materialSlot = colorSlot(p.name, p.category, c);
    }
    const id =
      (category === "Hair" ? "hair-" : "top-") + style.replaceAll(" ", "-");
    const validation = await preparePartSet(
      parts.map((p) => ({ ...p, geometry: p.geometry.clone() })),
    );
    const glb = writeGLB(parts),
      production = encodeMeshParts(parts);
    await writeFile("public/components/" + id + ".glb", new Uint8Array(glb));
    await writeFile(
      "public/components/" + id + ".meshbin",
      new Uint8Array(production),
    );
    parts.forEach((p) => p.geometry.dispose());
    const asset = componentSchema.parse({
      id,
      category,
      name: style,
      version: "1.0.0",
      thumbnail: "live",
      preview: { url: "/components/" + id + ".glb", sha256: hash(glb) },
      production: {
        url: "/components/" + id + ".meshbin",
        sha256: hash(production),
        format: "chibi-mesh-v1",
        validated: true,
        report: {
          triangles: validation.report.triangles,
          components: validation.report.components,
          volume: validation.report.volume,
        },
      },
      attachment: {
        socket: category === "Hair" ? "HAIR_SOCKET" : "WAIST_SOCKET",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
      },
      compatibility: {
        headScalable: category === "Hair",
        referenceHead: {
          width: c.head.width,
          height: c.head.height,
          depth: c.head.depth,
        },
        referenceBody: {
          height: c.body.height,
          shoulderWidth: c.body.shoulderWidth,
          torsoWidth: c.body.torsoWidth,
          armLength: c.body.armLength,
        },
        selector: style,
        conflicts: [],
      },
      materials: (category === "Hair" ? ["hair"] : ["fabric", "trim"]).map(
        (slot) => ({
          slot,
          name: slot,
          colors:
            slot === "hair"
              ? ["#49342e", "#c1945f", "#b5b4b1"]
              : ["#82927d", "#eee6d5", "#c2856b"],
        }),
      ),
      source: {
        kind: "authored",
        description:
          "Original art-directed closed ribbon and draped-surface sculpture; no supplied reference triangles used.",
      },
    });
    assets.push(asset);
    console.log(id, validation.report.triangles, "triangles, valid solid");
  }
}
await writeFile(
  "src/assets/manifest.json",
  JSON.stringify(
    {
      version: 1,
      components: [
        ...assets,
        ...imported.filter((a) => !assets.some((b) => b.id === a.id)),
      ],
    },
    null,
    2,
  ) + "\n",
);
console.log("Built " + assets.length + " preview/production component pairs.");
