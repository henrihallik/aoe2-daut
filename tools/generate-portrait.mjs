#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const rmsPath = resolve(root, "Daut.rms");
const svgPath = resolve(root, "submission/layout-reference.svg");
const checkOnly = process.argv.includes("--check");

const minU = -12;
const maxU = 12;
const minV = -14;
const maxV = 12;

const palette = {
  S: { alias: "FACE_GROUND", id: 14, color: "#dfa96a", label: "skin" },
  D: { alias: "FACE_SHADOW", id: 6, color: "#b77d50", label: "face shadow" },
  L: { alias: "FACE_LIGHT", id: 79, color: "#f0d09a", label: "highlight" },
  C: { alias: "CHEEK_GROUND", id: 41, color: "#d88f6d", label: "smile cheek" },
  H: { alias: "HAIR_FOREST", id: 19, color: "#294233", label: "hair woodline" },
  K: { alias: "BLACK_DETAIL", id: 129, color: "#202222", label: "dark detail" },
  W: { alias: "WHITE_DETAIL", id: 35, color: "#edf3f1", label: "eye and teeth" },
  R: { alias: "LIP_GROUND", id: 25, color: "#754b43", label: "lip" },
  B: { alias: "STUBBLE_GROUND", id: 76, color: "#655447", label: "stubble" },
};

const pixels = new Map();
const key = (u, v) => `${u},${v}`;
const getPixel = (u, v) => pixels.get(key(u, v)) ?? ".";

/*
 * This 25 x 27 tonal raster was sampled from the user-supplied portrait,
 * reduced to terrain-scale blocks, and curated only where AoE2's limited
 * minimap palette would otherwise erase a facial landmark.
 */
const portraitTemplate = [
  ".........HHHHHHH.........",
  "......HHHHHHHHHHHHH......",
  "....HHHHHHHHHHHHHHHHH....",
  "...HHHHHHHHHHHHHHHHHHH...",
  "..HHHHHHHHHHHHHHHHHHHHH..",
  "..HHHHSSSSSSSSSSSSSHHHH..",
  "..HKCSSSSSSSSSSSSSCDDKH..",
  "..HKCSSSSSSSSSSSSCDDDKH..",
  "..HKCSSSSSSSSSCCCCDDDKH..",
  "..HKCSSSSSSSSSSCCCCDKB...",
  "..HKCSSSSSSSSSSSCCDDKK...",
  "..HKCSSSSSSSSSSCCCDDKK...",
  "..HBCBBKKBCSSCDBKKBBBK...",
  "..HBCCDBBBDCCDBBDDBDDK...",
  "..HBSCDKWBBDCBKBWKBDDKC..",
  "..DBSCDBKBBCSBBDDDDDDKH..",
  "..CBSSCCCDCCSDDDDCCCDBC..",
  "..SDSSSSSSSSSDDCCCCCDBC..",
  "...CCSSSSSSKSKDCSCCCDDC..",
  "...CCSSSSCCCCBBBDCCDDDS..",
  "...CCCSKKKKKSKKKKKDBBDS..",
  "...CCCCKKKWWWWWKKKBBBD...",
  "...SCDDKKRRRRRKKKDBBDD...",
  "....CDDDDKKRRRKKDCBBB....",
  "....CBDDCCCCCCCDDBBBC....",
  ".....BDDCCCCCCCDDBBB.....",
  ".......BDDCCCCCDDB.......",
];

assert.equal(portraitTemplate.length, maxV - minV + 1);
for (const [rowIndex, row] of portraitTemplate.entries()) {
  assert.equal(row.length, maxU - minU + 1, `portrait row ${rowIndex} width drifted`);
  const v = minV + rowIndex;
  for (let column = 0; column < row.length; column += 1) {
    const value = row[column];
    if (value === ".") continue;
    assert.ok(palette[value], `unknown portrait value ${value}`);
    pixels.set(key(minU + column, v), value);
  }
}

/* Symmetric coastline and hair coverage keep routes and wood access fair. */
for (const [coordinate, value] of [...pixels]) {
  const [u, v] = coordinate.split(",").map(Number);
  const mirror = key(-u, v);
  if (!pixels.has(mirror)) pixels.set(mirror, value === "H" ? "H" : "S");
  if (value === "H") pixels.set(mirror, "H");
}

/* Equal open cheek pads guarantee build space around both projected ears. */
for (const v of [0, 1, 2]) {
  for (const u of [-10, -9, 9, 10]) pixels.set(key(u, v), "S");
}

