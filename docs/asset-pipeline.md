# Character asset system (engine 5.0.0)

The customer interface is unchanged: visual preset cards, curated colours, no geometry sliders. Everything below is internal.

## 1. Diagnosis of engine 3

Inspected in code (`src/geometry/*`, `src/assets/*`, `scripts/build-components.ts`) and with the new QA sheet (`scripts/qa/lineup.html`).

**Clipping had structural causes, not mesh-density causes.**

- Every part re-derived the head on its own. The head mesh is a deformed ellipsoid (jaw, cheeks, chin, forehead), but the hair root cap used a plain ellipsoid, the beanie used raw radii plus a fixed margin, glasses temples aimed at a hard-coded `-depth * 0.35`, and the beard was an unrelated ellipsoid. Any face preset other than Classic moved the skin away from all of them.
- Hair and tops shipped as baked GLB/meshbin copies of the procedural meshes, made once at default proportions and then scaled by bounding box. A bounding-box scale cannot follow jaw/cheek shape, so hair intersected Soft Round and Heart-Shaped faces. Those copies also could not adapt to a hat or glasses.
- The chin sat 2 mm _inside_ the top of the torso (`headZ = neck + h/2 − 2`), so collars and hoods could not exist without cutting the jaw.
- Sleeves and arm skin were separate flattened ribbons with independent frames. The T-shirt arm poked out through the sleeve. Hands hung inside the hips, and pocket-pose hands floated in front of the pocket.
- Hidden anatomy (torso core, leg cores) was always generated under clothing and could break through thin garments.
- Nothing measured fit. The tests checked only that geometry was finite and that the union printed.

**Hair looked like blobs** because all nine styles were the same skull cap plus 3–9 tube "ribbons" stuck on top. Silhouettes converged into a bowl with horns. There were no designed tip shapes, no lock grooves, no layering and no style-specific flow.

**Clothing was weak** because each top was one elliptical section stack with a sine displacement. Details such as pockets, plackets and collars were free-floating tubes or pancakes placed with constants rather than on the garment surface.

## 2. Architecture

```
types/config ──► assets/library  (asset metadata + declarative fit rules)
                     │
                     ▼
                geometry/fit      resolveFit(config) → Fit (concrete adaptation parameters)
                     │
   geometry/anatomy/head.ts       headFrame: the exact head surface, (θ, φ) param, normals,
                                  offsets, departure line, penetration/clearance queries
   geometry/anatomy/body.ts       bodyFrame: torso core, per-style garment surface, hem and
                                  waistband levels, arm/leg paths derived from garment width
                     │
   primitives/surface.ts          slab (thick conformal sheet), loft, tube (rounded caps,
                                  stable frames). Every output is a closed, outward solid.
                     │
   hair · clothing(tops) · bottoms · shoes · accessories · face · base   (recipes)
                     │
   assembly: one Fit + one BodyFrame shared by every generator
```

- **Conformal construction.** Hair, beanies and beards are slabs over `headFrame`, so they follow every face shape exactly. Pockets, zippers, plackets, collars and pocket welts are slabs or tubes placed with `on(a, z, offset)` on the garment's own displaced surface, so they cannot float or sink. Laces, toe caps, stripes and straps are placed on the shoe upper with `onUpper(x, y)`.
- **Visible-only anatomy.** Skin is generated only where it shows: the neck, short-sleeve arms, wrists, hands, and legs under shorts or skirts. Garments are solid, so hidden anatomy cannot poke through them. Waistband loops, buttons, belts and buckles are only built when a tucked top leaves them visible.
- **Single source of truth.** Previews, thumbnails and print geometry all come from the same live recipes. Baked copies can no longer drift from the recipe.

### Asset metadata (`src/assets/library.ts`)

Every built-in option carries: recipe id, recipe version, attachment socket (`HAIR_SOCKET`, `FACE_SURFACE`, `WAIST_SOCKET`, `FEET`…), named attachment points, fit tags (`fringe`, `long`, `pocket-pose`, `tucked`, `covers-ankle`, `shaft`…) and recolourable material slots. `src/presets/catalog.ts` attaches this metadata to each preset (`preset.asset`), alongside the existing id, display name, description, thumbnail framing, curated palettes and config mapping.

### Compatibility system

Rules are data in `fitRules`. Each rule lists the tags that trigger it, what it changes, its effect (`adapt` or `prevent`) and a customer-friendly note. `resolveFit()` turns the active rules into concrete parameters. Currently shipped (all `adapt`, so no combination is refused):

| Rule                      | Effect                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| hat-compresses-hair       | Hair is clamped to 1.9 mm under the beanie line; lifts and curls flatten under the knit; anything below the cuff stays full |
| hat-lowers-ponytail       | Ponytail tie point moves below the cuff                                                                                     |
| hat-lowers-high-ties      | Top bun, space buns and twin tails (tag `tied-high`) are re-tied low, below the cuff                                         |
| glasses-trim-fringe       | Fringe tips end ≥1.2 mm above the rim top                                                                                   |
| beard-clears-open-mouth   | No moustache with Big Smile / Surprised                                                                                     |
| hands-in-pockets          | Hoodie and jacket sleeves end inside the pocket openings                                                                    |
| shirt-tucked-and-belted   | Shirt is tucked in, with a belt and buckle                                                                                  |
| boot-shaft-under-trousers | Boot shaft is shortened and the pull tab removed under trouser legs                                                         |

The summary panel lists the relevant notes (for example "✓ Hair tucked under the beanie."). An imported fixed-mesh hair component automatically falls back to the conformal recipe whenever a hair-adapting rule is active. This covers the "swap with a compatible variation" case.

## 3. Hair library

A hairstyle is a stack of **layers**. A layer is a thick sheet in head (θ, t) coordinates, divided into **locks**. Each lock has:

- a rounded cross-section with grooves where locks meet;
- an authored tip (pointed, rounded or blunt; depth and length variation);
- its own flow: sweep, waves, flicks, a turned-under tuck, or lift.

Straight hair leaves the head at the azimuth's widest point (the "departure" line) and falls vertically, so long hair never passes through the cheeks. Strands near the face use a monotone "curtain" map that swings them clear of the eyes without crossing. Layers that flow independently are built as separate lock solids, so overlapping locks stay valid print geometry. Short cuts sink into the scalp along a natural hairline instead of ending in a helmet ledge.

