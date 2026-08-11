#!/usr/bin/env node

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const rmsPath = resolve(root, "The Lord.rms");
const gridPath = resolve(here, "portrait-grid.txt");
const svgPath = resolve(root, "submission/layout-reference.svg");
const checkOnly = process.argv.includes("--check");

const gridSource = readFileSync(gridPath, "utf8");
const gridHash = createHash("sha256").update(gridSource).digest("hex");
assert.equal(
  gridHash,
  "9cd13c8f967e05c1588e5c6792c12e75a292e5c13bcd35156d0bd49930d6d274",
  "the reviewed portrait grid changed",
);

const grid = gridSource.trimEnd().split("\n");
assert.equal(grid.length, 101, "portrait grid must have exactly 101 rows");
for (const [index, row] of grid.entries()) {
  assert.equal(row.length, 101, `portrait grid row ${index} must have exactly 101 columns`);
  assert.match(row, /^[.ABGHKDMLW]+$/, `portrait grid row ${index} contains an unknown symbol`);
}

const palette = {
  A: { alias: "HOME_BEACH", id: 2, color: "#e8b478", label: "home beach" },
  B: { alias: "BEARD_FOREST", id: 19, color: "#157615", label: "sparse beard forest" },
  G: { alias: "HOME_GROUND", id: 0, color: "#339727", label: "home grass" },
  H: { alias: "HAIR_FOREST", id: 19, color: "#157615", label: "harvestable hair forest" },
  K: { alias: "BLACK_DETAIL", id: 129, color: "#1c1c1c", label: "hair outline and dark detail" },
  D: { alias: "FACE_SHADOW", id: 76, color: "#645441", label: "deep face shadow" },
  M: { alias: "FACE_MID", id: 41, color: "#c6844e", label: "mid face tone" },
  L: { alias: "FACE_LIGHT", id: 79, color: "#e8b478", label: "light face tone" },
  W: { alias: "FACE_WHITE", id: 35, color: "#98c0f0", label: "eye and tooth highlight" },
};

const expectedCounts = { ".": 4610, A: 240, B: 21, G: 1370, H: 493, K: 537, D: 796, M: 1078, L: 1040, W: 16 };
const counts = {};
for (const row of grid) {
  for (const symbol of row) counts[symbol] = (counts[symbol] ?? 0) + 1;
}
assert.deepEqual(counts, expectedCounts, "portrait terrain counts drifted");

const pixelTiles = [];
for (let x = 0; x <= 100; x += 1) {
  for (let y = 0; y <= 100; y += 1) {
    const symbol = grid[y][x];
    if (symbol !== ".") pixelTiles.push({ x, y, symbol });
  }
}
assert.equal(pixelTiles.length, 5591, "portrait and home-island tile count drifted");

function screenPoint(u, v) {
  assert.ok(Number.isInteger((u - v) / 2), `screen point ${u},${v} does not map to whole RMS coordinates`);
  const x = (100 + u - v) / 2;
  const y = (100 + u + v) / 2;
  assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, `screen point ${u},${v} is off-map`);
  return { x, y };
}

