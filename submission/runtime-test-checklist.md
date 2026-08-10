# Runtime Test Checklist

Static validators cannot reproduce the Definitive Edition map generator. Complete these checks in the current live game build before treating the map as submission-ready.

## First Runtime Pass

- [ ] Install `Daut.rms` in `resources\_common\random-map-scripts`.
- [ ] Start a 1v1 skirmish on Tiny with Standard resources, an active AI opponent, and All Visible reveal.
- [ ] Confirm both players spawn at opposite ears with a Town Center, 9 villagers, 2 houses, and 1 scout.
- [ ] Confirm the map remains stable for at least 15 minutes while both players move, gather, and build.
- [ ] Move units from both ears across both eyes, both cheeks, the nose, mouth, and chin.
- [ ] Confirm the dark eye, brow, moustache, and mouth tiles are walkable.
- [ ] Verify land units cannot cross the surrounding water without transport.
- [ ] Build a dock at each ear and circulate ships around the complete portrait.

## Built-In Minimap Pass

- [ ] Inspect the normal built-in AoE2 minimap; CaptureAge is not required.
- [ ] Confirm the head is upright and is not tilted 45 degrees in either direction.
- [ ] Confirm the short rounded hair cap and high temples are distinct from the forehead.
- [ ] Confirm two narrow eyes, dark brows, and the bright eye pixels remain visible.
- [ ] Confirm the nose is broad and centered.
- [ ] Confirm the moustache, narrow tooth line, lower lip, and raised smile remain separate shapes.
- [ ] Confirm the jaw narrows to a rounded chin instead of ending as a flat rectangle.
- [ ] Show an unlabeled minimap crop to at least two AoE2 viewers familiar with DauT and ask who it depicts. Both must identify DauT without being given candidate names.

## Competitive Seed Pass

- [ ] Generate at least 20 consecutive 1v1 seeds.
- [ ] Confirm every Town Center, villager, house, scout, food group, mine, tree group, fish group, and relic appears in every seed.
- [ ] Confirm neither start has a blocked Town Center exit or trapped resources.
- [ ] Confirm both players have practical and comparable access to the shared hair wood region.
- [ ] Confirm both ear coastlines permit a dock.
- [ ] Confirm the water ring remains connected for ships in every seed.
- [ ] Confirm five relics appear: left eye, right eye, nose, left smile corner, and right smile corner.
- [ ] Play at least one complete test game from each side.

## Submission Gate

- [ ] Repeat the stability pass under Normal fog of war.
- [ ] Capture the required minimap, full-map, start, and hybrid-route screenshots.
- [ ] Record the tested game build, seed count, and recognition-test result in `validation-report.md`.
- [ ] Run `node tools/generate-portrait.mjs --check` after the final edit.
- [ ] Run `node tools/validate-rms.mjs` after the final edit.
- [ ] Rebuild the submission ZIP with `tools/package-submission.sh`.
