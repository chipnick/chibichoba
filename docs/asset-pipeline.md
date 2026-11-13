# Sculpted component pipeline (engine 3.0.0)

The editor layout and controls are unchanged. Character quality and component sourcing are separate from the customer interface.

## Reference study

The supplied Meshy STL was inspected in neutral studio lighting from multiple views, measured and loaded by Bambu Studio. It contains 581,120 triangles, measures 41.738 × 42.263 × 100 mm and has a signed volume of approximately 52.157 cm³. Bambu reports two manifold parts. A 0.00001 mm position weld connects these groups at contact vertices; that connectivity count does **not** establish that the original is one clean solid. The analysis is in `docs/reference/analysis.json`.

The useful qualities are directional overlapping hair sheets, a framed face, dropped/rounded shoulders, bent elbows with hands near pockets, fabric tension at cuffs and waist, and shaped pants/footwear. These are shape and pose decisions, not a triangle-count target. The source QA viewers are in `scripts/qa/`. `hair-audit.html` renders the authored families as silhouettes. For the reference viewer only, place a local copy at `.reference/reference.stl` (ignored by Git); this study file is not deployed.

The earlier implementation instead repeated the same five fringe ribbons and nearly the same straight torso/sleeve profiles across styles.

No triangles from the supplied STL were copied into the component library. The original file was not modified or redistributed as an application asset. Reference screenshots are study material; all shipped components are original authored surfaces.

## What changed

- Nine independently authored hair recipes: straight fringe, short messy layers, shoulder waves, side part, coiled curl cloud, turned-under bob, shoulder-length straight layers, gathered ponytail and outward-feathered layers.
- Hair uses broad, closed sculptural ribbons with authored width/taper profiles and transported frames, plus a continuous relief-sculpted curl volume. Roots and tucked tips intersect supporting volumes; texture maps do not represent production detail.
- The default face is less elongated and less pinched. Head width/height is 40/42 mm, with a fuller jaw; body/leg proportions bring the complete model to about 96.18 mm. Classic, sparkling, sleepy, happy and almond-shaped anime eyes now have different physical shapes/expressions; star highlights and lashes are real relief.
- Hoodie, T-shirt, jacket, sweater and shirt have independent garment profiles. The hoodie/jacket pose bends both elbows toward pockets. Elbow compression, diagonal waist folds, differentiated hems/cuffs, collar/hood volumes, pocket welts, plackets and knit lines are sculpted surfaces/details.
- Pants have a continuous pelvic yoke, pocket/fly relief and knee/ankle folds. Shoes have shaped lasts, soles, laces/straps and vamp seams.

This is still a stylized, authored parametric family. It is not a claim of parity with a professionally hand-sculpted 581k-triangle figurine. A character artist can now replace the weaker components through an actual production-aware asset pipeline, without changing the editor.

## Shipped library

`public/components/` contains **14 real GLB/production pairs**: nine hairstyles and five tops. `src/assets/manifest.json` records:

- Unique ID, category, display name, asset version.
- A live-rendered thumbnail strategy.
- GLB preview URL and SHA-256.
- Independent `.meshbin` production URL, SHA-256, format and actual component validation summary.
- Attachment socket, local position/rotation and optional named attachment points.
- Canonical head/body dimensions, scalable-head flag, style selector and conflict IDs.
- Named paint/material slots and curated available colors.
- Authored/imported provenance and optional customer preset metadata.

The registry supports Head, Face, Hair, Clothing, Body, Bottoms, Shoes, Accessories and Base. The initial library concentrates on the weakest two categories; the remaining components use the redesigned geometry generators. No missing imported assets are presented as shipped sculpted models.

## Runtime and correspondence

For compatible customer configurations the main preview and thumbnails load the actual GLB. Production independently loads closed mesh parts from `.meshbin`, applies the same socket transform, and fuses them with the rest of the character in the existing Manifold worker. Colors update material slots without rebuilding the live mesh.