function portraitRows() {
  const rows = [];
  for (let v = minV; v <= maxV; v += 1) {
    let row = "";
    for (let u = minU; u <= maxU; u += 1) row += getPixel(u, v);
    rows.push({ v, row });
  }
  return rows;
}

function projectedPoint(u, v) {
  return {
    x: Math.round(50 + 1.5 * u + 2.8 * v),
    y: Math.round(50 - 1.5 * u + 2.8 * v),
  };
}

function portraitRuns() {
  const runs = [];
  for (let v = minV; v <= maxV; v += 1) {
    let u = minU;
    while (u <= maxU) {
      const value = getPixel(u, v);
      if (value === ".") {
        u += 1;
        continue;
      }
      const start = u;
      while (u + 1 <= maxU && getPixel(u + 1, v) === value) u += 1;
      runs.push({ value, v, fromU: start, toU: u });
      u += 1;
    }
  }
  return runs;
}

const rows = portraitRows();
const runs = portraitRuns();

for (const [u, v] of [
  [-10, 1],
  [10, 1],
  [-5, 0],
  [5, 0],
  [0, 4],
  [-5, 7],
  [5, 7],
]) {
  const point = projectedPoint(u, v);
  assert.ok(point.x >= 6 && point.x <= 94 && point.y >= 6 && point.y <= 94, `${u},${v} projects off-map`);
}

const terrainAliases = Object.values(palette).map(({ alias }) => alias);
const connectionTerrains = ["WATER_RING", "DEEP_WATER_RING", "AUTO_BEACH", ...terrainAliases];

function anchorLand(run, endpoint, index) {
  const halfPixel = 0.45;
  const u = endpoint === "A" ? run.fromU - halfPixel : run.toU + halfPixel;
  const point = projectedPoint(u, run.v);
  const zone = `RASTER_${String(index + 1).padStart(3, "0")}_${endpoint}_ZONE`;
  const terrain = palette[run.value].alias;
  const left = Math.max(0, point.x - 1);
  const right = Math.max(0, 100 - (point.x + 1));
  const top = Math.max(0, point.y - 1);
  const bottom = Math.max(0, 100 - (point.y + 1));
  return `create_land {
    terrain_type ${terrain}
    number_of_tiles 4
    base_size 1
    land_position ${point.x} ${point.y}
    left_border ${left}
    right_border ${right}
    top_border ${top}
    bottom_border ${bottom}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone ${zone}
}`;
}

function rasterConnection(run, index) {
  const prefix = `RASTER_${String(index + 1).padStart(3, "0")}`;
  const target = palette[run.value].alias;
  const replacements = connectionTerrains
    .filter((terrain) => terrain !== target)
    .map((terrain) => `    replace_terrain ${terrain} ${target}`)
    .join("\n");
  const costs = connectionTerrains.map((terrain) => `    terrain_cost ${terrain} 1`).join("\n");
  const sizes = connectionTerrains.map((terrain) => `    terrain_size ${terrain} 5 0`).join("\n");
  return `/* Portrait row ${run.v >= 0 ? "+" : ""}${run.v}, columns ${run.fromU}..${run.toU}: ${palette[run.value].label}. */
create_connect_land_zones ${prefix}_A_ZONE ${prefix}_B_ZONE {
${replacements}
${costs}
${sizes}
}`;
}

function objectiveLand(name, id, value, u, v) {
  const point = projectedPoint(u, v);
  return `create_land {
    terrain_type ${palette[value].alias}
    number_of_tiles 4
    base_size 1
    land_position ${point.x} ${point.y}
    left_border ${Math.max(0, point.x - 1)}
    right_border ${Math.max(0, 100 - (point.x + 1))}
    top_border ${Math.max(0, point.y - 1)}
    bottom_border ${Math.max(0, 100 - (point.y + 1))}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone OBJECTIVE_ZONE
    land_id ${id}
}`;
}

const leftHome = projectedPoint(-10, 1);
const rightHome = projectedPoint(10, 1);

const zoneConstants = runs
  .flatMap((_, index) => {
    const prefix = `RASTER_${String(index + 1).padStart(3, "0")}`;
    return [
      `#const ${prefix}_A_ZONE ${1000 + index * 2}`,
      `#const ${prefix}_B_ZONE ${1001 + index * 2}`,
    ];
  })
  .join("\n");

const asciiPortrait = rows.map(({ row }) => `      ${row}`).join("\n");
const rasterLands = runs
  .flatMap((run, index) => [anchorLand(run, "A", index), anchorLand(run, "B", index)])
  .join("\n\n");