| Preset         | Design                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Short Straight | Close-cropped base, straight-cut 7-lock fringe, tidy sideburns                                                 |
| Short Messy    | Base plus 9 independently swept, lifted, pointed crown tufts and a piecey fringe                               |
| Soft Waves     | Side part, side-swept bangs, shoulder-length S-waves, out-flipped tips, face-framing locks                     |
| Side Part      | Deep part groove, lifted quiff, fringe swept down to the far temple, tucked short side                         |
| Curly          | Large rounded volume of 18 coil columns with staggered round curls and a curly fringe                          |
| Bob Cut        | Blunt bangs, square corners, bell volume, chin-length ends turned under                                        |
| Long Straight  | Centre part, curtain bangs, chest-length pointed lengths, face frames                                          |
| Ponytail       | Shell gathered toward the tie (rotated pole), side-swept bangs, wisps, tie, S-curved tail with splitting locks |
| Layered Medium | Three stepped tiers with flicked pointed tips and a wispy fringe                                               |
| Buzz Cut       | A 1 mm cropped cap with fine lock texture and trimmed sideburns                                                |
| Undercut       | Clipped 0.7 mm sides under a tall, combed-back top that lifts into a front quiff                               |
| Afro           | Non-hanging round cloud (~7 mm) of 22 coil columns, thinner over the forehead, rolled edge at the hairline      |
| Top Bun        | Shell pulled up to a crown pole, spiral-wound bun, scrunchie, temple wisps                                     |
| Space Buns     | Centre-parted base, soft bangs, two wound buns on the upper sides                                              |
| Twin Tails     | Centre-parted base, soft bangs, two high tails with scrunchies and splitting locks, draped clear of the top    |
| Two Braids     | Centre part, curtain bangs, two plaits from behind the ears over the front of the shoulders, ties and tufts    |
| Wolf Cut       | Shaggy choppy crown tier over a longer nape tier, curtain bangs                                                |
| Long Waves     | Centre part, curtain bangs, chest-length S-waves                                                               |

Engine 6 adds buns, tails and braids as separate solids rooted 1.4–1.5 mm inside the scalp so the print union stays one body. Hanging tails and braids are pushed clear of the clothed upper body with the same garment envelope as long hair (`drapePath`). Under the beanie, `tied-high` styles move their ties below the cuff instead of being crushed.

## 4. Clothing, bottoms, shoes

- **Hoodie:** bloused body over a ribbed band; kangaroo pocket with slanted openings and rolled welts; hands in the pockets; a thick hood kept clear of the head; drawstrings with aglets; drape folds; puffy sleeves with elbow compression folds and rib cuffs.
- **Casual Jacket** (reference style): stand collar limited to stay below the chin, zipper teeth and pull tab, zip channel, yoke seam, welted slash pockets with the hands in them, rib band and cuffs.
- **Soft Sweater:** two cable columns, a moss-stitch panel, tall contrast rib hem and cuffs, and a thick rolled collar.
- **Classic T-Shirt:** crew rib, short flared sleeves with hem bands, visible arms, side drape folds, and a hem that always clears the waistband.
- **Formal Shirt:** tucked and belted, with a pointed collar, button placket, breast pocket, button cuffs and soft blousing.
- **Jeans:** fly J-stitch, curved front pockets, patch back pockets, side seams, knee and ankle folds, two-turn rolled cuffs.
- **Casual Pants:** slant pockets, pressed creases and a break over the shoe. **Shorts:** wide legs with turned hems, plus legs and ribbed socks. **Pleated Skirt:** 16 knife pleats on an A-line, with a waistband.
- **Shoes** share one last: a domed upper over a real footprint (round toe, narrower heel, toe spring) in a cupsole. Sneakers add a rubber toe cap, side stripe, laces and collar. Ankle Boots add a chunky sole, a shaft and (with bare legs) a pull tab. Casual Shoes add a penny strap and a moc-toe seam.

- **New tops (engine 6):** every top style maps to one of five cut families in `TOP_STYLES` (`anatomy/body.ts`), which fixes its ease, hem height and sleeve path, plus a sleeve mode (`short`, `long`, `none`, `inner`). Long-Sleeve Tee (tee cut, long tapered sleeves, chest pocket), Polo Shirt (knit fold-over collar, two-button placket), Tank Top (lower scoop rib, bound armholes, bare arms), Cosy Cardigan (sweater cut, open V showing an inner tee in the trim colour, ribbed button band, four buttons, patch pockets), Bomber Jacket (zip, chunky rib collar, rib hem/cuffs, utility sleeve pocket, hands in pockets), Denim Jacket (jacket cut without zip or rib, fold-over collar, five-button placket, flap chest pockets, buttoned waistband), Puffer Vest (quilted, zipped, stand collar, with inner long sleeves in the trim colour).
- **New bottoms (engine 6):** Cargo Pants (bellows thigh pockets with buttoned flaps, seat seams), Wide-Leg Trousers (flare from the knee, hems lean slightly outward so they never touch), Comfy Joggers (taper into a ribbed elastic ankle cuff over a sock, gathered elastic waist, drawstring when a top is tucked), Soft Leggings (close-fit legs ending inside the shoe collar), Denim Shorts (short cut-offs with jeans pockets/yoke/topstitching and a frayed raw hem). `anklesShow(bottom)` in `bottoms.ts` decides whether shoes build their visible collar parts, tongues, tabs and tall shafts.
- **New shoes (engine 6):** High-Top Sneakers (sneaker last + padded shaft; laces, rim and ankle patch only when the ankle shows), Easy Slip-Ons (no laces, ribbed elastic side gores, toe stitch line), Rain Boots (tall smooth flared shaft with a rolled rim and side pull loops). Shaft heights live in `SHAFT_HEIGHT`; with trousers the shaft is short and hidden (`boot-shaft-under-trousers`). Sandals were not added: printable exposed toes need separate sculpted feet.

### Engine 6 fit and detail pass

Figures read as "stuffed" because garments stood 2.5–4.5 mm off the body, sleeves were ~10 mm thick barrels and trouser legs were straight tubes. Fit is now governed by named constants in `src/geometry/anatomy/body.ts` and `src/geometry/clothing/bottoms.ts`:

| Constant | Meaning | Values (mm, 92 mm figure) |
|---|---|---|
| `EASE_BUDGET` | base fabric stand-off per top, plus small blouse/shoulder shaping | t-shirt 0.8, shirt 0.8, sweater 1.4, hoodie 1.8, jacket 2.3 |
| `SLEEVE_RADIUS` | sleeve radius at the armhole; sleeves taper 14–20 % to the cuff | 3.2–3.9 |
| `PELVIS_EASE` | trouser/shorts pelvis stand-off; untucked tops keep `PELVIS_EASE + 1.1` (+1 for skirts) over it | 0.9 |
| `LEG_CUT` | trouser radius at thigh / knee / hem (hem must cover the ~4 mm shoe collar) | jeans 5.15/4.55/4.45, pants 5.2/4.7/4.6 |

The torso core has a readable waist and a shallower chest; pocket-pose elbows hang under the shoulder instead of folding the sleeve into a ball. The seat retreats behind the thighs so trousers no longer bulge between the legs.

Added printable details: raglan seams (hoodie, sweater), drawstring eyelets and kangaroo-pocket topstitching, quilted puffer channels, a zip garage and chest patch on the jacket, twin-needle hems and a chest pocket on the t-shirt, a back yoke and button pocket flap on the shirt, crotch/inseam seams on all trousers, jeans back yoke, coin pocket, twin outseam topstitching and back-pocket arcs, slant pockets on shorts, a skirt waistband button, and a padded tongue plus (bare legs only) heel pull tab on sneakers.

### Engine 6 accessories

