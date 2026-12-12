# Procedural extension guide

For current sculpted assets, use the [component import and build workflow](asset-pipeline.md). This guide covers the authored parametric fallback generators.

## Hair

Implement `HairPlugin` from `src/geometry/hair/index.ts`. It receives `{config, z, q, fit}` in head design space: `z` is the head centre (0) and dimensions are the unscaled configuration millimetres. `generateHair` then scales the result by `HEAD_SCALE` and places it on the figure (engine 5). Return `Part[]` with baked, consistently wound, closed geometries. Use `ellipsoid()` for embedded anchors and `lock()` for closed curved tapered sweeps. The `q` argument controls tessellation, not dimensions or silhouette.

Register with `registerHairstyle('your style', generator)`. Add the name to the Zod `hair.style` enum and the editor selector. Add a regression preset and an integration print test. Existing style plugins use the complete head dimensions so changing a head cannot leave a fixed-size hair asset behind.

Keep locks thick (roughly 2–4 mm radius), blend roots into the crown and maintain positive intersections, not mere tangency. Do not use `Math.random`, time, textures or external geometry. If randomized sculpture is needed, add an explicit seed to the versioned configuration and use a seeded PRNG.

## Clothing

Add a clothing enum entry and selector, then extend `generateClothing()` in `src/geometry/clothing/index.ts`. The generator uses `levels(config)` from the body module; waist/shoulder/neck must come from these levels so garments follow changing proportions.

Return separate closed intersecting solids for the garment body, sleeves, collar and details. Use `primaryColor` and `secondaryColor` in preview. A garment's structure must remain recognizable as geometry with color removed. Ensure thin trim overlaps its supporting volume; the export pipeline does not bridge gaps automatically. Register the resulting outfit in an integration fixture and test it at parameter extremes.

## Parts and attachments

`Part` is `{name, category, geometry, color, operation?}`. Most parts are additive. Use `operation: 'subtract'` only for deliberate cuts, with the cutter crossing the target surface. Subtractive parts are omitted from the color preview. Category names map to preview visibility groups.

All geometry lives in assembly space: millimeters, Z up, front −Y. Avoid mesh-local transforms; if a new primitive uses local transforms, apply them to the geometry before returning it. The standardized sockets (`HEAD_SOCKET`, `NECK_SOCKET`, `HAIR_SOCKET`, `WAIST_SOCKET`, `BASE_SOCKET`) are exposed by `getAttachments()`. They describe placement, not printable plugs.

## Print checks and resource ownership

`preparePrint()` converts geometries to welded indexed Manifold meshes, rejects invalid solids, unions additive volumes, subtracts cutters, removes enclosed negative-volume cavity shells, simplifies and validates the output before exporting it. Returned STL is an ArrayBuffer with XYZ coordinates in millimeters. No auto-scaling or color encoding occurs.

The caller owns preview geometries and must dispose them; the print pipeline owns and deletes its Manifold objects and geometries. Keep all Node/DOM/React-specific code outside generators. Tests and `export:sample` demonstrate use without a browser.
