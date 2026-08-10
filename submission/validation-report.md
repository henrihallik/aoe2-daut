# Static Validation Report

Date: 2026-08-10

This report covers the `v0.3.1` image-grid runtime-test candidate. Static checks validate the generated source contract. Only Age of Empires II: Definitive Edition can prove generation speed, object placement, pathing, AI behavior, transport behavior, runtime stability, terrain colors, and live minimap readability.

## Artifact Hashes

| Artifact | SHA-256 |
| --- | --- |
| `Daut.rms` | `069c0ba25251db40b310483064aa8610c5d412c4d300a73a831a6580fffe3665` |
| `tools/portrait-grid.txt` | `d23df46b6d8ee29f0f713aefa368cc77e96069eba44919bb996c36c3afd975ba` |
| `tools/generate-portrait.mjs` | `700878c7801f2aef341939740bb53fc308d5452e86032da3bd6adb6d1143faa9` |
| `tools/validate-rms.mjs` | `e060409922abac1ccd98808ef8a6ceb9095395abdbbd81607e9f3fca7f916ec4` |
| `submission/layout-reference.svg` | `c8f8873384b1b5e785e33f60bb1f8998bd2ad6131811fd1ccc2b34842f28b7b7` |
| `submission/layout-reference.png` | `4ce52b5ae576aeedac90189eef0fe13e0c86b4cb919896c1abb89562a9712795` |

## Passed Checks

### Generated Artifact Contract

Command:

```bash
node tools/generate-portrait.mjs --check
```

Result: pass.

- `Daut.rms` and `submission/layout-reference.svg` exactly match the reviewed terrain grid and generator.
- The source grid contains exactly 101 rows and 101 columns.
- Exactly 5,591 non-water pixels become fixed zero-size lands using the `image-to-rms` per-tile principle.
- The RMS contains 5,608 authored lands: 2 assigned starts, 5,591 image tiles, and 15 deterministic central platforms.
- The two assigned player lands are the first lands in the script, before every neutral raster land.
- The generated portrait uses corrected minimap axes: horizontal `x + y`, vertical `y - x`.

### Map-Specific Contract Validator

Command:

```bash
node tools/validate-rms.mjs
```

Result: pass.

- Sections, braces, comments, conditional control flow, and the independent 50/50 player-side swap are valid.
- The grid contains exactly three disconnected components: one 3,981-tile portrait and two 805-tile home islands.
- Home-island pixels, assigned origins, starting units, and home resources are mirrored.
- The portrait occupies screen-space bounds `u=-32..32`, `v=-70..74`, keeping hair above the face and chin below it.
- Each player receives a Town Center, 9 villagers, 2 houses, a scout, a Transport Ship, standard opening food, 15 gold, 9 stone, 79 trees, and fish.
- The portrait contains 493 harvestable hair-forest tiles, 28 neutral gold, 20 neutral stone, 12 neutral deer, and 5 relics.
- No hair-forest tile directly touches water; 34 dark shoreline tiles retain the hair silhouette and provide unloading access.
- Base water uses dockable terrain ID 1, hair uses forest terrain ID 19, and dark facial detail uses safe black-walkable terrain ID 129.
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
- RMS size: 39,952 lines, 618,038 bytes
- Packager gate: correctly rejects a release while the four authentic in-game screenshots are missing

## Runtime Status

The live `v0.3.0` test confirmed that the exact raster generates and that the upright face is recognizable, but it also exposed three defects: player origins resolved onto the portrait, the side islands were undersized and therefore lacked their intended economy, and tree objects placed on black terrain did not create usable central wood. `v0.3.1` addresses those findings by generating assigned player lands first, expanding each home island from 421 to 805 tiles, and replacing the failed central tree objects with 493 tiles of forest terrain inside the hair silhouette.

Runtime validation has not yet been performed on `v0.3.1`. Treat it as a diagnostic candidate, not a final competition release. Test 1v1, Tiny, Standard resources, an active AI opponent, and All Visible reveal. Confirm both players now start on their side islands with the complete economy, the forest hair is harvestable, all three landmasses remain separate, and the map stays stable before advancing the candidate.
