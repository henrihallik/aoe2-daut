# Static Validation Report

Date: 2026-08-10

This report covers the `v0.3.0` image-grid runtime-test candidate. Static checks validate the generated source contract. Only Age of Empires II: Definitive Edition can prove generation speed, object placement, pathing, AI behavior, transport behavior, runtime stability, terrain colors, and live minimap readability.

## Artifact Hashes

| Artifact | SHA-256 |
| --- | --- |
| `Daut.rms` | `6a07d3a1baa5bd201758d57418f9a65f658f584e5f9926723d2d4acbc7e4aefd` |
| `tools/portrait-grid.txt` | `b5680490d8336a9c8fce7ee9f85fcea720feec874ba21fbc3722aab2180ca31a` |
| `tools/generate-portrait.mjs` | `119208735901c0602bff3d0115e1b5b138c11cccd37fa0e5a0f7bc674c882efa` |
| `tools/validate-rms.mjs` | `7f9d87d0130c0f13e8c434ba53443c5d393d70c9bf3d685f1fa65febb4789167` |
| `submission/layout-reference.svg` | `64f1df39766b19d231a9de90f33c15881d1b7dcba0372c4306941f36d3460dbe` |
| `submission/layout-reference.png` | `b1d53241a4d25f307e5fa62deb2d77f325309f7e46891ec393bcb9f6e2e459c4` |

## Passed Checks

### Generated Artifact Contract

Command:

```bash
node tools/generate-portrait.mjs --check
```

Result: pass.

- `Daut.rms` and `submission/layout-reference.svg` exactly match the reviewed terrain grid and generator.
- The source grid contains exactly 101 rows and 101 columns.
- Exactly 4,823 non-water pixels become fixed zero-size lands using the `image-to-rms` per-tile principle.
- The RMS contains 4,842 authored lands: 4,823 image tiles, 2 assigned starts, and 17 deterministic central platforms.
- The generated portrait uses corrected minimap axes: horizontal `x + y`, vertical `y - x`.

### Map-Specific Contract Validator

Command:

```bash
node tools/validate-rms.mjs
```

Result: pass.

- Sections, braces, comments, conditional control flow, and the independent 50/50 player-side swap are valid.
- The grid contains exactly three disconnected components: one 3,981-tile portrait and two 421-tile home islands.
- Home-island pixels, assigned origins, starting units, and home resources are mirrored.
- The portrait occupies screen-space bounds `u=-32..32`, `v=-70..74`, keeping hair above the face and chin below it.
- Each player receives a Town Center, 9 villagers, 2 houses, a scout, a Transport Ship, standard opening food, 15 gold, 9 stone, 79 trees, and fish.
- The portrait contains 28 neutral gold, 20 neutral stone, 90 neutral trees, 12 neutral deer, and 5 relics at fixed mirrored platforms.
- Base water uses dockable terrain ID 1. Dark facial detail uses safe black-walkable terrain ID 129.
- Elevation, terrain connections, random terrain, triggers, XS, includes, attribute changes, capturable buildings, scripted income, and hazardous terrain IDs 45 and 47 are absent.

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
- Rendered reference: 1600 x 900 PNG, visually inspected
- RMS size: 34,627 lines, 536,744 bytes
- Packager gate: correctly rejects a release while the four authentic in-game screenshots are missing

## Runtime Status

Runtime validation has not yet been performed on `v0.3.0`. Treat it as a diagnostic candidate, not a final competition release. The first test should use 1v1, Tiny, Standard resources, an active AI opponent, and All Visible reveal. Confirm generation, three-island separation, both Transport Ships, central resources, stability, and the upright built-in minimap portrait before advancing the candidate.
