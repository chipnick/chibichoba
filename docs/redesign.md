# Customer-first redesign

This documents the previous engine-2 UI redesign. The preserved interface now uses the [engine-4 conformal asset system](asset-pipeline.md).

## Decision

We retained the existing React/R3F application, Zustand history/persistence, versioned configuration, Manifold worker, mesh checks and binary STL exporter. This is a refactor, not a second application.

The previous appearance came from independent ellipsoidal body/leg/shoe volumes and essentially one radial strand arrangement for all hair. New geometry uses art-directed sewn cross-section surfaces (`sculpt.ts`), a continuous hairstyle-specific scalp surface with a designed fringe, profile-based fabric, defined hems/cuffs, shaped palms/thumbs and shoe lasts. Faces have supported shallow relief, lashes, expressive eyes and soft cheek color. Engine 5 reproportioned the figure after a reference statuette: the head with hair is about a third (~32 %) of the standing height, so the figure is about 3.1 heads tall, with legs ~40 % and the torso ~26 %. See [asset-pipeline.md §9](asset-pipeline.md#9-engine-5-proportions). The default is about 92 mm tall, including its 4.5 mm round plinth.

We chose real 3D preview over 2D compositing. An eighteen-hair × twelve-top × nine-bottom × six-shoe catalog already has 11,664 outfit/hair combinations before faces, accessories or colors. Layered 2D assets would require occlusion rules and extra angle assets, while complete renders would multiply rapidly and drift from the printed geometry. A shared mesh preview gives real rotation and immediate color changes with a known correspondence to production. No image-generation service, external model download or fake rotation is used.

## Catalog and rendering

`src/presets/catalog.ts` owns preset metadata, friendly names, groups, patches, thumbnail framing, availability and production mappings. The editor filters this catalog; option lists are not repeated in React. All 47 current catalog entries have production regression cases against the default configuration.

- Face: four shapes, five eye designs, five expressions.
- Hair: eighteen silhouettes (engine 6 added buzz cut, undercut, afro, top bun, space buns, twin tails, two braids, wolf cut and long waves).
- Outfit: five complete looks, twelve tops, nine bottoms, six shoes.
- Accessories: none, classic/round glasses, beanie, baseball cap, short beard; plus a second, combinable slot (`accessories.extra`): hands free, cosy scarf, little backpack, crossbody bag.
- Base: round, rounded rectangle and personalized lettering.

`src/preview/model.ts` owns customer preview materials and adapters. `createPreviewModel()` defaults to the shared sculpt-v2 generator. `geometrySignature()` excludes colors; `updateColors()` changes material slots without rebuilding live geometry. The same model builder renders actual preset thumbnails through one queued, offscreen renderer with a bounded cache. Thumbnails are generated locally and are not decorative stand-ins.

`registerPartPreview(id, category, matches, adapter)` can replace a category with a higher-quality custom mesh or GLB while retaining the surrounding character. `glbPreviewAdapter(url)` implements GLB loading and disposal. A whole-character adapter can also be registered and referenced by a catalog entry's `previewAdapter`. Replacement assets must use the documented millimeter/Z-up/−Y-front coordinates and attachment system. Asset adapters should implement `updateColors()` if they support color choices. Any new visual asset needs a corresponding verified production mapping before its catalog entry is made available; setting a preview adapter does not make it printable.

Adding a style:

1. Implement/register the production generator and update the configuration enum if needed.
2. Register a catalog record with `parameters`, a real preview adapter if required, and production availability.
3. Run the catalog print regression for it. Enable availability only after it passes.
4. No editor component change is needed for an option in an existing category/group.

## Customer workflow

Five categories replace technical sliders. Actual visual cards show selected states; curated swatches show named colors without exposing hexadecimal values. Shape/deformation controls remain internal. Undo/redo, raw configuration import, wrapped design import/export, local saving, curated randomization and reset still work.

The center is an actual rotatable 3D character with front/side/back views and zoom. The right sidebar contains a design name and concise selected options. On mobile the preview is first, categories scroll horizontally, cards are touch-friendly and a fixed review action remains accessible.

Review opens a local dialog and runs the real production worker for the exact current combination. An order-request download is enabled only when that result passes. This is explicitly a **local draft**, not a placed order, payment, price quote or live checkout. It contains the name, shared configuration, selected options, engine version and actual digital validation report.

Detailed diagnostics and STL download live under **Production tools**, not in the default customer experience. Manufacturing supports, finishing and color decisions still need human review.

## Production and compatibility

Configuration schema version remains 1 with additive defaults for new clothing, accessory and color fields. Legacy raw JSON still loads. Engine version is now 2.0.0: old numerical configurations remain editable but render with the redesigned art direction, so preserving an exact v1 physical sculpture requires retaining the old engine build.

(Engine 4 refines this cleanup; see asset-pipeline.md §5.) Final Boolean output is simplified below 0.003 mm and welded at 0.00001 mm to eliminate coincident floating-point seam vertices. Collapsed triangles are removed. The resulting geometry, not the pre-cleanup mesh, must pass independent watertightness, winding, finite-triangle, connected-body and volume checks before binary STL serialization. Positive disconnected bodies are rejected. Fully enclosed void shells continue to be filled deliberately.

Every catalog record is tested on the default baseline. This does not certify every possible combination; the exact combination is checked again during review/preparation. Arbitrary internal numeric configurations can still fail safely. Text has minimum size/stroke heuristics; local wall-thickness, overhangs and mechanical strength are not fully analyzed. No physical sample has been printed.

## Limits

The sculpted mesh family is a substantial procedural improvement, not a replacement for production character-art review or an outsourced hand-sculpted asset library. GLB adapters are supported but no unverified purchased/downloaded character asset was introduced. Beards follow the hair color; hats, frames and bags take their own colors since engine 9. Embossed lettering is shown in the main preview; legacy engraved lettering is cut in production and not boolean-rendered in the customer preview. One pose, one overall scale family and no commerce backend remain intentional MVP limits.

## Guided steps, companions, keychain and gift box (engine 9)

The editor is a numbered, nine-step flow (`src/presets/steps.ts`): Face, Hair, Top, Legs, Extras, Buddy, Base, Keychain, Gift box. Each step stacks numbered sections ("1.1 Skin tone", "1.2 Face shape", …) built from catalog groups, named palettes (`src/presets/palettes.ts`) and a few custom controls. A step also names a camera focus; the viewport glides to it (head, torso, legs, plinth, crown, box) and any drag hands control back. Preset thumbnails render only while on screen, and a card that leaves the screen cancels its queued render.

- **Colors.** Palettes grew (27 fabrics, 18 bottoms, 14 shoes, 20 hair colors, 10 skin tones and more), and hats, glasses frames and bags/scarves have their own optional colors (`accessories.headwearColor`, `frameColor`, `carryColor`). Unset keeps the original look. Recipe parts and kit GLBs name these materials the same way (`trim` or their original hex), so `remapSlot()` in `src/preview/model.ts` recolors both without rebuilding geometry.
- **Companions** (`src/geometry/companion`): cat, puppy, bunny, teddy, potted plant, book stack, mug, football. They stand beside the shoes on a 56 mm plinth (choosing one widens the base; a narrower base is refused) and fuse into the print. Each one is placed between the shoes (13.4 mm from the centre) and the edge of the plinth's flat top; a design too wide for that space moves inward and shrinks slightly instead of hanging over the bevel. Color and side are configurable.
- **Keychain** (`src/geometry/keychain`): no plinth, and a printed loop is placed on whatever is on the crown (hair, bun, hat) by casting a ray down the head axis on the finished figure, in preview and production alike. The split ring, lobster clasp or carabiner is bought hardware and exists only in the preview.
- **Gift box**: a window box with the recipient's name, a message, five designs and ten colors, drawn by the viewport on the Gift box step. It is packaging, not print geometry; it travels in the order request.

`geometrySignature()` ignores the new colors, the box and the keychain hardware, so changing them never rebuilds the figure.