- **Baseball Cap** (headwear slot, `accessories.style = "cap"`): six-panel crown with stitched seams over the hair the fit context has compressed (it carries the `hat` tag, so every beanie rule applies: hair compression, low ponytail and low ties), a top button and a curved front brim. Uses the trim colour.
- **Body accessories** are a second slot, `accessories.extra` (`none`, `scarf`, `backpack`, `crossbody bag`), built in `src/geometry/accessories/carry.ts` from the shared body frame, so they combine with glasses, beanie, cap or beard and follow every top.
  - *Cosy Scarf:* knitted double wrap lowered until it clears the chin, two flat fringed tails down the chest; trim colour. Fit rule `scarf-covers-hood` folds the hoodie hood away under it.
  - *Little Backpack:* rounded pack fused 0.4 mm into the back, front pocket with zip, grab handle, straps over the shoulders and down the chest.
  - *Crossbody Bag:* strap loop from the left shoulder across the chest to a flap bag with a press stud at the right front hip.
- Catalog group `extras` ("Something to carry") in the Accessories step; the summary shows it as "Carry".

## 5. Production pipeline

All recipes output closed solids that Manifold unions. Two cleanup steps were added for layered sculpture:

1. Sub-10 µm slivers are collapsed before shell filtering, and zero-volume fragments are dropped.
2. Where layered surfaces graze, Manifold can leave distinct vertices at the same coordinate. STL has no indices, so these copies are separated by 2 µm into their own material. That is far below print resolution, and it makes the output manifold by position as well.

The final mesh still goes through the full validator (watertight, winding, components, volume). The default figure is about 100 mm tall including the base; the export mesh has about 70k triangles.

## 6. Artist workflow

- `npm run assets:templates` writes every hairstyle and top to `exports/templates/*.glb` in its socket frame. Units are mm, Z up, front −Y.
- An artist sculpts over a template and registers the result with `npm run assets:import` (unchanged descriptor format; see `examples/component-descriptor.json`). An imported component overrides the recipe for its style; for hair, only where no fit rule needs to adapt it.
- `registerComponent()` registers components at runtime and in tests.

### Blender sculpt pass (engine 7)

Headless Blender (5.1, `blender.exe --background --factory-startup --python …`) refines a procedural template into an imported component:

```
npm run assets:templates
blender --background --factory-startup --python scripts/blender/sculpt_top.py -- exports/templates/top-jacket.glb exports/sculpted/top-jacket.glb jacket
blender --background --factory-startup --python scripts/blender/render_compare.py -- compare.png exports/templates/top-jacket.glb exports/sculpted/top-jacket.glb
npx tsx scripts/import-component.ts exports/sculpted/top-jacket.glb scripts/blender/descriptors/sculpted-jacket.json
```

`sculpt_top.py` voxel-remeshes the garment shell (body + sleeves) into one continuous surface, so the armhole reads as sewn fabric, sculpts fabric folds as a normal displacement (armpit-to-pocket drag folds, elbow compression and sleeve spiral folds, back blousing, low-frequency asymmetry), relaxes and decimates to ~120k triangles. Trims (zipper, collar, cuffs, rib hem, flaps, patches) are kept as authored. Recipes exist for jacket, hoodie, bomber and sweater. Descriptors live in `scripts/blender/descriptors/`.

The sculpt fades to zero within ~1.6 mm of every sewn-on detail mesh (kangaroo pocket, zipper, flaps, sleeve pocket, patches, hood), so those stay flush.

Shipped (all `1.1.0`; 1.1.0 is the same geometry as 1.0.0 with compressed previews and thumbnail LODs, see below): a sculpted component for every one of the 12 top styles, `sculpted-<style>` with spaces as dashes (e.g. `sculpted-long-sleeve-tee`, selector `long-sleeve tee`). The jacket was sculpted before the detail mask existed. Only parts in the body's own material are welded into the shell, so the vest's inner sleeves (trim colour) and sleeveless armhole bindings keep their own slots. Short-sleeve recipes (t-shirt, polo) have no elbow folds; sleeveless ones (tank top, vest) sculpt the body only.

Like any Clothing component it only applies at its `referenceBody` (the current body defaults); other bodies fall back to the recipe. After changing body defaults, rerun the templates, the sculpt and the import with a bumped version. The scarf and bags are still placed on the procedural garment surface, which the sculpt moves by at most ~0.3 mm.

### Preview compression and thumbnail LODs (engine 7.1)

`import-component` writes three files per component:

| File | Content | Used by |
|---|---|---|
| `<id>.glb` | Full mesh, welded, quantized (`KHR_mesh_quantization`: 14-bit positions, 8-bit normals), `EXT_meshopt_compression` | Main 3D viewport (`"export"` quality) |
| `<id>-lod1.glb` | Same, simplified to ~10 % of the triangles (meshopt simplifier, error ≤ 0.4 % of the part radius) | Card thumbnails (`"preview"` quality), via `preview.lod` in the manifest |
| `<id>.meshbin` | Unchanged full-resolution closed solids | Printing |

The compression code lives in `scripts/glb-compress.ts`. `componentLoader()` in `src/assets/runtime.ts` is a `GLTFLoader` with three's bundled meshopt decoder (`three/examples/jsm/libs/meshopt_decoder.module.js`), so no wasm files or extra runtime dependencies are needed.

The main preview is deliberately **not** simplified. In a side-by-side render, even an error-bounded meshopt simplification (1e-4 of the radius) crumpled the jacket's rolled collar rim and blotched its rib hem. Quantization alone is visually identical.

| 12 sculpted tops | 1.0.0 | 1.1.0 |
|---|---:|---:|
| Preview GLB, each | 3.0–3.4 MB | 0.47–0.56 MB |
| Preview GLB, all 12 | 38 MB | 6.3 MB |
| Thumbnail LODs, all 12 (Tops card grid) | — (loaded the 38 MB previews) | 0.99 MB (65–93 KB each) |
| Production `.meshbin` | 27 MiB | unchanged, byte-identical |

`src/tests/assets.test.ts` guards the budget: every shipped preview is ≤ 1.5 MB and has a LOD of ≤ 200 KB. A compressed fixture must also match its production solids within 0.01 mm (preview) and 0.25 mm (LOD).

Blender's glTF importer cannot read meshopt. For `render_compare.py`, first expand a shipped file:

```
npx tsx scripts/glb-decompress.ts public/components/sculpted-jacket.glb out/jacket.glb
```

### Engine 8: proportions from the reference and the kit mannequin

Measured with `scripts/blender/measure_figure.py`. The reference (Meshy STL, 100 mm, standing height S = 94.63 mm above a 5.37 mm plinth) and our figures are ray-cast in shares of their own standing height, so they compare pixel for pixel. The table lists shares of S, measured from the plinth top.

| Landmark | Reference | Engine 7 | Engine 8 |
|---|---:|---:|---:|
| Chin | 0.665 | 0.668 | 0.668 (unchanged) |
| Crotch | ~0.315 | 0.322 | 0.322 (unchanged) |
| Jacket hem (bottom of rib) | 0.383 | 0.367 | 0.383 |
| Body half-width at 0.60 / 0.58 / 0.565 (mm at our scale) | 10.9 / 12.0 / 12.7 | 14.0 / 14.8 / 15.3 | sloping shoulders, about 1 mm off the reference |
| Shoe toe / heel (y, mm at our scale) | -10.3 / +8.2 | -12.8 / +4.4 | ≈ reference |