const rasterConnections = runs.map(rasterConnection).join("\n\n");

const rms = `/* Compatibility: Age of Empires II: Definitive Edition */
/*
    Daut v0.2.0
    The Garrison 2026 map competition runtime-test candidate.

    The built-in minimap uses an isometric diamond projection. This script
    rasterizes a portrait in screen coordinates, then applies the inverse
    projection x = 50 + 1.5u + 2.8v, y = 50 - 1.5u + 2.8v. The face therefore
    appears upright on the minimap instead of leaning 45 degrees left.

    Photo-derived 25 x 27 portrait raster (periods are navigable water):
${asciiPortrait}

    Portrait traits encoded at spectator scale:
      - short dark hair with high temples and a lower central hairline
      - broad forehead and rounded cheeks
      - thick arched brows and narrow smiling eyes
      - broad highlighted nose
      - distinct moustache, visible teeth, and upturned smile creases
      - short salt-and-pepper jaw stubble rather than a full beard

    Competitive layout:
      - 1v1 Tiny map, forced to 120 x 120 tiles
      - mirrored 9-villager starts at the projected ears
      - direct land combat across the face and dockable water around it
      - the hair is the main harvestable wood region
      - no triggers, XS, custom includes, scripted income, guardians,
        capturable buildings, or object-attribute changes
*/

/* Terrain aliases and their intended minimap tones. */
#const WATER_RING 1
#const AUTO_BEACH 2
#const DEEP_WATER_RING 22
${Object.values(palette).map(({ alias, id }) => `#const ${alias} ${id}`).join("\n")}

/* Object aliases. */
#const START_HERDABLE 594
#const START_LUREABLE 48
#const START_HUNTABLE 65
#const START_TREE 349
#const HARBOR_FISH 457

/* Player and objective identifiers. */
#const LEFT_HOME_ID 101
#const RIGHT_HOME_ID 102
#const LEFT_EYE_ID 201
#const RIGHT_EYE_ID 202
#const NOSE_ID 203
#const LEFT_SMILE_ID 204
#const RIGHT_SMILE_ID 205

#const LEFT_HOME_ZONE 11
#const RIGHT_HOME_ZONE 12
#const OBJECTIVE_ZONE 20

/* Generated raster endpoint zones. */
${zoneConstants}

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

/* Player origins are the projected left and right ears. */
create_land {
    terrain_type FACE_GROUND
    number_of_tiles 9
    base_size 2
    land_position ${leftHome.x} ${leftHome.y}
    left_border ${leftHome.x - 2}
    right_border ${100 - (leftHome.x + 2)}
    top_border ${leftHome.y - 2}
    bottom_border ${100 - (leftHome.y + 2)}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone LEFT_HOME_ZONE
    if PLAYER_ONE_LEFT
        assign_to_player 1
    else
        assign_to_player 2
    endif
    land_id LEFT_HOME_ID
}

create_land {
    terrain_type FACE_GROUND
    number_of_tiles 9
    base_size 2
    land_position ${rightHome.x} ${rightHome.y}
    left_border ${rightHome.x - 2}
    right_border ${100 - (rightHome.x + 2)}
    top_border ${rightHome.y - 2}
    bottom_border ${100 - (rightHome.y + 2)}
    border_fuzziness 100
    clumping_factor 100
    other_zone_avoidance_distance 0
    zone RIGHT_HOME_ZONE
    if PLAYER_ONE_LEFT
        assign_to_player 2
    else
        assign_to_player 1
    endif
    land_id RIGHT_HOME_ID
}

/* Two tiny anchors define every horizontal run in the portrait raster. */
${rasterLands}

/* Fixed relic anchors track the two eyes, nose, and smile corners. */
${objectiveLand("left eye", "LEFT_EYE_ID", "W", -5, 0)}

${objectiveLand("right eye", "RIGHT_EYE_ID", "W", 5, 0)}

${objectiveLand("nose", "NOSE_ID", "D", 0, 4)}

${objectiveLand("left smile", "LEFT_SMILE_ID", "K", -5, 7)}

${objectiveLand("right smile", "RIGHT_SMILE_ID", "K", 5, 7)}


<ELEVATION_GENERATION>

/* Intentionally flat: random or authored hills would distort the portrait. */


<TERRAIN_GENERATION>

/* Deeper patches add water texture; the outer water remains dockable. */
create_terrain DEEP_WATER_RING {
    base_terrain WATER_RING
    land_percent 42
    number_of_clumps 20
    clumping_factor 8
    spacing_to_other_terrain_types 2
    terrain_mask 1
}


