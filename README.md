# Daut

`Daut` is an unconventional competitive 1v1 hybrid map for Age of Empires II: Definitive Edition. Its playable terrain forms an upright, smiling portrait of DauT on the built-in AoE2 minimap.

The current `v0.2.0` build replaces the original symbolic face with a 25 x 27 photo-derived terrain raster. It also compensates for AoE2's diamond minimap projection, so the head appears straight instead of rotated 45 degrees. This is a runtime-test candidate until its generated minimap has been checked in the live game.

## Download

Download [`Daut.rms`](./Daut.rms) and place it in:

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

## Portrait Construction

- A 25-column by 27-row terrain mosaic is sampled from the supplied frontal portrait and manually curated around the eyes, nose, moustache, teeth, smile, and jaw.
- Screen-space portrait pixels are mapped to RMS coordinates with `x = 50 + 1.5u + 2.8v` and `y = 50 - 1.5u + 2.8v`.
- That inverse projection maps portrait vertical to the map's northwest-southeast axis and portrait horizontal to its southwest-northeast axis.
- The coastline, hair coverage, and start clearings are mirrored for competitive fairness. Interior facial tones preserve useful asymmetry from the reference.
- The original photograph is not included in the repository.

Regenerate the RMS and SVG reference after editing the raster:

```bash
node tools/generate-portrait.mjs
```

## Competitive Layout

- Two projected ear starts that swap player colors independently
- 9 villagers, one Town Center, two houses, and one scout per player
- 8 sheep, 2 boar, 4 deer, and 6 berries per player
- 15 gold and 9 stone per player across home, secondary, and forward bands
- Two 60-tree hair groups, 8 emergency stragglers, and one villager-placement anchor per player
- 4 shore fish and 6 deep fish per player
- Dockable shallow water around the face, with decorative deep-water patches
- 5 fixed relics on the eyes, nose, and smile corners
- No elevation, triggers, XS, custom includes, scripted income, capturable buildings, or unit/building attribute changes

The open face supports direct land aggression. The hair is the shared high-value wood region, while the surrounding water enables docks, fishing, transport play, and naval counterattacks without making water mandatory.

## Validation

Run both generated-artifact and map-contract checks with:

```bash
node tools/generate-portrait.mjs --check
node tools/validate-rms.mjs
```

The validator reconstructs all portrait scanlines, verifies their inverse-isometric endpoints, checks the upright symmetric silhouette and identity landmarks, validates the 9-villager economy, and rejects the elevation and hazardous terrain choices that caused earlier runtime failures.

Static checks cannot reproduce the Definitive Edition map generator or prove that the minimap colors retain the intended likeness. The live-game checklist in [`submission/runtime-test-checklist.md`](submission/runtime-test-checklist.md) includes an unlabeled recognition test before this candidate can be called submission-ready.

## Submission Assets

- [`submission/discord-submission.txt`](submission/discord-submission.txt): compact competition post
- [`submission/layout-reference.png`](submission/layout-reference.png): generated design reference, not an in-game screenshot
- [`submission/runtime-test-checklist.md`](submission/runtime-test-checklist.md): runtime, recognition, and seed checks
- [`submission/screenshots/README.md`](submission/screenshots/README.md): required screenshot plan
- [`submission/validation-report.md`](submission/validation-report.md): recorded static checks

## Portrait Note

The terrain portrait is an original simplified fan tribute based on DauT's public appearance. It is not affiliated with or endorsed by DauT, Microsoft, World's Edge, or The Garrison.

## License

Released under the MIT License. Age of Empires II and related names are trademarks of their respective owners.