Changes:
- Untucked hems +1.4 mm (`hemZ`).
- Sloping core rows at the shoulders.
- Shoulder joint lower and further in (`sw - 3.6`, `l.shoulder - 2.2`).
- Ankle further back and out (`legX + 0.8`, y = 1.4); heel 6.8 mm behind it; lasts ×1.2 long (was ×1.1).

Configuration numbers (`body.*`) are unchanged, so `referenceBody` stays valid. The 12 `sculpted-*` tops were re-templated, re-sculpted and re-imported on the new frame.

Two follow-up fixes from visual review:
- **Hood.** It now seats itself on the sloping shoulders. Each point of the hood roll is lowered until its outer-lower quarter sinks 0.25 mm into the garment's base surface; the old fixed path left the hood's sides perched ~1.7 mm in the air.
- **Rib hem band.** Its ribs fade out towards both edges, and the lower edge hugs the trousers 0.3 mm tighter. The toothed lower edge used to read as rib "dripping" onto the jeans.

All tops except the shirt are therefore `1.2.1`. The shirt has no rib hem and no hood, so it stays `1.2.0`.

`npx tsx scripts/qa/export-preview-scene.ts out.glb [id+id] [--procedural]` exports exactly what the customer preview shows (components plus live preview parts, one material per part in its slot colour). Use it for close-up renders of overlaps that the print union hides.

Silhouette IoU vs the reference:

| Figure | Front, engine 7 → 8 | Side, engine 7 → 8 |
|---|---|---|
| Long Straight + Casual Jacket + Wide-Leg + Sneakers | 0.924 → 0.932 | 0.774 → 0.792 |
| Default figure | 0.867 → 0.872 | 0.754 → 0.764 |

The remaining difference belongs to later kit phases: long hair volume at the back (hair), the jacket front bulging over the pocket hands (tops), baggy trousers with bunched cuffs (bottoms), and a flatter face with a forward chin and eyes at ~0.83 instead of ~0.80 (head). Overlays: `docs/reports/phase-2/`.

**Kit mannequin.** `npm run assets:mannequin` runs two steps:
1. `scripts/export-mannequin.ts` builds the full nude body from `bodyFrame()`:
   - core rows with a rounded seat;
   - engine head and neck;
   - legs, sock feet;
   - arms in both kit poses (`pocket` = jacket family, `free` = other tops);
   - the default plinth.
2. `scripts/blender/build_mannequin.py` fuses the parts with a voxel remesh into `Mannequin_pocket` and `Mannequin_free` (~150k triangles each). It saves `assets/blender/mannequin.blend` with:
   - millimetre scene units;
   - the socket empties (`HEAD_SOCKET`, `NECK_SOCKET`, `HAIR_SOCKET`, `WAIST_SOCKET`, `BASE_SOCKET`);
   - `LM_*` landmark empties (chin, eye line, hems, joints…);
   - one collection per component category.

The empties are read back from the saved file. `src/tests/kit.test.ts` then checks them against `sockets()` / `landmarks()` (`src/geometry/anatomy/landmarks.ts`) within 0.3 mm. If `levels()` or `bodyFrame()` change, rebuild the mannequin.

**Blender safety.** Never set `scale_length = 0.001` before importing glTF. The importer then scales the geometry by 1000, and a voxel remesh of the result exhausted the workstation's memory twice. `build_mannequin.py` sets the units only right before saving. Both it and `sculpt_top.py` refuse to remesh anything larger than a figurine part. `scripts/blender/run.ts` locates Blender (`$BLENDER`, the default Windows install, or PATH).

QA scripts added:
- `npx tsx scripts/qa/export-figure.ts out.stl [id+id] [--procedural]` exports any combination through the print pipeline.
- `scripts/blender/measure_figure.py out_dir ref.stl other.stl …` writes normalised shaded views with a 1 % grid, profiles and silhouette overlays, plus `compare.json` with the IoU of each figure against the first.

### Engine 8: face layout and lower face (kit phase 3, part A)

Measured on the reference in shares of the standing height:

| Feature | Reference | Engine 7 |
|---|---:|---:|
| Brows | 0.825 | — |
| Eyes | 0.793 | 0.804 |
| Nose | 0.728 | 0.760 |
| Mouth | 0.704 | 0.737 |
| Chin | ~0.67 | ~0.67 |

The eye spacing matches (10.3 mm vs 10.2 mm). The reference spreads the features down an upright lower face. Our ball-shaped head clustered nose and mouth under the eyes and rolled back below them: at mouth height the face front was 3.3 mm behind the reference.

Changes (deliberately only part of the way to the reference):
- `faceLandmarks()`: nose at 42 % of the way from the eye line to the chin (engine 7: 33 %, reference ~52 %). Mouth at 60 % (engine 7: nose − 3.1 ≈ 52 %, reference ~70 %). A separate `cheek` landmark keeps the blush on the cheekbones.
- `deformUnit()`: the whole front half of the lower hemisphere, cheeks included (sqrt weighting), gains up to +12 % depth. It then turns under between 94 % and 100 % of the way down, which gives the chin a soft shadow. Sides and back are unchanged, and every conformal part (hair, glasses, beard, collars) follows through `headFrame`.

Rejected: a narrow +40 % push of the centre front with the full reference layout (52 % / 70 %). It matched the reference profile within ±0.5 mm, but with our large anime eyes it read as a muzzle ("kangaroo") in side views. The reference gets away with it because its eyes are small closed arcs. Comparison sheet: `docs/reports/phase-3/variants.png`.

Face front profile at x = 0 (mm at our scale):

| Share of S | Reference | Engine 7 | Engine 8 |
|---|---:|---:|---:|
| 0.77 | −9.9 | −10.4 | −10.4 |
| 0.74 (nose) | −10.2 | −9.3 | −9.7 |
| 0.72 | −10.4 | −8.1 | −8.9 |
| 0.70 | −9.7 | −6.4 | −7.1 |
| 0.69 | −9.3 | −5.0 | −5.7 |

Most of the remaining gap is the reference's flatter, more upright face plane. That belongs to the Blender head (part B), where the cheeks and the face plane can be sculpted as a whole instead of pushed from a sphere.

### Engine 8: kit heads with ears (kit phase 3, part B)

**Ears.** `generateEars()` (`src/geometry/head/index.ts`) builds a rounded shell half sunk into the head, with a raised helix rim from the front of the top over the back to the lobe. The ears sit just below the side hairline, between the eye line and the nose, a little behind the side of the head, with the top leaning back. They stand ~1.2 mm proud of the skin.

They are built only for hairstyles tagged `ears` in `hairAssets`. `scripts/qa/ear-coverage.ts` measured how much of the ear each style covers on every face shape:

| Coverage | Styles | Ears |
|---|---|---|
| 0–6 % | short straight, short messy, side part, ponytail, buzz cut, undercut, top bun, space buns, two braids | yes |
| Partial | curly (61–83 % with the engine-8 curls), wolf cut (17–43 %), afro (13–17 %) | yes: the ear peeks out under the hair |
| 92–100 % | soft waves, bob, long straight, layered, long waves, twin tails | no |

The engine head is now a 96 × 72 sphere at export quality (48 × 36 in preview) instead of 32 × 32, so the procedural fallback no longer shows facets.

