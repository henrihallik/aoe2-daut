# The Lord

`The Lord` is an unconventional competitive 1v1 island map for Age of Empires II: Definitive Edition. Two players begin on isolated islands at the left and right vertices of the built-in minimap. Between them is a large, upright terrain portrait of a smiling DauT containing the map's richest neutral resources and five relics.

The current `v0.3.4` build uses exact per-tile image geometry. Its 101 x 101 reviewed terrain grid produces a recognizable portrait without relying on terrain connections or elevation. Player-assigned lands are generated before the neutral portrait raster and intentionally have no `land_id`; Definitive Edition disables `set_place_for_every_player` on assigned lands carrying an ID. Version 0.3.4 retains the proven dock coves, expands the fixed fishery around the portrait, and protects a larger starting-villager clearing from every blocking home object.

## Download

Download [`The Lord.rms`](./The%20Lord.rms) and place it in:

```text
%USERPROFILE%\Games\Age of Empires 2 DE\<player-id>\resources\_common\random-map-scripts\
```

On GeForce NOW, use the same in-session profile path.

## Intended Settings

- Mode: 1v1 Random Map
- Map size: Tiny; the script enforces 120 x 120 tiles
- Resources: Standard
- Reveal map: Normal for play, All Visible for the first topology test
- Starting age: Dark Age
- Victory: Standard or Conquest

This competition design supports exactly two players.

## Geometry Method

The renderer follows the reliable per-tile principle demonstrated by [Siege Engineers' `image-to-rms`](https://github.com/SiegeEngineers/image-to-rms): each non-water pixel in a 101 x 101 image grid becomes one fixed `create_land` with `base_size 1` and `number_of_tiles 0`.

AoE2's built-in minimap projects map coordinates differently from a normal image:

```text
screen horizontal = map x + map y
screen vertical   = map y - map x
```

The portrait is prewarped around those axes before RMS generation. This makes the face upright instead of rotating it 45 degrees. The original photograph is not included; [`tools/portrait-grid.txt`](tools/portrait-grid.txt) contains only the derived terrain classifications.

Regenerate the RMS and SVG reference with:

```bash
node tools/generate-portrait.mjs
```

## Competitive Layout

- Two mirrored 805-tile home islands separated from the center by navigable water
- One straight 7-tile beach bank and inset dockable cove on each home island
- 9 villagers, one Town Center, two houses, one scout, and one Transport Ship per player
- 8 sheep, 2 boar, 4 deer, and 6 berries per player
- 15 gold, 9 stone, and 79 trees per player
- 10 fish across five fixed parcels beside each home-to-center channel
- 28 additional deep fish across 14 mirrored upper/lower sea parcels
- 48 fish total: 8 shore fish and 40 deep fish across 24 fixed parcels
- One isolated 3,981-tile central portrait island
- 493 harvestable forest tiles form the interior of the hair; a dark walkable outline preserves its minimap silhouette
- 21 sparse, mirrored forest tiles add real harvestable trees inside the lower beard without replacing its black mass
- 28 neutral gold, 20 neutral stone, and 12 neutral deer in mirrored central positions
- 5 fixed relics forming a crown across the portrait's hair
- No elevation, land connections, triggers, XS, scripted income, capturable buildings, or unit/building attribute changes

The home islands provide a stable opening but finite long-term resources. Each player receives an immediate transport, creating a choice between committing villagers to the central treasure, contesting the sea, or developing the home island first. Water control decides access to the strongest economy and enables raids against both shorelines.

## Validation

Run both generated-artifact and map-contract checks with:

```bash
node tools/generate-portrait.mjs --check
node tools/validate-rms.mjs
```

The validator reconstructs every grid coordinate, verifies the three disconnected landmasses, checks the corrected minimap axes, requires both ID-free assigned player lands to precede all neutral raster lands, validates the forest-hair boundary and central platforms, proves the straight mirrored dock coves and 24 fixed fish parcels, and requires every blocking home object to avoid the protected 9-villager clearing.

Static checks cannot reproduce the Definitive Edition map generator. Complete [`submission/runtime-test-checklist.md`](submission/runtime-test-checklist.md) before treating this candidate as submission-ready.

## Submission Assets

- [`submission/discord-submission.txt`](submission/discord-submission.txt): compact competition post
- [`submission/layout-reference.png`](submission/layout-reference.png): generated design reference, not an in-game screenshot
- [`submission/runtime-test-checklist.md`](submission/runtime-test-checklist.md): runtime, recognition, and seed checks
- [`submission/screenshots/README.md`](submission/screenshots/README.md): required screenshot plan
- [`submission/validation-report.md`](submission/validation-report.md): recorded static checks

## Portrait Note

The terrain portrait is an original simplified fan tribute based on DauT's public appearance. It is not affiliated with or endorsed by DauT, Microsoft, World's Edge, Siege Engineers, or The Garrison.

## License

Released under the MIT License. Age of Empires II and related names are trademarks of their respective owners.
