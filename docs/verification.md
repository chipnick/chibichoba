# Engine 5.0.0 verification — 2026-11-14

Engine 5 reproportioned the figure. See [asset-pipeline.md §9](asset-pipeline.md#9-engine-5-proportions).

- **113 tests pass across 5 files**:
  - geometry, printing and asset tests;
  - all 47 catalog presets' print mappings, each one watertight solid;
  - the `fit.test.ts` clipping audit (all face shapes × hairstyles, eyes, tops, bottoms, shoes, accessories);
  - eight high-risk combinations.
- Reference values that changed on purpose:
  - The eye-coverage fit test now measures at the real eye line. Eyes sit at `EYE_LINE` (−3 design mm), scaled by `HEAD_SCALE`, instead of at the head centre.
  - The jacket collar probes the whole collar thickness against the broader chibi jaw.
- `scripts/qa/proportions.html` (default figure):

| Measurement                   |        Target |    Result |
| ----------------------------- | ------------: | --------: |
| Head + hair / standing height |       30–33 % |    32.1 % |
| Figure height in heads        |         3–3.3 |      3.12 |
| Torso (hem → neck)            |         ~25 % |    26.3 % |
| Legs (floor → hem)            |         ~40 % |    40.9 % |
| Foot length / head width      |       55–60 % |      58 % |
| Base                          | round, 4–5 mm | Ø46 × 4.5 |

| Default model (`scripts/qa/print-report.ts`) |     Result |
| -------------------------------------------- | ---------: |
| Width × depth                                | 46 × 46 mm |
| Height (with plinth)                         |   91.67 mm |
| Triangles                                    |     64,876 |
| Connected bodies / open edges                |      1 / 0 |
| Volume                                       |  35.00 cm³ |

- Visual QA in the browser:
  - all 9 hairstyles and 5 tops (`lineup.html`): long styles drape on the shoulders, no visible cut-through;
  - 4 face shapes and 5 eye styles, in colour and unpainted (`proportions.html?mono`).

Not yet done for engine 5: a slicer import of an engine-5 STL and a physical test print. Digital topology checks do not certify wall thickness, overhang support or strength.