**Blender heads.** `npm run assets:heads` runs three steps:
1. `scripts/export-heads.ts` writes the engine head for each of the 4 face shapes × {ears, plain} around the head centre, plus a descriptor per variant.
2. `scripts/blender/build_heads.py`:
   - voxel-remeshes each head with its ears into one smooth surface (0.1 mm voxels, guarded), smooths it lightly and decimates it to 58–69k triangles;
   - checks that the face did not move (front half, clear of the ears: p95 ≤ 0.05 mm, max ≤ 0.12 mm; measured 0.002 / 0.005 mm);
   - exports with `export_yup=False` (engine frame);
   - saves `assets/blender/heads.blend`, one collection per face shape.
3. `scripts/blender/import-heads.ts` imports the eight `head-<shape>-<ears|plain>` components at `HAIR_SOCKET` (head centre). Each is 225–266 KB preview + ~30 KB thumbnail LOD; production solids are 15–21k triangles after union simplification.

**Selection.** `headVariantKey()` (`src/assets/registry.ts`) picks the Head component by `<face shape>|<ears|plain>`. The face shape comes from `faceShapeOf()` in `src/presets/faceShapes.ts`, which is now the single source of the four face-shape cards. A head that is not a catalog face shape (raw JSON only) has no key and keeps the engine recipe. The eyes, brows, nose, mouth and blush stay engine overlays: they sit on the same surface, which the build check and `kit.test.ts` guarantee.

`src/tests/kit.test.ts` adds three checks:
- every face shape × every hairstyle resolves its head (no silent fallback);
- every built head stays within 0.05 mm of the engine face surface;
- tagged styles leave < 90 % of the ear covered, and untagged styles cover > 85 %.

The mannequin now has ears too.

Kit convention from here on: Blender scenes are in the engine frame (mm, Z up, front −Y). Imports use GLBs written as (x, z, −y); exports use `export_yup=False`. The older `sculpt_top.py` flow instead keeps glTF's Y-up rotation on both ends.

Report images: `docs/reports/phase-3/` (`heads-in-figure.png`, `ears-by-hairstyle.png`, `face-shapes.png`, `variants.png`, `face-before-after-reference.png`).

### Engine 8: hair lock language and kit hair (kit phase 4)

The reference statuette's hair is a few big rounded locks meeting in deep grooves, with blunt ends turned under. Every hair layer now passes through `referenceLanguage()` (`src/geometry/hair/index.ts`):
- locks × 0.62 (× 0.8 for short caps and pulled-back shells, where deep grooves from the crown read as a pumpkin);
- lock section exponent 0.5 (`profile`: round "tube" locks) and bulge × 1.6 (× 1.15 on caps);
- no fine ripple lines (`ripple: 0`);
- rounder, shorter tips.

Layers that set `profile` themselves are hand-tuned and skipped (Long Straight: ten locks, more volume, ends turned under, two big swooping bang locks per side). `lang: false` opts a layer out (Buzz Cut crop, Undercut sides). Ponytail and twin tails end in rounded tips (45 % of their radius instead of ~22 %) with three deep lock grooves. Free hair edges and tips are at least 1.45 design mm (~0.93 mm printed). Side Part's quiff was raised (4.6 → 5.4) to keep its silhouette distinct from Short Straight.

The Blender pass (`scripts/export-hair.ts` → `scripts/blender/sculpt_hair.py`) fuses a style into one mass and removes remesh crumbs. It runs in ~10 s per style with an adaptive, memory-capped voxel size. Curvature-driven groove deepening is available but off: it amplified fine ripples rather than lock boundaries.

**Torn edges.** The Long Straight's S-curve had alternated direction per lock, so neighbouring columns crossed at every lock boundary and folded the sheet; the remesh turned the folds into lace. The curve now varies smoothly with the azimuth.

**Variants.** Hair is baked per face shape and fit:
- `plain`;
- `hat`: the beanie and the cap compress the hair the same way, and tied-high styles and the ponytail are re-tied low;
- `glasses`: the fringe is trimmed above the higher round-glasses rim, which also clears the classic frames. Only the 14 fringe styles have this variant.

Styles tagged `drapes` (Two Braids) rest on the top, so they also get one variant per top drape group (`topDrapeGroup` in `src/assets/library.ts`): hoodie, tee family, jacket + bomber, denim, vest, sweater family, shirt. `scripts/qa/hair-drape-spread.ts` measured 0 mm within a group and up to 2.9 mm across groups. Every other style is top-independent (Long Straight 0.27 mm).

That is 272 components: 17 styles × 4 faces × {plain, hat} plus 13 × 4 glasses variants, and Two Braids × 4 × 3 × 7.

**Selection.** `hairVariantKey()` gives `<style>|<face>|<plain|hat|glasses>[|top:<group>]`. The registry tries the kit key first, then a plain per-style component. A kit component is compatible only with its exact variant.

**Build.** `npx tsx scripts/export-hair.ts` writes templates and descriptors; the templates are build inputs and gitignored. `npx tsx scripts/blender/build-hair.ts [filter]` then runs the Blender pass (60k triangles) and the import for each variant. It is resumable (a variant already in the manifest at its version is skipped), uses one Blender process at a time, and stops below 2.5 GB free memory. A failing variant is logged and skipped; the run ends with the list of failures and a non-zero exit, and a re-run retries only those. A variant takes ~17 s.

**Print check on the head.** A kit hair is validated together with its kit head (`head-<face>-<ears|plain>`), because the figure prints them as one body: a fringe trimmed above glasses may otherwise touch only the scalp. The print pipeline (`preparePartSet`) also drops flakes after its 10 µm simplify: shells under 0.25 mm³ that are thinner than 0.15 mm in some direction. One long-wavy variant split off a 0.017 mm³, 0.05 mm thick sliver there. A real second body (every printable feature is ≥ 0.9 mm) is still rejected.

Per variant: preview ~250 KB, thumbnail LOD ~30 KB, production ~360 KB.

`src/tests/kit.test.ts` checks two things:
- every face × hairstyle × accessory card (× every top for draped styles) resolves its kit hair with the right key;
- every `hat` variant stays inside the beanie line on its production mesh.

**Production container v2** (`chibi-mesh-v2`, `src/assets/codec.ts` + `scripts/mesh-v2.ts`):
- the same closed solids as v1;
- positions quantised to 16 bits per part bounding box (< 1 µm steps);
- vertex and index streams meshopt-encoded with the decoder that ships with three;
- about a quarter of v1's size.

`import-component` writes v2 by default (`--v1` keeps the old format). It now runs the print check on the decoded container, i.e. exactly what ships. `decodeProduction()` reads both versions; older components stay v1 until re-imported.

### Engine 8: tops in the reference jacket language (kit phase 5)

The reference jacket is a smooth zip jacket:
- the hands sit in vertical slash pockets, and the forearms run down and forward into them;
- the front fills out into two soft lobes either side of the zip;
- a narrow rib band, with the fabric gathered into it at the back.