The binary mesh container stores baked positions/indices, names, categories and material slots, with bounds on allocation/counts and format version checks. Asset bytes are verified against SHA-256 before parsing, and the cache is bounded. A bad checksum, missing asset or incompatible explicit component produces an error, not a successful download.

Hair components scale with the configured head dimensions. Top components fit their recorded canonical torso/arm dimensions and translate with the waist socket. Noncanonical legacy body/hair parameters use the matching authored generator when no explicit component was requested. Explicit incompatible components are rejected instead of silently substituted. Imported base solids do not support dynamic lettering and reject a nonempty nameplate.

The legacy schema version remains 1 with optional `componentIds` and optional legacy hair/top `assetId` fields; engine version is 3.0.0. Saved old designs remain editable with the new art direction. Pin an older engine if exact historical physical geometry must be reproduced.

## Rebuild original authored components

```sh
npm run assets:build
```

This generates export-resolution geometry, validates each complete component as one connected closed solid, writes real GLBs and production containers, computes hashes and updates the manifest. A validation failure stops the build. This command regenerates authored entries while preserving imported registrations, including explicitly imported replacements of an authored ID.

## Import an artist-made component

Prepare an aligned binary GLB (preferred) or STL component. Coordinates are **millimeters, Z up, front −Y**, in the attachment's local frame. Apply modeling transforms and supply closed, consistently wound mesh solids. GLB meshes may have separate primitives for named material slots; an unresolved Three.js multi-material mesh array is rejected. Textures, rigs, arbitrary pose changes and incompatible head shapes require additional authoring rather than automatic reconstruction.

Use `examples/component-descriptor.json` as a descriptor template. Set a new ID and semantic version, category, attachment socket/transform, canonical fitting dimensions, material slots and style-family selector. An optional `preset` adds a card automatically. Head/face/hair parts can opt into head scaling. Compatibility conflict lists can reject known incompatible pairs.

```sh
npm run assets:import -- /absolute/path/component.glb examples/component-descriptor.json --dry-run
npm run assets:import -- /absolute/path/component.glb examples/component-descriptor.json
```

The import command bakes node transforms, normalizes supported mesh primitives, validates actual production solids, and writes the GLB/production pair plus manifest record. Existing ID/version pairs cannot be overwritten; increment the version. The example descriptor is for a bob-like hair component, not for importing an entire character as hair. A GLB dry-run and a full registration using the shipped bob were both executed successfully. The temporary imported card appeared automatically, was selected in the browser and passed full-character worker validation; the test duplicate was then removed.

On registration, preset metadata is appended to the existing catalog. Selection stores the component ID in the central configuration, and a later ordinary preset clears that override. Adding an option to an existing category needs no React component change. The thumbnail service uses the same configured preview model, so newly registered assets receive accurate thumbnails automatically. A thumbnail of an unavailable/broken preview is not faked.

Named slots understood by the current painter are `hair`, `skin`, `eyes`, `fabric`, `trim`, `bottom`, `bottomHem`, `shoes` and `base`. Fixed decorative materials retain their imported colors. Use the standard slots for customer recoloring; a new kind of independently recolorable material needs an explicit product/configuration decision.

## Production guarantees and limits

Component validation is a baseline, not a promise that all combinations are printable. Each exact order request/STL is checked again after assembly. The existing binary STL exporter uses millimeters with all transforms baked. Current default: one connected manifold part, 47,356 triangles, 52.674 × 52.001 × 96.181 mm; Bambu Studio confirms one manifold part.

Topology, finite triangles, winding, volume and dimensions are definitive digital checks. Supports, thin tips, local wall thickness and physical strength still need slicer and real-print review. There is no physical test print or production certification. Imported components must be reviewed for artistic fit, material boundaries and manufacturing details before offering them for sale.

![Authored hairstyle silhouettes](reference/hair-silhouettes.png)
