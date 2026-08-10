# Static Validation Report

Date: 2026-08-10

This report covers the `v0.3.2` image-grid runtime-test candidate. Static checks validate the generated source contract. Only Age of Empires II: Definitive Edition can prove generation speed, object placement, pathing, AI behavior, transport behavior, runtime stability, terrain colors, and live minimap readability.

## Artifact Hashes

| Artifact | SHA-256 |
| --- | --- |
| `The Lord.rms` | `42089bd1fabf3c839f39ed7a002325e3396763a9ae5471faaa391f493a365186` |
| `tools/portrait-grid.txt` | `9cd13c8f967e05c1588e5c6792c12e75a292e5c13bcd35156d0bd49930d6d274` |
| `tools/generate-portrait.mjs` | `72d602ca6aef0a97990d02da2a161a695d7411464d20d517d0e684430626da70` |
| `tools/validate-rms.mjs` | `4108b06ec74f34ba6ea9c328f9ddb4d0e4c7504147beb35c8f202cbf65187c46` |
| `submission/layout-reference.svg` | `b38a7e91749c7839e74438629bf5a5fda04ce5c55d014625d09afb0c75274127` |
| `submission/layout-reference.png` | `dd9b12144d562522288d10b91150de4e73bc4767b590cdf043f5c78b956645db` |

## Passed Checks

### Generated Artifact Contract

Command:

```bash
node tools/generate-portrait.mjs --check
```

Result: pass.

- `The Lord.rms` and `submission/layout-reference.svg` exactly match the reviewed terrain grid and generator.
- The source grid contains exactly 101 rows and 101 columns.
- Exactly 5,591 non-water pixels become fixed zero-size lands using the `image-to-rms` per-tile principle.
- The RMS contains 5,608 authored lands: 2 assigned starts, 5,591 image tiles, and 15 deterministic central platforms.
- The two assigned player lands are the first lands in the script, before every neutral raster land, and neither carries a `land_id`.
- The generated portrait uses corrected minimap axes: horizontal `x + y`, vertical `y - x`.

### Map-Specific Contract Validator

Command:

```bash
node tools/validate-rms.mjs
```

Result: pass.

- Sections, braces, comments, conditional control flow, and the independent 50/50 player-side swap are valid.
- The grid contains exactly three disconnected components: one 3,981-tile portrait and two 805-tile home islands.
- Home-island pixels, ID-free assigned origins, starting units, and home resources are mirrored.
- The portrait occupies screen-space bounds `u=-32..32`, `v=-70..74`, keeping hair above the face and chin below it.
- Each player receives a Town Center, 9 villagers, 2 houses, a scout, a Transport Ship, standard opening food, 15 gold, 9 stone, 79 trees, and fish.
- The portrait contains 493 harvestable hair-forest tiles, 21 sparse mirrored beard-forest tiles, 28 neutral gold, 20 neutral stone, 12 neutral deer, and 5 relics.
- Every beard-forest tile stays in the lower beard, avoids water and resource platforms, and has an exact screen-space mirror.
- No hair-forest tile directly touches water; 34 dark shoreline tiles retain the hair silhouette and provide unloading access.
- Base water uses dockable terrain ID 1, hair and beard trees use forest terrain ID 19, and dark facial detail uses safe black-walkable terrain ID 129.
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
- RMS size: 39,951 lines, 618,166 bytes
- Packager gate: correctly rejects a release while the four authentic in-game screenshots are missing

## Runtime Status

The live `v0.3.0` test confirmed that the exact raster generates and that the upright face is recognizable, but player starts resolved onto the portrait, the side islands were undersized and empty, and tree objects placed on black terrain did not create usable central wood. The live `v0.3.1` test confirmed that the enlarged 805-tile islands and 493-tile forest hair generate correctly, and that the hair is harvestable. Players and their home economies still resolved onto the portrait.

The remaining cause was the `land_id` on each assigned home land. Definitive Edition disables `set_place_for_every_player` for player lands carrying an ID, so every starting object block was detached from the two intended origins. `v0.3.2` removes the IDs only from those two player lands; neutral treasure lands keep their IDs for deterministic placement. The validator now rejects any assigned player land containing `land_id`.

Runtime validation has not yet been performed on `v0.3.2`. Treat it as a diagnostic candidate, not a final competition release. Test 1v1, Tiny, Standard resources, an active AI opponent, and All Visible reveal. Confirm both players now start on their side islands with the complete economy, the sparse beard trees render and can be chopped, all three landmasses remain separate, and the map stays stable before advancing the candidate.