Changes:
- **Casual Jacket.** No quilting (it read as a puffer; quilting now belongs to the Puffer Vest alone). No front yoke seam (only the Denim Jacket keeps one).
- **Pocket-pose tops** (jacket family, hoodie): +2.2 mm front lobes from just above the band to below the chest, and 0.7 mm vertical gathers above the band at the back.
- **Jacket family pose and rib.** The elbow is higher (arm length × 0.5) and the pocket entry lower (zr 4.2), and the rib band is narrower (1.8 mm, was 2.8).
- **`sculpt_top.py`.** After decimation the shell is now welded and degenerate geometry dissolved below 5 µm. Remaining holes are filled, and the script refuses to export an open shell. A ~2 µm sliver had been dropped by the glTF exporter, leaving the jacket and bomber shells open.

All 12 `sculpted-*` tops were re-templated, re-sculpted and re-imported as `1.3.0`. The mannequin was rebuilt for the new pocket pose.

Silhouette IoU vs the reference (Long Straight + Casual Jacket + Wide-Leg), side: 0.792 → 0.815. Front: 0.932 → 0.915, mostly from the bigger engine-8 Long Straight volume.

Still different from the reference: squarer shoulders and a lower stand collar.

Report images: `docs/reports/phase-5/` (`jacket-before-after-reference.png`, `tops-1.3.0.png`).

### Engine 8: bottoms and footwear (kit phase 6)

Measured on the reference statuette with `sections.py` (horizontal sections at shares of the standing height, scaled ×0.912 to our figure). The reference's cuffed jeans:
- are baggy and about 1.4× deeper than before (half-depth 7.0–7.8 mm against 5.2–5.5);
- hang back over the heel (section centre up to 1.9 mm behind the leg axis at the calf);
- press together from the turn-up to the crotch;
- bulge over a wide, low turn-up.

**Trouser cut** (`LEG_CUT`, `legShape()` in `src/geometry/clothing/bottoms.ts`). Long legs are elliptical lofts on a smooth hip–knee–ankle axis, not round tubes. Each cut gives half-width, half-depth and a backward offset at five stations: top, thigh, knee, calf, hem.
- **Jeans** follow the reference. Every measured section from the cuff to the hip is within ~0.5 mm of it.
- **The other cuts** keep their own silhouettes in the same roomier language:
  - pants: straight and pressed, with a hem that opens slightly over boots;
  - cargo: roomy;
  - wide-leg: flares from the knee;
  - joggers: taper into the rib.
- **Inner sides.** The inner side of each leg is a superellipse (`INNER_FLAT`, jeans 0.45). Pressed legs therefore meet in a shallow crease. The deep V between two round tubes, and the yoke's crotch "funnel" showing in it, are gone. The legs return to round towards the hem, so they match the turn-up.
- **Folds** are no longer rings in the recipe. The old stacked rings read as bands; folds are now sculpted in Blender.
- **Jeans turn-up** (`JEANS_CUFF`): from 1.1 mm under the ankle point to 3.1 mm above it, 0.6 mm over the hem section. It sits on the shoe like the reference.
- **Skirt.** It starts to flare at a fixed −1.6 mm, under the highest untucked hem, so one baked skirt fits every top (< 0.05 mm difference, hidden).

**Footwear** (`src/geometry/clothing/shoes.ts`):
- The reference sneaker has a tall, blunt, rounded toe box on a flat sole slab.
- Lasts gained fullness exponents (`box`, `rise`) and taller toes (sneakers and high-tops 5.3 mm).
- The toe keeps its height until close to the tip, and the toe spring is halved.
- The sole is a flat slab with a vertical wall and one tread line. The flared welt read as a ski tip from the side.
- Laces lie flat with their ends diving into the eyelets.
- The side stripe has a small proud edge. A flush edge broke into dashes.
- The heel pull tab is ≥ 0.9 mm thick (was a 0.55 mm horn).
- **Hidden shafts** (under trouser legs) are centred on the leg instead of the foot and have no flared top. Under tailored pants they had poked through the outseam by up to 0.56 mm.

**Blender passes:**
- `scripts/blender/sculpt_bottom.py` welds the yoke and both legs (or the skirt) into one shell with a 0.09 mm voxel remesh. It then sculpts a few deliberate folds rather than periodic ripples (which read as terraces):
  - a smile-shaped crease across the front of the knee;
  - two short creases behind it;
  - two diagonal drag creases from the inner thigh to the outer knee;
  - one roll where the leg stacks over the hem or turn-up;
  - a soft crease down the middle of pressed legs.
- Inward creases are damped in the bottom 4–6 mm of a long leg, because shoes and hidden shafts sit there with ~0.2 mm to spare.
- Trims (turn-ups, pockets, loops, buttons, belt, socks) stay as authored.
- `scripts/blender/sculpt_shoe.py` welds each shoe's upper, padded collar, tongue and shaft into one padded shell (0.07 mm voxel). It adds two broad flex creases across the vamp and almost no undulation; a busier field looked crumpled once printed. Soles, toe caps, stripes and laces stay crisp.
- Both passes close their shells with `scripts/blender/kit_cleanup.py`. Besides slivers and holes, it cuts out pinches where fused sheets meet (an edge shared by four faces) and closes them.

**Variants and selection:**
- `bottomVariantKey()` gives `<bottom>|<loose|tucked>`. Only a tucked top changes the bottoms (belt, buckle, drawstrings).
- `shoeVariantKey()` gives `<shoes>|<shown|hidden>[|tuck]`:
  - `shown` / `hidden`: whether the bottoms leave the ankle on show;
  - `tuck`: joggers in a shafted shoe.
- That makes 18 bottoms and 15 footwear components. The registry selects them by exact key.
- `referenceBody` now may carry `legLength`, and lower-body kit parts require it.

**Build:**
- `npx tsx scripts/export-lower.ts [bottoms|shoes] [style …]` writes templates (`assets/blender/{bottoms,shoes}/`, gitignored) and descriptors. `LOWER_VERSION` sets the version.
- `npx tsx scripts/blender/build-kit.ts <hair|bottoms|shoes> [filter]` runs the pass and the import. It is resumable, uses one Blender process at a time, has the 2.5 GB memory guard, and skips and reports failures. `build-hair.ts` is now a wrapper.
- A lower-body component is validated inside the figure of its variant, composed exactly as `productionCharacter()` ships it, in the component's socket frame. Two shoes, or shorts and their socks, are separate bodies on their own.

Shipped:
- 18 bottoms: 0.42–0.47 MB preview each, 7.7 MB in all; LOD 1.0 MB; production 11.6 MB.
- 15 footwear: 0.27–0.33 MB each, 4.4 MB in all; LOD 0.9 MB; production 6.5 MB.
- The default figure loads 1.7 MB of previews.

Versions:
- pants 1.0.4, cargo 1.0.2, the other bottoms 1.0.0 or 1.0.1;
- shafted footwear 1.0.2, the rest 1.0.1.

The bumps are the shaft and crease fixes above, each made with a new version.

`src/tests/kit.test.ts` checks four things on the shipped meshes:
- every bottom × top and every shoe × bottom card resolves its kit component;
- kit soles rest on the base;
- boot shafts stay at least 0.05 mm under the shipped trouser legs and turn-ups (ray cast against the kit mesh);
- untucked tops cover the kit waistbands.

Report images: `docs/reports/phase-6/`:
- `legs-before-after-reference.png` (rows: before, after, reference);
- `bottoms-1.0.png`;
- `shoes-1.0.png`.

### Engine 8: accessories, extras and plinths (kit phase 7)