const platforms = [
  { id: "GOLD_UPPER_LEFT_ID", value: 201, type: "gold", u: -22, v: -18, terrain: "FACE_LIGHT", tiles: 49, base: 3 },
  { id: "GOLD_UPPER_RIGHT_ID", value: 202, type: "gold", u: 22, v: -18, terrain: "FACE_LIGHT", tiles: 49, base: 3 },
  { id: "GOLD_LOWER_LEFT_ID", value: 203, type: "gold", u: -20, v: 36, terrain: "FACE_LIGHT", tiles: 49, base: 3 },
  { id: "GOLD_LOWER_RIGHT_ID", value: 204, type: "gold", u: 20, v: 36, terrain: "FACE_LIGHT", tiles: 49, base: 3 },
  { id: "STONE_UPPER_LEFT_ID", value: 211, type: "stone", u: -30, v: 6, terrain: "FACE_MID", tiles: 36, base: 3 },
  { id: "STONE_UPPER_RIGHT_ID", value: 212, type: "stone", u: 30, v: 6, terrain: "FACE_MID", tiles: 36, base: 3 },
  { id: "STONE_LOWER_LEFT_ID", value: 213, type: "stone", u: -10, v: 52, terrain: "FACE_MID", tiles: 36, base: 3 },
  { id: "STONE_LOWER_RIGHT_ID", value: 214, type: "stone", u: 10, v: 52, terrain: "FACE_MID", tiles: 36, base: 3 },
  { id: "HUNT_LEFT_ID", value: 231, type: "hunt", u: -14, v: 20, terrain: "FACE_LIGHT", tiles: 36, base: 3 },
  { id: "HUNT_RIGHT_ID", value: 232, type: "hunt", u: 14, v: 20, terrain: "FACE_LIGHT", tiles: 36, base: 3 },
  { id: "RELIC_LEFT_OUTER_ID", value: 241, type: "relic", u: -26, v: -46, terrain: "BLACK_DETAIL", tiles: 0, base: 1 },
  { id: "RELIC_LEFT_INNER_ID", value: 242, type: "relic", u: -12, v: -56, terrain: "BLACK_DETAIL", tiles: 0, base: 1 },
  { id: "RELIC_CENTER_ID", value: 243, type: "relic", u: 0, v: -62, terrain: "BLACK_DETAIL", tiles: 0, base: 1 },
  { id: "RELIC_RIGHT_INNER_ID", value: 244, type: "relic", u: 12, v: -56, terrain: "BLACK_DETAIL", tiles: 0, base: 1 },
  { id: "RELIC_RIGHT_OUTER_ID", value: 245, type: "relic", u: 26, v: -46, terrain: "BLACK_DETAIL", tiles: 0, base: 1 },
].map((platform) => ({ ...platform, ...screenPoint(platform.u, platform.v) }));

const dockBanks = [
  {
    id: "LEFT_DOCK_BANK_ID",
    value: 301,
    terrain: "HOME_BEACH",
    zone: "DOCK_BANK_ZONE",
    x: 22,
    y: 26,
    xMin: 20,
    xMax: 23,
    yMin: 23,
    yMax: 29,
  },
  {
    id: "RIGHT_DOCK_BANK_ID",
    value: 302,
    terrain: "HOME_BEACH",
    zone: "DOCK_BANK_ZONE",
    x: 78,
    y: 74,
    xMin: 77,
    xMax: 80,
    yMin: 71,
    yMax: 77,
  },
];