<CONNECTION_GENERATION>

/* Generated scanlines paint the inverse-projected portrait. */
${rasterConnections}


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
    terrain_to_place_on FACE_GROUND
    actor_area VILLAGER_AREA
    actor_area_radius 2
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
    min_distance_to_players 7
    max_distance_to_players 11
    find_closest
    force_placement
    terrain_to_place_on FACE_GROUND
    avoid_actor_area TC_AREA
    temp_min_distance_group_placement 4
}

create_object SCOUT {
    number_of_objects 1
    set_place_for_every_player
    min_distance_to_players 7
    max_distance_to_players 11
    force_placement
    terrain_to_place_on FACE_GROUND
}

create_object START_HERDABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 4
    max_distance_to_players 8
    find_closest
    force_placement
    terrain_to_place_on FACE_GROUND
}

create_object START_HERDABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 3
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 13
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 4
}

create_object FORAGE {
    number_of_objects 6
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 15
    find_closest
    force_placement
    terrain_to_place_on FACE_GROUND
    avoid_actor_area TC_AREA
}

create_object START_LUREABLE {
    number_of_objects 1
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 12
    max_distance_to_players 18
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 4
}

create_object START_LUREABLE {
    number_of_objects 1
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 16
    max_distance_to_players 22
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 6
}

create_object START_HUNTABLE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 4
    set_loose_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 13
    max_distance_to_players 21
    force_placement
    terrain_to_place_on FACE_GROUND
}

create_object GOLD {
    number_of_objects 7
    number_of_groups 1
    group_placement_radius 3
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 16
    find_closest
    force_placement
    terrain_to_place_on FACE_GROUND
    avoid_actor_area TC_AREA
}

create_object STONE {
    number_of_objects 5
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 11
    max_distance_to_players 18
    force_placement
    terrain_to_place_on FACE_GROUND
    avoid_actor_area TC_AREA
}

create_object GOLD {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 22
    max_distance_to_players 33
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 8
}

create_object GOLD {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 34
    max_distance_to_players 47
    find_closest_to_map_center
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 10
}

create_object STONE {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 2
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 24
    max_distance_to_players 38
    force_placement
    terrain_to_place_on FACE_GROUND
    temp_min_distance_group_placement 9
}

/* The short hair is both portrait detail and the shared wood economy. */
create_object START_TREE {
    number_of_objects 60
    number_of_groups 1
    group_placement_radius 7
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 16
    max_distance_to_players 38
    find_closest
    force_placement
    terrain_to_place_on HAIR_FOREST
    temp_min_distance_group_placement 8
}

create_object START_TREE {
    number_of_objects 60
    number_of_groups 1
    group_placement_radius 7
    set_tight_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 22
    max_distance_to_players 48
    find_closest_to_map_center
    force_placement
    terrain_to_place_on HAIR_FOREST
    temp_min_distance_group_placement 10
}

create_object START_TREE {
    number_of_objects 8
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 5
    max_distance_to_players 10
    force_placement
    terrain_to_place_on FACE_GROUND
    avoid_actor_area TC_AREA
    temp_min_distance_group_placement 1
}

create_object SHORE_FISH {
    number_of_objects 4
    number_of_groups 1
    group_placement_radius 5
    set_loose_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 9
    max_distance_to_players 20
    min_distance_to_map_edge 4
    terrain_to_place_on WATER_RING
    temp_min_distance_group_placement 4
    force_placement
}

create_object HARBOR_FISH {
    number_of_objects 3
    number_of_groups 2
    group_placement_radius 6
    set_loose_grouping
    set_gaia_object_only
    set_place_for_every_player
    min_distance_to_players 15
    max_distance_to_players 35
    min_distance_to_map_edge 4
    terrain_to_place_on WATER_RING
    temp_min_distance_group_placement 7
    force_placement
}

${[
  "LEFT_EYE_ID",
  "RIGHT_EYE_ID",
  "NOSE_ID",
  "LEFT_SMILE_ID",
  "RIGHT_SMILE_ID",
]
  .map(
    (id) => `create_object RELIC {
    number_of_objects 1
    set_gaia_object_only
    place_on_specific_land_id ${id}
    force_placement
}`,
  )
  .join("\n\n")}
