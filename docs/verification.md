# Engine 3.0.0 verification — 2026-11-13

- **99 tests pass** across 4 files: geometry, printing, all catalog presets, asset correspondence, checksum rejection, binary container validation, compatibility, explicit component selection, material-only updates and rejecting missing preview components without a stock-model substitution.
- All **14 shipped components** were independently Boolean-validated during asset build. Every GLB is checked against its production mesh bounds after the same attachment transform.
- All **48 catalog entries** have a complete-character print regression against the baseline configuration. Endpoint numeric configurations and negative validation cases are retained.
- `npm run build` passes TypeScript and Vite. Upstream annotation/Node-branch externalization and bundle-size warnings are nonfatal. Asset files are copied into `dist/components/` by Vite.
- `npm run assets:import -- public/components/hair-bob.glb examples/component-descriptor.json --dry-run` passed: one connected production solid.
- Browser component-backed worker preparation and real binary STL download both passed. The browser-downloaded file was imported independently by Bambu; see `examples/browser-bambu-import.txt`.
- Full artist-component registration was exercised: an imported GLB became a visual card and passed full-character production validation, then the temporary duplicate was removed.
- Bambu Studio 02.08.02.61 imported the newly exported default STL and reports **manifold = yes**, **number_of_parts = 1**. See raw output in `examples/bambu-import.txt`.

| Default model measurement       |     Result |
| ------------------------------- | ---------: |
| Width                           |  52.674 mm |
| Depth                           |  52.001 mm |
| Height                          |  96.181 mm |
| Triangles                       |     47,356 |
| Connected bodies                |          1 |
| Invalid/degenerate faces        |          0 |
| Open edges / orientation errors |          0 |
| Volume                          | 63.132 cm³ |

The supplied reference has 581,120 triangles and two parts according to Bambu. It is a visual benchmark, not reused model data. The original STL remains unchanged. See `docs/reference/analysis.json` and [asset pipeline documentation](asset-pipeline.md).

Digital topology checks do not certify local wall thickness, overhang support, strength or a physical print. No physical test print was performed. GLB/production bounds correspondence does not replace artistic review of a newly imported component or exact-combination Boolean validation.