const fishSlots = [
  {
    id: "LEFT_SHORE_COVE_ID",
    value: 311,
    fish: "SHORE_FISH",
    x: 27,
    y: 26,
    xMin: 24,
    xMax: 30,
    yMin: 23,
    yMax: 29,
    carvesHome: true,
  },
  {
    id: "RIGHT_SHORE_COVE_ID",
    value: 312,
    fish: "SHORE_FISH",
    x: 73,
    y: 74,
    xMin: 70,
    xMax: 76,
    yMin: 71,
    yMax: 77,
    carvesHome: true,
  },
  {
    id: "LEFT_SHORE_OUTER_ID",
    value: 313,
    fish: "SHORE_FISH",
    x: 19,
    y: 33,
    xMin: 17,
    xMax: 21,
    yMin: 31,
    yMax: 35,
  },
  {
    id: "RIGHT_SHORE_OUTER_ID",
    value: 314,
    fish: "SHORE_FISH",
    x: 81,
    y: 67,
    xMin: 79,
    xMax: 83,
    yMin: 65,
    yMax: 69,
  },
  {
    id: "LEFT_DEEP_A_ID",
    value: 321,
    fish: "HARBOR_FISH",
    x: 35,
    y: 24,
    xMin: 32,
    xMax: 38,
    yMin: 21,
    yMax: 27,
  },
  {
    id: "RIGHT_DEEP_A_ID",
    value: 324,
    fish: "HARBOR_FISH",
    x: 65,
    y: 76,
    xMin: 62,
    xMax: 68,
    yMin: 73,
    yMax: 79,
  },
  {
    id: "LEFT_DEEP_B_ID",
    value: 322,
    fish: "HARBOR_FISH",
    x: 26,
    y: 35,
    xMin: 23,
    xMax: 29,
    yMin: 32,
    yMax: 38,
  },
  {
    id: "RIGHT_DEEP_B_ID",
    value: 325,
    fish: "HARBOR_FISH",
    x: 74,
    y: 65,
    xMin: 71,
    xMax: 77,
    yMin: 62,
    yMax: 68,
  },
  {
    id: "LEFT_DEEP_C_ID",
    value: 323,
    fish: "HARBOR_FISH",
    x: 33,
    y: 30,
    xMin: 31,
    xMax: 35,
    yMin: 28,
    yMax: 32,
  },
  {
    id: "RIGHT_DEEP_C_ID",
    value: 326,
    fish: "HARBOR_FISH",
    x: 67,
    y: 70,
    xMin: 65,
    xMax: 69,
    yMin: 68,
    yMax: 72,
  },
  {
    id: "UPPER_OUTER_LEFT_DEEP_ID",
    value: 331,
    fish: "HARBOR_FISH",
    x: 40,
    y: 5,
    xMin: 38,
    xMax: 42,
    yMin: 3,
    yMax: 7,
  },
  {
    id: "LOWER_OUTER_RIGHT_DEEP_ID",
    value: 332,
    fish: "HARBOR_FISH",
    x: 60,
    y: 95,
    xMin: 58,
    xMax: 62,
    yMin: 93,
    yMax: 97,
  },
  {
    id: "UPPER_LEFT_DEEP_ID",
    value: 333,
    fish: "HARBOR_FISH",
    x: 50,
    y: 5,
    xMin: 48,
    xMax: 52,
    yMin: 3,
    yMax: 7,
  },
  {
    id: "LOWER_RIGHT_DEEP_ID",
    value: 334,
    fish: "HARBOR_FISH",
    x: 50,
    y: 95,
    xMin: 48,
    xMax: 52,
    yMin: 93,
    yMax: 97,
  },
  {
    id: "UPPER_INNER_LEFT_DEEP_ID",
    value: 335,
    fish: "HARBOR_FISH",
    x: 60,
    y: 5,
    xMin: 58,
    xMax: 62,
    yMin: 3,
    yMax: 7,
  },
  {
    id: "LOWER_INNER_RIGHT_DEEP_ID",
    value: 336,
    fish: "HARBOR_FISH",
    x: 40,
    y: 95,
    xMin: 38,
    xMax: 42,
    yMin: 93,
    yMax: 97,
  },
  {
    id: "UPPER_CENTER_DEEP_ID",
    value: 337,
    fish: "HARBOR_FISH",
    x: 91,
    y: 9,
    xMin: 89,
    xMax: 93,
    yMin: 7,
    yMax: 11,
  },
  {
    id: "LOWER_CENTER_DEEP_ID",
    value: 338,
    fish: "HARBOR_FISH",
    x: 9,
    y: 91,
    xMin: 7,
    xMax: 11,
    yMin: 89,
    yMax: 93,
  },
  {
    id: "UPPER_INNER_RIGHT_DEEP_ID",
    value: 339,
    fish: "HARBOR_FISH",
    x: 95,
    y: 40,
    xMin: 93,
    xMax: 97,
    yMin: 38,
    yMax: 42,
  },
  {
    id: "LOWER_INNER_LEFT_DEEP_ID",
    value: 340,
    fish: "HARBOR_FISH",
    x: 5,
    y: 60,
    xMin: 3,
    xMax: 7,
    yMin: 58,
    yMax: 62,
  },
  {
    id: "UPPER_RIGHT_DEEP_ID",
    value: 341,
    fish: "HARBOR_FISH",
    x: 95,
    y: 50,
    xMin: 93,
    xMax: 97,
    yMin: 48,
    yMax: 52,
  },
  {
    id: "LOWER_LEFT_DEEP_ID",
    value: 342,
    fish: "HARBOR_FISH",
    x: 5,
    y: 50,
    xMin: 3,
    xMax: 7,
    yMin: 48,
    yMax: 52,
  },
  {
    id: "UPPER_OUTER_RIGHT_DEEP_ID",
    value: 343,
    fish: "HARBOR_FISH",
    x: 95,
    y: 60,
    xMin: 93,
    xMax: 97,
    yMin: 58,
    yMax: 62,
  },
  {
    id: "LOWER_OUTER_LEFT_DEEP_ID",
    value: 344,
    fish: "HARBOR_FISH",
    x: 5,
    y: 40,
    xMin: 3,
    xMax: 7,
    yMin: 38,
    yMax: 42,
  },
].map((slot) => ({ ...slot, terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE" }));

function mirroredRectangle(rectangle) {
  return {
    x: 100 - rectangle.x,
    y: 100 - rectangle.y,
    xMin: 100 - rectangle.xMax,
    xMax: 100 - rectangle.xMin,
    yMin: 100 - rectangle.yMax,
    yMax: 100 - rectangle.yMin,
  };
}

function rectangleGeometry(rectangle) {
  const { x, y, xMin, xMax, yMin, yMax } = rectangle;
  return { x, y, xMin, xMax, yMin, yMax };
}

assert.deepEqual(rectangleGeometry(dockBanks[1]), mirroredRectangle(dockBanks[0]));
for (let index = 0; index < fishSlots.length; index += 2) {
  assert.deepEqual(
    rectangleGeometry(fishSlots[index + 1]),
    mirroredRectangle(fishSlots[index]),
    `${fishSlots[index].id} lacks an exact screen-space mirror`,
  );
}

for (let first = 0; first < fishSlots.length; first += 1) {
  for (let second = first + 1; second < fishSlots.length; second += 1) {
    const a = fishSlots[first];
    const b = fishSlots[second];
    const overlap =
      a.xMin <= b.xMax &&
      b.xMin <= a.xMax &&
      a.yMin <= b.yMax &&
      b.yMin <= a.yMax;
    assert.ok(!overlap, `${a.id} overlaps ${b.id}`);
  }
}

for (const rectangle of [...dockBanks, ...fishSlots]) {
  for (let y = rectangle.yMin; y <= rectangle.yMax; y += 1) {
    for (let x = rectangle.xMin; x <= rectangle.xMax; x += 1) {
      assert.ok(
        !"BHKDMLW".includes(grid[y][x]),
        `${rectangle.id} overlaps portrait tile ${x},${y}`,
      );
      if (!rectangle.carvesHome && rectangle.terrain === "WATER_RING") {
        assert.equal(grid[y][x], ".", `${rectangle.id} must remain entirely in open water`);
      }
    }
  }
}
for (const cove of fishSlots.filter(({ carvesHome }) => carvesHome)) {
  let carvedTiles = 0;
  for (let y = cove.yMin; y <= cove.yMax; y += 1) {
    for (let x = cove.xMin; x <= cove.xMax; x += 1) {
      if (grid[y][x] !== ".") carvedTiles += 1;
    }
  }
  assert.ok(carvedTiles > 0, `${cove.id} must cut an inset into its home island`);
}

function pixelLand(tile) {
  return `create_land {
    terrain_type ${palette[tile.symbol].alias}
    land_position ${tile.x} ${tile.y}
    base_size 1
    number_of_tiles 0
}`;
}

function homeLand(zone, x, y, playerOneOnLand) {
  return `create_land {
    terrain_type HOME_GROUND
    number_of_tiles 25
    base_size 3
    land_position ${x} ${y}
    left_border ${x - 3}
    right_border ${100 - (x + 3)}
    top_border ${y - 3}
    bottom_border ${100 - (y + 3)}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone ${zone}
    if PLAYER_ONE_LEFT
        assign_to_player ${playerOneOnLand ? 1 : 2}
    else
        assign_to_player ${playerOneOnLand ? 2 : 1}
    endif
}`;
}

function rectangleLand(rectangle) {
  return `create_land {
    terrain_type ${rectangle.terrain}
    land_percent 100
    base_size 1
    land_position ${rectangle.x} ${rectangle.y}
    left_border ${rectangle.xMin}
    right_border ${100 - rectangle.xMax}
    top_border ${rectangle.yMin}
    bottom_border ${100 - rectangle.yMax}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone ${rectangle.zone}
    land_id ${rectangle.id}
}`;
}

function fixedFishObject(slot) {
  return `create_object ${slot.fish} {
    number_of_objects 1
    number_of_groups 2
    group_placement_radius 1
    set_loose_grouping
    set_gaia_object_only
    place_on_specific_land_id ${slot.id}
    avoid_other_land_zones 0
    find_closest
    force_placement
    terrain_to_place_on WATER_RING
    temp_min_distance_group_placement 4
}`;
}

function platformLand(platform) {
  const radius = platform.base + 1;
  return `create_land {
    terrain_type ${platform.terrain}
    number_of_tiles ${platform.tiles}
    base_size ${platform.base}
    land_position ${platform.x} ${platform.y}
    left_border ${Math.max(0, platform.x - radius)}
    right_border ${Math.max(0, 100 - (platform.x + radius))}
    top_border ${Math.max(0, platform.y - radius)}
    bottom_border ${Math.max(0, 100 - (platform.y + radius))}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone CENTRAL_RESOURCE_ZONE
    land_id ${platform.id}
}`;
}

function centralResourceObject(platform) {
  const definitions = {
    gold: { object: "GOLD", count: 7, radius: 3, grouping: "set_tight_grouping" },
    stone: { object: "STONE", count: 5, radius: 2, grouping: "set_tight_grouping" },
    hunt: { object: "START_HUNTABLE", count: 6, radius: 4, grouping: "set_loose_grouping" },
  };
  const definition = definitions[platform.type];
  if (!definition) {
    return `create_object RELIC {
    number_of_objects 1
    set_gaia_object_only
    place_on_specific_land_id ${platform.id}
    force_placement
}`;
  }
  return `create_object ${definition.object} {
    number_of_objects ${definition.count}
    number_of_groups 1
    group_placement_radius ${definition.radius}
    ${definition.grouping}
    set_gaia_object_only
    place_on_specific_land_id ${platform.id}
    force_placement
}`;
}

const terrainConstants = Object.values(palette)
  .map(({ alias, id }) => `#const ${alias} ${id}`)
  .join("\n");
const platformConstants = platforms.map(({ id, value }) => `#const ${id} ${value}`).join("\n");
const dockAndFishConstants = [...dockBanks, ...fishSlots]
  .map(({ id, value }) => `#const ${id} ${value}`)
  .join("\n");
const pixelLands = pixelTiles.map(pixelLand).join("\n\n");
const dockBankLands = dockBanks.map(rectangleLand).join("\n\n");
const fishSlotLands = fishSlots.map(rectangleLand).join("\n\n");
const platformLands = platforms.map(platformLand).join("\n\n");
const fixedFishObjects = fishSlots.map(fixedFishObject).join("\n\n");
const centralObjects = platforms.map(centralResourceObject).join("\n\n");

const rms = `/* Compatibility: Age of Empires II: Definitive Edition */
/*
    The Lord v0.3.4
    The Garrison 2026 map competition runtime-test candidate.

    Geometry method:
      - the supplied portrait was reduced to a reviewed 101 x 101 terrain grid
      - every non-water image pixel becomes one fixed zero-size create_land
      - this follows the reliable per-tile principle used by Siege Engineers'
        image-to-rms project instead of using generated terrain connections

    Built-in minimap orientation:
      screen horizontal is proportional to x + y
      screen vertical is proportional to y - x
      portrait point (u,v) maps to x=(100+u-v)/2, y=(100+u+v)/2

    Competitive layout:
      - isolated 9-villager home islands at the left and right map vertices
      - one starting Transport Ship per player
      - a straight seven-tile beach bank and inset dock cove on each home
      - ten fish in five fixed parcels beside each home-to-center channel
      - 28 additional deep fish in 14 fixed upper/lower sea parcels
      - an upright central DauT portrait island reached only by water
      - 493 harvestable forest tiles form the interior of the hair while a
        dark shoreline outline preserves the portrait silhouette
      - 21 sparse, mirrored forest tiles add real trees inside the lower beard
      - 28 neutral gold, 20 neutral stone, 12 neutral deer, and five
        crown-shaped relic positions on the portrait
      - no elevation, triggers, XS, scripted income, capturable buildings,
        or unit/building attribute changes
*/

/* Terrain aliases. */
#const WATER_RING 1
${terrainConstants}

/* Object aliases. */
#const START_HERDABLE 594
#const START_LUREABLE 48
#const START_HUNTABLE 65
#const START_TREE 349
#const HARBOR_FISH 457
#const START_TRANSPORT 545

/* Player land zones. Player lands intentionally have no land_id because DE
   disables set_place_for_every_player on assigned lands carrying an ID. */
#const LEFT_HOME_ZONE 11
#const RIGHT_HOME_ZONE 12
#const CENTRAL_RESOURCE_ZONE 20
#const DOCK_BANK_ZONE 30
#const WATER_RESOURCE_ZONE 31

/* Straight dock banks and fixed mirrored fish parcels. */
${dockAndFishConstants}

/* Central resource and relic lands. */
${platformConstants}

/* Per-player actor areas. */
#const TC_AREA 10000
#const VILLAGER_AREA 10010

start_random
    percent_chance 50 #define PLAYER_ONE_LEFT
    percent_chance 50 #define PLAYER_TWO_LEFT
end_random


<PLAYER_SETUP>

direct_placement
behavior_version 2
override_map_size 120
ai_info_map_type RIVERS 0 0 0

effect_amount MOD_RESOURCE AMOUNT_STARTING_WOOD ATTR_ADD -30
effect_amount MOD_RESOURCE AMOUNT_STARTING_FOOD ATTR_ADD -100


<LAND_GENERATION>

base_terrain WATER_RING
enable_waves 0

/* Establish player origins before the thousands of neutral raster lands. */
${homeLand("LEFT_HOME_ZONE", 13, 13, true)}

${homeLand("RIGHT_HOME_ZONE", 87, 87, false)}

/* Exact per-tile image geometry generated from portrait-grid.txt. */
${pixelLands}

/* Late beach banks and water coves guarantee a straight dock frontage. */
${dockBankLands}

/* Reserved water parcels make all 48 fish deterministic and distributed. */
${fishSlotLands}

/* Fixed central platforms make every contested resource deterministic. */
${platformLands}


<ELEVATION_GENERATION>

/* Intentionally empty: elevation previously caused runtime instability. */


<TERRAIN_GENERATION>

/* The reviewed image grid already defines every terrain tile. */


<CONNECTION_GENERATION>

/* No land connection: both players must cross water to reach the portrait. */


<OBJECTS_GENERATION>

create_object TOWN_CENTER {
    set_place_for_every_player
    min_distance_to_players 0
    max_distance_to_players 0
    force_placement
    actor_area TC_AREA
    actor_area_radius 7
}

create_object START_TREE {
    number_of_objects 1
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 5
    max_distance_to_players 6
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
    actor_area VILLAGER_AREA
    actor_area_radius 4
}

create_object VILLAGER {
    number_of_objects 9
    set_place_for_every_player
    actor_area_to_place_in VILLAGER_AREA
    force_placement
}

create_object HOUSE {
    number_of_objects 2
    set_place_for_every_player
    min_distance_to_players 6
    max_distance_to_players 9
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 3
}

create_object SCOUT {
    number_of_objects 1
    set_place_for_every_player
    min_distance_to_players 5
    max_distance_to_players 8
    force_placement
    terrain_to_place_on HOME_GROUND
}

create_object START_TRANSPORT {
    number_of_objects 1
    set_place_for_every_player
    min_distance_to_players 14
    max_distance_to_players 20
    find_closest
    force_placement
    terrain_to_place_on WATER_RING
}

create_object START_HERDABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 3
    max_distance_to_players 6
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
}

create_object START_HERDABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 3
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 6
    max_distance_to_players 10
    force_placement
    terrain_to_place_on HOME_GROUND
    temp_min_distance_group_placement 4
}

create_object FORAGE {
    number_of_objects 6
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 5
    max_distance_to_players 9
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
}

create_object START_LUREABLE {
    number_of_objects 1
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 7
    max_distance_to_players 11
    force_placement
    terrain_to_place_on HOME_GROUND
    temp_min_distance_group_placement 4
}

create_object START_LUREABLE {
    number_of_objects 1
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 13
    force_placement
    terrain_to_place_on HOME_GROUND
    temp_min_distance_group_placement 5
}

create_object START_HUNTABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 3
    set_loose_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 7
    max_distance_to_players 12
    force_placement
    terrain_to_place_on HOME_GROUND
}

create_object GOLD {
    number_of_objects 7
    number_of_groups 1
    group_placement_radius 3
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 5
    max_distance_to_players 9
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
}

create_object GOLD {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 8
    max_distance_to_players 12
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 5
}

create_object GOLD {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 10
    max_distance_to_players 14
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 6
}

create_object STONE {
    number_of_objects 5
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 7
    max_distance_to_players 11
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
}

create_object STONE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 10
    max_distance_to_players 14
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 6
}

create_object START_TREE {
    number_of_objects 35
    number_of_groups 1
    group_placement_radius 5
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 6
    max_distance_to_players 10
    find_closest
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 5
}

create_object START_TREE {
    number_of_objects 35
    number_of_groups 1
    group_placement_radius 5
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 13
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 7
}

create_object START_TREE {
    number_of_objects 8
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 4
    max_distance_to_players 10
    force_placement
    terrain_to_place_on HOME_GROUND
    avoid_actor_area TC_AREA
    avoid_actor_area VILLAGER_AREA
    temp_min_distance_group_placement 1
}

/* Fixed mirrored fish parcels: 20 channel fish plus 28 around the portrait. */
${fixedFishObjects}

/* Deterministic neutral treasure on the central portrait island. */
${centralObjects}
`;

function svgForMap() {
  const mapLeft = 60;
  const mapTop = 110;
  const scaleX = 4.5;
  const scaleY = 2.25;
  const mapPoint = (x, y) => ({
    x: mapLeft + (x + y) * scaleX,
    y: mapTop + (y - x + 100) * scaleY,
  });
  const tilePolygons = pixelTiles
    .map((tile) => {
      const point = mapPoint(tile.x, tile.y);
      return `<polygon points="${point.x},${point.y - scaleY} ${point.x + scaleX},${point.y} ${point.x},${point.y + scaleY} ${point.x - scaleX},${point.y}" fill="${palette[tile.symbol].color}"/>`;
    })
    .join("\n    ");
  const rectanglePolygons = (rectangles, color) =>
    rectangles
      .flatMap((rectangle) => {
        const tiles = [];
        for (let y = rectangle.yMin; y <= rectangle.yMax; y += 1) {
          for (let x = rectangle.xMin; x <= rectangle.xMax; x += 1) tiles.push({ x, y });
        }
        return tiles;
      })
      .map(({ x, y }) => {
        const point = mapPoint(x, y);
        return `<polygon points="${point.x},${point.y - scaleY} ${point.x + scaleX},${point.y} ${point.x},${point.y + scaleY} ${point.x - scaleX},${point.y}" fill="${color}"/>`;
      })
      .join("\n    ");
  const dockBankPolygons = rectanglePolygons(dockBanks, palette.A.color);
  const fishSlotPolygons = rectanglePolygons(fishSlots, "#305db6");
  const markerColors = {
    gold: "#f1c232",
    stone: "#8d949a",
    hunt: "#a66e42",
    relic: "#ffffff",
  };
  const markers = platforms
    .map((platform) => {
      const point = mapPoint(platform.x, platform.y);
      const radius = platform.type === "relic" ? 5 : 7;
      return `<circle cx="${point.x}" cy="${point.y}" r="${radius}" fill="${markerColors[platform.type]}" stroke="#202725" stroke-width="2"/>`;
    })
    .join("\n    ");
  const leftHome = mapPoint(13, 13);
  const rightHome = mapPoint(87, 87);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" role="img" aria-labelledby="title description">
  <title id="title">The Lord v0.3.4 upright image-grid map reference</title>
  <desc id="description">An upright terrain portrait of smiling DauT between two isolated player islands, with central contested resources.</desc>
  <rect width="1600" height="900" fill="#edf0ef"/>
  <text x="60" y="58" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#202725">The Lord v0.3.4 | upright central treasure portrait</text>
  <text x="1540" y="58" text-anchor="end" font-family="Arial, sans-serif" font-size="16" fill="#59635f">DESIGN REFERENCE | NOT AN IN-GAME SCREENSHOT</text>
  <polygon points="${mapPoint(100, 0).x},${mapPoint(100, 0).y} ${mapPoint(100, 100).x},${mapPoint(100, 100).y} ${mapPoint(0, 100).x},${mapPoint(0, 100).y} ${mapPoint(0, 0).x},${mapPoint(0, 0).y}" fill="#305db6" stroke="#173f58" stroke-width="5"/>
  <g shape-rendering="crispEdges">
    ${tilePolygons}
    ${dockBankPolygons}
    ${fishSlotPolygons}
  </g>
  <g>
    ${markers}
    <circle cx="${leftHome.x}" cy="${leftHome.y}" r="14" fill="#2e6fcf" stroke="#ffffff" stroke-width="4"/>
    <circle cx="${rightHome.x}" cy="${rightHome.y}" r="14" fill="#ca403a" stroke="#ffffff" stroke-width="4"/>
  </g>
  <rect x="1005" y="95" width="535" height="730" fill="#ffffff" stroke="#ccd2cf" stroke-width="2"/>
  <g font-family="Arial, sans-serif" fill="#26302c">
    <text x="1045" y="150" font-size="18" font-weight="700" fill="#9b5e36">IMAGE-TO-RMS TILE PRINCIPLE</text>
    <text x="1045" y="202" font-size="32" font-weight="700">Recognizable geometry</text>
    <text x="1045" y="240" font-size="18" fill="#5b6661">5,591 exact raster tiles | no terrain connections</text>
    <line x1="1045" y1="272" x2="1500" y2="272" stroke="#d1d6d3" stroke-width="2"/>
    <text x="1045" y="320" font-size="21" font-weight="700">Corrected orientation</text>
    <text x="1045" y="358" font-size="18">Screen horizontal = map x + y</text>
    <text x="1045" y="392" font-size="18">Screen vertical = map y - x</text>
    <text x="1045" y="426" font-size="18">Result: upright on the built-in minimap</text>
    <line x1="1045" y1="465" x2="1500" y2="465" stroke="#d1d6d3" stroke-width="2"/>
    <text x="1045" y="513" font-size="21" font-weight="700">Competitive structure</text>
    <text x="1045" y="551" font-size="18">Two isolated, mirrored home islands</text>
    <text x="1045" y="585" font-size="18">48 fixed fish across channels and outer sea</text>
    <text x="1045" y="619" font-size="18">One starting Transport Ship per player</text>
    <text x="1045" y="653" font-size="18">Water control decides access to the treasure</text>
    <line x1="1045" y1="692" x2="1500" y2="692" stroke="#d1d6d3" stroke-width="2"/>
    <circle cx="1054" cy="733" r="7" fill="#f1c232"/><text x="1072" y="739" font-size="16">gold</text>
    <circle cx="1150" cy="733" r="7" fill="#8d949a"/><text x="1168" y="739" font-size="16">stone</text>
    <circle cx="1260" cy="733" r="7" fill="#157615"/><text x="1278" y="739" font-size="16">forest</text>
    <circle cx="1360" cy="733" r="7" fill="#a66e42"/><text x="1378" y="739" font-size="16">hunt</text>
    <circle cx="1450" cy="733" r="7" fill="#ffffff" stroke="#202725"/><text x="1468" y="739" font-size="16">relic</text>
    <text x="1045" y="785" font-size="15" fill="#68736e">Blue/red dots mark the player Town Center origins.</text>
  </g>
</svg>
`;
}

const svg = svgForMap();

if (checkOnly) {
  assert.equal(readFileSync(rmsPath, "utf8"), rms, "The Lord.rms is not the generated image-grid artifact");
  assert.equal(readFileSync(svgPath, "utf8"), svg, "layout-reference.svg is not the generated image-grid artifact");
  console.log(`Generated image-grid artifacts are current: ${pixelTiles.length} exact terrain tiles`);
} else {
  writeFileSync(rmsPath, rms);
  writeFileSync(svgPath, svg);
  console.log(`Generated The Lord.rms and layout-reference.svg from ${pixelTiles.length} exact terrain tiles`);
}
