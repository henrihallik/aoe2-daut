# Static Validation Report

Date: 2026-08-10

This report covers the `v0.2.0` upright-minimap runtime-test candidate. Static checks validate the generated source contract. Only Age of Empires II: Definitive Edition can prove generation, placement, pathing, AI behavior, runtime stability, terrain colors, and whether viewers recognize DauT from the built-in minimap.

## Artifact Hashes

| Artifact | SHA-256 |
| --- | --- |
| `Daut.rms` | `55e21861c5c58f22f4c388ca8749c24e9e4342b1c9409215704a090429ce916a` |
| `tools/generate-portrait.mjs` | `9fe48266b15f48ce599f229ae24493cd932dca00a3c510fc8639eea83fa07989` |
| `tools/validate-rms.mjs` | `c49fdc5d3566d78a8f151aefd1203f242ef285f847785f119e89e8b13a907b10` |
| `submission/layout-reference.svg` | `abf724237d627e9e0d5035d8ac88c4a3fa31edd2bef371573ef5e575074a701a` |
| `submission/layout-reference.png` | `ff48f5a1c2d3e728459afef0bcb7f886f13c8920d1a35ab85e02dce801c706c4` |

## Passed Checks

### Generated Artifact Contract

Command:

```bash
node tools/generate-portrait.mjs --check
```

Result: pass.

- `Daut.rms` and `submission/layout-reference.svg` exactly match the embedded portrait raster and generator logic.
- The portrait contains 25 columns, 27 rows, and 201 contiguous tonal runs.
- The RMS contains 409 fixed lands: 402 run endpoints, 2 player starts, and 5 relic anchors.
- Screen-space pixels use the inverse projection `x = 50 + 1.5u + 2.8v`, `y = 50 - 1.5u + 2.8v`.

### Map-Specific Contract Validator

Command:

```bash
node tools/validate-rms.mjs
```

Result: pass.

- Sections, braces, comments, conditional control flow, and the independent 50/50 player-side swap are valid.
- All 201 scanlines connect the correct generated zones, repaint every allowed source terrain, and retain fixed width and direct equal-cost routing.
- The coastline and hair coverage are mirrored; the projected ear starts remain an x/y-swapped pair.
- Short hair, eyes, moustache, tooth line, lower lip, rounded jaw, and chin landmarks remain present.
- Each player receives a Town Center, 9 villagers, 2 houses, a scout, 15 gold, 9 stone, standard opening food, wood, 4 shore fish, and 6 deep fish.
- Five relics remain fixed on the two eyes, nose, and two smile corners.
- The surrounding base water uses dockable terrain ID 1. Dark detail uses safe black-walkable terrain ID 129.
- Elevation, triggers, XS, includes, attribute changes, capturable buildings, scripted income, and hazardous terrain IDs 45 and 47 are absent.

### Tree-Sitter RMS Parser

- Parser: `tree-sitter` 0.26.6
- Grammar: `twestura/tree-sitter-aoe2-rms`
- Grammar commit: `dae495c167d2ca63ebea0e5f1cc7583cbcf3acfb`
- Result: 1 successful parse, 0 failed parses, 100.00% success

### Supporting Artifacts

- `node --check tools/generate-portrait.mjs`: pass
- `node --check tools/validate-rms.mjs`: pass
- `bash -n tools/package-submission.sh`: pass
- `xmllint --noout submission/layout-reference.svg`: pass
- Rendered reference: 1600 x 1000 PNG, visually inspected
- RMS size: 14,846 lines, 426,294 bytes
- Packager gate: correctly rejects a release while the four authentic in-game screenshots are missing

## Runtime Status

Runtime validation has not yet been performed on `v0.2.0`. Treat it as a diagnostic candidate, not a final competition release. The first test should use 1v1, Tiny, Standard resources, an active AI opponent, and All Visible reveal. The built-in minimap must be upright, stable, and recognizable as DauT without a label before the candidate advances.