**Categories.** Carried extras (scarf, backpack, crossbody bag) are a component category of their own, `Extras`. They used to share `Accessories` with headwear and glasses, and since a component replaces its whole category, a figure could not wear kit glasses and a kit backpack at once. The nameplate stays procedural on a kit plinth (`replacedByAsset()` in `src/assets/runtime.ts` and the preview model).

**Variant keys** (`src/assets/library.ts`, `variantKey()` in the registry):
- **head accessories:** `accessoryVariantKey()` gives `<style>|<face>`. The beard adds `|moustache` or `|clean`, because the moustache is left off for an open mouth.
- **extras:** `extraVariantKey()` gives `<extra>|top:<top>`, plus `|<face>` for the scarf, which clears the chin.
- **tops:** `topVariantKey()` gives `<style>`, or `<style>|nohood` when a scarf folds a hood away.
- **plinths:** the plinth style.

A kit component is compatible only with its own key. In particular, the hooded hoodie never stands in for the hoodless one, which the scarf rule had silently lost since phase 5: `sculpted-hoodie-nohood` and `sculpted-zip-hoodie-nohood`.

**Extras on the shipped top.** Straps, scarf tails and bags were placed on the recipe surface from a few control points. Over the sculpted tops (the pocket-pose fronts carry +2.2 mm lobes), the crossbody strap sank into the jacket halfway down the chest. Now:
- `scripts/export-accessories.ts` passes `generateCarry()` two probes of the shipped top mesh (`SurfaceProbe`, `DownProbe`, ray-cast).
- Each strap path is densified and set at a constant offset from that surface on the torso (`lie()`), smoothed along the path so it drapes over zips and welts.
- Over the shoulders, a strap is only lifted onto what is actually there. Hood rolls, drawstrings and collars are left out, so straps pass under them.
- The backpack straps start on the back under the pack and cross mid-shoulder (they used to loop up in the air near the neck).
- Scarf tails are only lifted where they would sink.

**Cap.** Hair under headwear is compressed down to 0.14 rad above the brim line and swells back below it. The cap's edge and brim root sat lower, inside the swelling zone, so hair showed between crown and brim and on top of the brim. Now:
- they sit 0.18 rad above the line;
- the crown stands 1.5 mm over the compressed hair (was 1.0, under the 1.1 mm envelope);
- the new bucket hat and beret follow the same rule.

**Blender pass** (`scripts/blender/kit_pass.py`):
- parts sharing a material are welded into one voxel-remeshed solid (a frame, a knit, a strap with its bag), then a light relax, a triangle budget and `kit_cleanup.close_shell()`;
- a cap brim and sunglasses lenses are kept as authored;
- plinths pass through unchanged.

Every component is validated inside the figure of its variant, in its socket frame (`validationConfig()` in `scripts/import-component.ts`).

**Exporter slivers.** Blender's glTF exporter can drop a near-zero-area sliver that passed a pass's own cleanup, leaving a one-triangle hole; the print solid then refuses the part. This hit a jacket in phase 5, two hair variants and the four hoodie scarves. The fixes:
- `import-component` closes holes of up to four edges and logs them;
- larger holes still fail the print check;
- `kit_cleanup.close_shell()` also recomputes consistent outward normals;
- the hair pass now runs `close_shell()` as well.

`src/tests/kit.test.ts` checks, on shipped meshes:
- coverage of every face × accessory, top × extra × face and plinth;
- the scarf folds the kit hoodie's hood away;
- glasses keep air in front of the face;
- no kit hair pokes through the beanie, cap, bucket hat or beret;
- straps and tails never sink into the shipped top;
- the nameplate stays on a kit plinth;
- bottoms stay inside the hem of every untucked top.

**Bottoms under the hem.** The tops' rib hems are ~10.5 mm per side, and the baggy kit jeans were 11.2 mm just below them, so they stuck out. Long cuts and shorts now have their own outer-side width (`out` in `LEG_CUT`):
- 4.7 mm just under the hem, widening to the knee;
- this is also closer to the reference (10.6 mm at the hip and 11.8 at the knee, per side).

**Hair 1.1.0.**
- Every style stands 80 % further off the scalp (`HAIR_VOLUME`); Long Straight only 25 %, since it was already as full as the reference's own long hair and stays distinct from Long Waves.
- The hair pass now runs the shared shell cleanup: two variants had been rejected as not manifold after decimation.

### Engine 8: catalog expansion

New cards, no new sliders:
- **Face.** The features were redrawn closer to the reference statuette: thinner lid and lash lines, slimmer liners, smaller catchlights, lower relief, a single smile groove (the two lip ridges read as three stacked arcs) and slightly smaller noses. New options:
  - eyes: Wink, Almond, Bright Dots, Drowsy;
  - expressions: Cheeky (tongue), Kitty, Smirk, Pout;
  - brows: Soft, Straight, Arched, Bold, Worried (new `face.browStyle`);
  - nose: Tiny (and the three existing noses as cards);
  - cheeks: Soft Blush, Clear Cheeks, Freckles, Rosy Freckles (new `face.cheeks`).

  Both new fields default in the schema, so saved designs load unchanged. Kitty, Smirk and Pout count as closed mouths for the beard rule.