`;

function svgForPortrait() {
  const cell = 22;
  const portraitX = 235;
  const portraitY = 160;
  const portraitWidth = (maxU - minU + 1) * cell;
  const portraitHeight = (maxV - minV + 1) * cell;
  const pixelRects = rows
    .flatMap(({ v }) => {
      const output = [];
      for (let u = minU; u <= maxU; u += 1) {
        const value = getPixel(u, v);
        if (value === ".") continue;
        output.push(
          `<rect x="${portraitX + (u - minU) * cell}" y="${portraitY + (v - minV) * cell}" width="${cell + 0.5}" height="${cell + 0.5}" fill="${palette[value].color}"/>`,
        );
      }
      return output;
    })
    .join("\n    ");
  const leftEarX = portraitX + (-10 - minU) * cell + cell / 2;
  const rightEarX = portraitX + (10 - minU) * cell + cell / 2;
  const earY = portraitY + (1 - minV) * cell + cell / 2;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000" role="img" aria-labelledby="title description">
  <title id="title">Daut v0.2 upright minimap portrait reference</title>
  <desc id="description">A pixel-art terrain portrait of a smiling DauT, designed upright for the Age of Empires II isometric minimap.</desc>
  <rect width="1600" height="1000" fill="#edf0ef"/>
  <text x="70" y="58" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#202725">Daut | upright minimap portrait raster</text>
  <text x="1530" y="58" text-anchor="end" font-family="Arial, sans-serif" font-size="16" fill="#59635f">DESIGN REFERENCE | NOT AN IN-GAME SCREENSHOT</text>
  <polygon points="510,90 950,500 510,910 70,500" fill="#236f9e" stroke="#173f58" stroke-width="5"/>
  <g shape-rendering="crispEdges">
    ${pixelRects}
  </g>
  <circle cx="${leftEarX}" cy="${earY}" r="15" fill="#2e6fcf" stroke="#fff" stroke-width="4"/>
  <circle cx="${rightEarX}" cy="${earY}" r="15" fill="#ca403a" stroke="#fff" stroke-width="4"/>
  <rect x="1010" y="125" width="520" height="760" fill="#ffffff" stroke="#ccd2cf" stroke-width="2"/>
  <g font-family="Arial, sans-serif" fill="#26302c">
    <text x="1050" y="180" font-size="18" font-weight="700" fill="#9b5e36">PHOTO-DERIVED TERRAIN MOSAIC</text>
    <text x="1050" y="232" font-size="34" font-weight="700">Recognizable before labels</text>
    <text x="1050" y="270" font-size="18" fill="#5b6661">25 columns x 27 rows | inverse isometric projection</text>
    <line x1="1050" y1="302" x2="1490" y2="302" stroke="#d1d6d3" stroke-width="2"/>
    <text x="1050" y="350" font-size="21" font-weight="700">DauT traits encoded</text>
    <text x="1050" y="390" font-size="18">Short dark hair and high temples</text>
    <text x="1050" y="425" font-size="18">Broad forehead and rounded cheeks</text>
    <text x="1050" y="460" font-size="18">Heavy arched brows and narrow eyes</text>
    <text x="1050" y="495" font-size="18">Broad nose with a bright center ridge</text>
    <text x="1050" y="530" font-size="18">Moustache, tooth line, and raised smile</text>
    <text x="1050" y="565" font-size="18">Short jaw stubble, not a full beard</text>
    <line x1="1050" y1="605" x2="1490" y2="605" stroke="#d1d6d3" stroke-width="2"/>
    <text x="1050" y="653" font-size="21" font-weight="700">Projection correction</text>
    <text x="1050" y="692" font-size="18">Portrait vertical -> map NW-SE diagonal</text>
    <text x="1050" y="727" font-size="18">Portrait horizontal -> map SW-NE diagonal</text>
    <text x="1050" y="762" font-size="18">Result: upright on AoE2's diamond minimap</text>
    <line x1="1050" y1="800" x2="1490" y2="800" stroke="#d1d6d3" stroke-width="2"/>
    <text x="1050" y="842" font-size="16" fill="#68736e">Blue/red dots mark the projected ear starts.</text>
  </g>
</svg>
`;
}

const svg = svgForPortrait();

if (checkOnly) {
  assert.equal(readFileSync(rmsPath, "utf8"), rms, "Daut.rms is not the generated portrait artifact");
  assert.equal(readFileSync(svgPath, "utf8"), svg, "layout-reference.svg is not the generated portrait artifact");
  console.log(`Generated portrait artifacts are current: ${runs.length} raster runs`);
} else {
  writeFileSync(rmsPath, rms);
  writeFileSync(svgPath, svg);
  console.log(`Generated Daut.rms and layout-reference.svg from ${runs.length} raster runs`);
}

export { maxU, maxV, minU, minV, palette, portraitRows, portraitRuns, projectedPoint };
