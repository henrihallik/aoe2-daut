# Runtime Test Checklist

Static validators cannot reproduce the Definitive Edition map generator. Complete these checks in the current live game build before treating the map as submission-ready.

## First Runtime Pass

- [ ] Install `The Lord.rms` in `resources\_common\random-map-scripts`.
- [ ] Start a 1v1 skirmish on Tiny with Standard resources, an active AI opponent, and All Visible reveal.
- [ ] Confirm the map generates without delay, warning, or crash.
- [ ] Confirm both players spawn on opposite corner islands with a Town Center, 9 villagers, 2 houses, 1 scout, and 1 Transport Ship.
- [ ] Confirm the left home, central portrait, and right home are three separate landmasses.
- [ ] Verify land units cannot walk between any two landmasses.
- [ ] Load villagers into both transports and land them successfully on the central portrait.
- [ ] Build a dock on the straight inset cove of both home islands and circulate ships around the portrait.
- [ ] Confirm the map remains stable for at least 15 minutes while both players move, gather, transport, and build.

## Built-In Minimap Pass

- [ ] Inspect the normal built-in AoE2 minimap; CaptureAge is not required.
- [ ] Confirm the face is upright with hair at the top and chin at the bottom.
- [ ] Confirm the short hair, forehead, two eyes, nose, moustache, teeth, smile, jaw, and chin remain distinct.
- [ ] Confirm the left and right player islands occupy the two horizontal minimap vertices.
- [ ] Confirm the home islands do not overlap the portrait.
- [ ] Show an unlabeled minimap crop to at least two AoE2 viewers familiar with DauT and ask who it depicts. Both must identify DauT without candidate names.

## Resource Pass

- [ ] Confirm every player receives 8 sheep, 2 boar, 4 deer, 6 berries, 15 gold, 9 stone, and both wood groups.
- [ ] Confirm each side's ten fish are spread across five distinct fixed parcels rather than clustered into one shoal.
- [ ] Confirm another 28 deep fish occupy 14 distinct mirrored parcels around the upper and lower sea, for 48 fish total.
- [ ] Confirm the central island contains four 7-tile gold piles and four 5-tile stone piles.
- [ ] Confirm the green interior of the hair is dense, contiguous, harvestable forest while its dark shoreline outline remains visible.
- [ ] Confirm sparse, mirrored trees appear inside the lower black beard and are harvestable without obscuring the beard shape.
- [ ] Confirm both 6-deer central herds appear.
- [ ] Confirm five relics form a crown across the upper hair region and can be reached after cutting into the forest.
- [ ] Confirm the central platforms remain reachable and no resource is trapped in water or an unintended terrain pocket.

## Competitive Seed Pass

- [ ] Generate at least 20 consecutive 1v1 seeds.
- [ ] Confirm every starting unit, home resource, central resource, fish group, and relic appears in every seed.
- [ ] Confirm neither Town Center has a blocked exit and all nine villagers can walk out of their protected clearing without chopping a tree.
- [ ] Confirm both Transport Ships spawn in navigable water close to their owner.
- [ ] Confirm both seven-tile beach banks permit docks and both inset coves remain navigable terrain-1 water.
- [ ] Confirm the sea remains fully connected in every seed.
- [ ] Play at least one complete test game from each side.

## Submission Gate

- [ ] Repeat the stability pass under Normal fog of war.
- [ ] Capture the required minimap, full-map, starting-island, and naval-route screenshots.
- [ ] Record the tested game build, seed count, and recognition-test result in `validation-report.md`.
- [ ] Run `node tools/generate-portrait.mjs --check` after the final edit.
- [ ] Run `node tools/validate-rms.mjs` after the final edit.
- [ ] Rebuild the submission ZIP with `tools/package-submission.sh`.