- **Hair:** Pixie Cut, High Ponytail (re-tied low under a hat), Shoulder Curls, Locs, Slicked Back, Half-Up Bun (the bun moves below a beanie's cuff).
- **Tops:**
  - Turtleneck (sweater base);
  - Zip Hoodie (hood, zip, slash pockets, hands in pockets);
  - Peacoat (lapels, double-breasted, hands in pockets);
  - Puff Blouse (puff sleeves, Peter Pan collar).

  The fit's `hood` flag now follows the `hood` tag instead of the style name.
- **Bottoms:** Mini Skirt, Palazzo Pants (a new long cut, wide below the hem), Bermuda Shorts.
- **Accessories:** Sunglasses (the glasses rules apply), Bucket Hat, Beret (the headwear rules apply).

A dress, overalls, headphones and a hair bow were left out. They would need new fit machinery: a dress replaces both top and bottom, while headphones and a bow sit on each hairstyle's own surface.

### Engine 8: finish (kit phase 8)

**Builds without stalls.** Every long step runs with a hard cap and in small pieces:
- one Blender process at a time, 5 minutes per pass (`build-kit.ts`);
- each build kind and each test file as its own command, killed after a fixed time;
- `build-kit.ts` waits for 2.5 GB of free memory, but for at most 30 minutes.

**Top pass.** The new tops failed in Blender in under a minute: the peacoat shell kept one pinched edge after decimation. `sculpt_top.py` had its own cleanup loop, which only filled holes. It now runs the shared `kit_cleanup.close_shell()` like the other passes. That cleanup welds, cuts out pinches, fills holes and fixes the winding. The 12 shipped tops are unchanged.

**Extras for new tops.** `export-accessories.ts extras --top=<style>` writes templates only for the named tops. The extras already shipped keep their templates.

**Container v2 everywhere.** `scripts/reencode-v2.ts` re-encodes the last `chibi-mesh-v1` production files (8 heads, 12 sculpted tops) as v2. It checks the decoded positions against v1 (≤ 2 µm) and checks that each part still prints as one body. Each component is registered under the next patch version; preview GLBs are untouched.

**Weight** (`npx tsx scripts/qa/figure-weight.ts`): kit components a figure selects, and the bytes it downloads.

## 7. QA tools

- `scripts/qa/lineup.html` (via `npm run dev`): contact sheets from the live generators, e.g. `?set=hair`, `?set=tops&crop=torso&hide=Hair`, `?set=looks&crop=feet`, `?set=hair&acc=hat`.
- `src/tests/fit.test.ts`: automated clipping audit. It checks that:
  - no hairstyle covers the eyes on any face;
  - no hair pokes through the beanie;
  - hairstyle silhouettes stay distinct;
  - glasses keep air in front of the face on every face × eye combination, and the fringe is trimmed above them;
  - collars and hoods clear the chin;
  - hands hang clear of garments;
  - untucked tops cover the waistband hardware;
  - soles rest on the base;
  - eight high-risk combinations print as one solid.
- `npx tsx scripts/qa/export-parts.ts out.stl "id+id" [--only Bottoms,Shoes]`: raw (not unioned) parts for quick Blender look-dev renders. `npx tsx scripts/qa/kit-shells.ts part.glb Bottoms bottom=jeans`: which parts float when a kit GLB is printed in its figure.
- `npx tsx scripts/qa/print-diagnose.ts "id+id"`: lists non-closed parts and floating shells. `scripts/qa/print-report.ts` runs the real print pipeline. `npm run perf:check` reports generation timing.

## 8. Limits

- This is still a procedural, authored family, not a hand sculpt. It is much closer to the reference's grouped-lock hair and sewn-garment detail, but it does not match a 580k-triangle artist model.
- One pose per top family: relaxed, or hands in pockets.
- Fit is verified by the tests above and by visual QA, not by a physical print. Thin hair tips (≥0.9 mm) and small details still need slicer review.
- Configuration schema version 1 is unchanged. Saved designs load with engine 5 geometry (see §9).

## 9. Engine 5 proportions

The figure was reproportioned to match a stylised chibi teen statuette (zip jacket, hands in pockets, wide cuffed trousers, sneakers, round plinth).

| Measure (share of standing height, base excluded) | Engine 4 | Engine 5 target |       Engine 5 default |
| ------------------------------------------------- | -------: | --------------: | ---------------------: |
| Head with hair (chin to top)                      |    ~50 % |         30–33 % | ~32 % (3.1 heads tall) |
| Torso (top hem to neck line)                      |    ~32 % |           ~25 % |                  ~26 % |
| Legs (floor to top hem)                           |    ~22 % |           ~40 % |                  ~41 % |
| Foot length / head width                          |    ~32 % |         55–60 % |                  ~58 % |
| Overall height with plinth                        |  99.7 mm |        90–95 mm |                 ~92 mm |

**Head design space.** Head dimensions in the configuration and every face, hair and accessory measurement stay authored in "design millimetres" around the 40 × 42 mm reference head. Head, face, hair and accessories are built around the origin in that space and placed with `placeHead()`, which scales them uniformly by `HEAD_SCALE` (0.64) about the head centre. `headFrame(head, z)` and `headPoint()` return world geometry by default; generators that work in design space pass `scale = 1`. `fitInHeadSpace()` converts world fit values (the glasses fringe floor) into that space. Registered hairstyle plugins receive design-space parameters (head centre at `z = 0`).

**Head shape.** `deformUnit()` is the single deformation shared by the mesh, `headFrame` and `headPoint`. The lower hemisphere is superelliptic (exponent 2.25–2.95 from chin roundness), so the jaw stays broad and the chin is a soft, wide curve instead of an ellipsoid point. Cheeks are fullest just below the eye line. Default width : height is 40 : 42 (≈ 1 : 1.05).

**Face.** The eye line is `EYE_LINE` (−3 design mm, ~57 % down from the crown) plus the eye-height setting. The nose sits a third of the way from the eyes to the chin and the mouth 3 design mm below it. Every feature is a conformal height field on the head surface (`relief` slabs): no overhangs, at most ~0.8 design mm (≤ 0.5 mm printed). Open eyes are stacked colour layers with an upper lash ridge. Happy eyes are closed smiling arcs, and sleepy eyes are relaxed lid lines. Brows are a thin ridge. The mouth is a shallow groove between two soft lip ridges.

**Body.** `levels()` seats the chin just above the neck line, so the stand collar hides the neck. Defaults: torso 22.5, shoulders 23.5, legs 30, arms 21.5, base Ø46 × 4.5 mm (engine 7, see below; engine 5 used torso 19.5, legs 34, arms 17.5).

**Engine 7 refinements.** Measured against the reference statuette: head with hair ~32 %, torso ~30 %, legs ~37 % of the standing height (≈90.5 mm with the plinth) (engine 5 had a short torso and long, thin legs). The shoulder joint sits at the edge of the shoulder line (`sw − 2.2`, previously `sw − 2.6` and 1.4 mm lower, under the head), free arms hang almost straight beside the torso with the elbow slightly back and the forearm slightly forward (no A-pose), and hands reach the hip. `pantsHalfWidth` includes the trouser legs below the crotch, so hands clear them. Jeans/pants/cargo legs are ~0.5 mm roomier and footwear lasts are 10 % longer / 5 % wider (foot ~64 % of the head width). The lower head hemisphere is closer to an ellipse (exponent 1.95–2.55) and cheeks peak at the cheekbones, so with the new default jaw 0.8 / cheeks 0.4 the face tapers to a soft chin instead of a broad, square jaw. Print cleanup now resolves zero-area needle triangles by splitting the neighbour across their long edge (T-junction fix) instead of deleting them, which used to leave a 3-edge hole where hair grazes a cheek. The body schema ranges widened (torso 16–29, legs 13–38) with unchanged lower bounds, so older saved designs still load. They keep their own numbers, so an old design renders with its old short legs on the new head.

**Clothing.** Jacket and hoodie have more ease, square shoulders, fuller sleeves (r 4.4 / 4.7) and four large elbow folds. Jacket slash pockets have flaps, and pocket hands enter further forward. The kangaroo pocket top is tied to torso height (47 %). Trousers are wide and straight, with stacked horizontal folds above a 4 mm crisp turn-up (jeans) or a pressed hem (pants). Shoes are larger (sneaker last 14.8 × 9.6 mm) with a foxing welt on the sole.

**Hair drape.** Long styles rest on the shoulders. `generateHair` bins the real top-garment mesh into a radial envelope (height × azimuth, with a soft lead-in), and hanging hair is pushed out of it. Inner and outer lock surfaces move together, so lock thickness is preserved. Long Straight now ends on the shoulders at the sides and runs longer down the back.

**Imported assets.** Assets are world-scale for their `referenceHead`. Head-mounted assets authored before engine 5 (at the old 1:1 head scale) must be re-exported. Body-bound assets authored for the engine-4 body (torso 26) no longer match the default body, so they fall back to the procedural recipe.

QA: `scripts/qa/proportions.html?ids=preset-a,preset-b&view=front,34,side&crop=full|head|torso|feet&mono` renders the real generator output with landmark lines and a proportions report. `scripts/qa/lineup.html` crops were reframed for the smaller head.
