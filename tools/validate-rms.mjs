#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const rmsPath = process.argv[2] ? resolve(process.cwd(), process.argv[2]) : resolve(root, "Daut.rms");
const generatorPath = resolve(here, "generate-portrait.mjs");
const source = readFileSync(rmsPath, "utf8");

if (rmsPath === resolve(root, "Daut.rms")) {
  const generated = spawnSync(process.execPath, [generatorPath, "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(
    generated.status,
    0,
    `generated artifacts are stale:\n${generated.stderr || generated.stdout}`,
  );
}

function stripComments(input) {
  let depth = 0;
  let output = "";

  for (let index = 0; index < input.length; index += 1) {
    const pair = input.slice(index, index + 2);
    if (pair === "/*") {
      depth += 1;
      output += "  ";
      index += 1;
    } else if (pair === "*/") {
      assert.ok(depth > 0, `stray comment terminator at offset ${index}`);
      depth -= 1;
      output += "  ";
      index += 1;
    } else {
      output += depth === 0 ? input[index] : input[index] === "\n" ? "\n" : " ";
    }
  }

  assert.equal(depth, 0, "unclosed block comment");
  return output;
}

function readBlock(text, open, label) {
  let depth = 1;
  let cursor = open + 1;

  while (cursor < text.length && depth > 0) {
    if (text[cursor] === "{") depth += 1;
    if (text[cursor] === "}") depth -= 1;
    cursor += 1;
  }

  assert.equal(depth, 0, `unclosed ${label} block`);
  return { body: text.slice(open + 1, cursor - 1), end: cursor };
}

function blocksFor(command, text, hasName = true) {
  const blocks = [];
  const pattern = hasName
    ? new RegExp(`\\b${command}\\s+([^\\s{}]+)\\s*\\{`, "g")
    : new RegExp(`\\b${command}\\s*\\{`, "g");
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const open = text.indexOf("{", match.index);
    const { body, end } = readBlock(text, open, `${command} ${match[1] ?? ""}`);
    blocks.push({ name: hasName ? match[1] : command, body });
    pattern.lastIndex = end;
  }

  return blocks;
}

function connectionBlocks(text) {
  const blocks = [];
  const pattern = /\bcreate_connect_land_zones\s+([^\s{}]+)\s+([^\s{}]+)\s*\{/g;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const open = text.indexOf("{", match.index);
    const { body, end } = readBlock(text, open, `connection ${match[1]} ${match[2]}`);
    blocks.push({ from: match[1], to: match[2], body });
    pattern.lastIndex = end;
  }

  return blocks;
}

function valuesFor(attribute, text) {
  return [...text.matchAll(new RegExp(`\\b${attribute}\\s+([^\\s{}]+)`, "g"))].map(
    (match) => match[1],
  );
}

function tuplesFor(attribute, text, width) {
  const captures = Array.from({ length: width }, () => "([^\\s{}]+)").join("\\s+");
  return [...text.matchAll(new RegExp(`\\b${attribute}\\s+${captures}`, "g"))].map((match) =>
    match.slice(1, width + 1),
  );
}

function valueFor(attribute, text) {
  return valuesFor(attribute, text)[0];
}

function pairFor(attribute, text) {
  const pair = tuplesFor(attribute, text, 2)[0];
  return pair?.map(Number);
}

function objectQuantity(block) {
  return (
    Number(valueFor("number_of_objects", block.body) ?? 1) *
    Number(valueFor("number_of_groups", block.body) ?? 1)
  );
}

function totalFor(name, blocks) {
  return blocks
    .filter((block) => block.name === name)
    .reduce((total, block) => total + objectQuantity(block), 0);
}

function extractPortraitRows(text) {
  const marker = "Photo-derived 25 x 27 portrait raster (periods are navigable water):";
  const start = text.indexOf(marker);
  assert.ok(start >= 0, "portrait raster marker is missing");
  const end = text.indexOf("Portrait traits encoded at spectator scale:", start);
  assert.ok(end > start, "portrait raster terminator is missing");
  return text
    .slice(start + marker.length, end)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

const code = stripComments(source);

assert.ok(!code.includes("//"), "RMS does not support // comments");
assert.ok(!code.includes("#include"), "custom includes do not transfer with the RMS");
assert.ok(!source.includes("\r"), "source must use LF line endings");

let braceDepth = 0;
for (const character of code) {
  braceDepth += character === "{" ? 1 : character === "}" ? -1 : 0;
  assert.ok(braceDepth >= 0, "closing brace appears before an opening brace");
}
assert.equal(braceDepth, 0, "unbalanced braces");

const controlStack = [];
for (const match of code.matchAll(/\b(start_random|end_random|if|elseif|else|endif)\b/g)) {
  const token = match[1];
  if (token === "start_random" || token === "if") {
    controlStack.push(token);
  } else if (token === "end_random") {
    assert.equal(controlStack.pop(), "start_random", "end_random closes the wrong construct");
  } else if (token === "endif") {
    assert.equal(controlStack.pop(), "if", "endif closes the wrong construct");
  } else {
    assert.equal(controlStack.at(-1), "if", `${token} appears outside an if block`);
  }
}
assert.deepEqual(controlStack, [], "unclosed conditional or random block");

assert.deepEqual(
  [...code.matchAll(/<([A-Z_]+)>/g)].map((match) => match[1]),
  [
    "PLAYER_SETUP",
    "LAND_GENERATION",
    "ELEVATION_GENERATION",
    "TERRAIN_GENERATION",
    "CONNECTION_GENERATION",
    "OBJECTS_GENERATION",
  ],
  "sections are missing or out of order",
);

assert.match(code, /\bdirect_placement\b/, "fixed projected starts require direct placement");
assert.match(code, /\bbehavior_version\s+2\b/, "behavior_version 2 is required");
assert.match(code, /\boverride_map_size\s+120\b/, "the portrait requires a 120-tile canvas");
assert.match(code, /\bai_info_map_type\s+RIVERS\s+0\s+0\s+0\b/, "AI must recognize the hybrid map");
assert.match(code, /\bbase_terrain\s+WATER_RING\b/, "dockable water must be the base terrain");
assert.ok(!/\bbase_elevation\b/.test(code), "authored elevation previously caused runtime instability");
assert.ok(!/\bcreate_elevation\b/.test(code), "elevation would distort the portrait and pathing");

const constants = new Map();
for (const match of code.matchAll(/#const\s+([A-Z0-9_]+)\s+(-?\d+)/g)) {
  assert.ok(!constants.has(match[1]), `duplicate custom constant ${match[1]}`);
  constants.set(match[1], Number(match[2]));
}

const expectedConstants = new Map([
  ["WATER_RING", 1],
  ["AUTO_BEACH", 2],
  ["DEEP_WATER_RING", 22],
  ["FACE_GROUND", 14],
  ["FACE_SHADOW", 6],
  ["FACE_LIGHT", 79],
  ["CHEEK_GROUND", 41],
  ["HAIR_FOREST", 19],
  ["BLACK_DETAIL", 129],
  ["WHITE_DETAIL", 35],
  ["LIP_GROUND", 25],
  ["STUBBLE_GROUND", 76],
  ["START_HERDABLE", 594],
  ["START_LUREABLE", 48],
  ["START_HUNTABLE", 65],
  ["START_TREE", 349],
  ["HARBOR_FISH", 457],
  ["LEFT_HOME_ID", 101],
  ["RIGHT_HOME_ID", 102],
  ["LEFT_EYE_ID", 201],
  ["RIGHT_EYE_ID", 202],
  ["NOSE_ID", 203],
  ["LEFT_SMILE_ID", 204],
  ["RIGHT_SMILE_ID", 205],
  ["LEFT_HOME_ZONE", 11],
  ["RIGHT_HOME_ZONE", 12],
  ["OBJECTIVE_ZONE", 20],
  ["TC_AREA", 10000],
  ["VILLAGER_AREA", 10010],
]);
for (const [name, value] of expectedConstants) {
  assert.equal(constants.get(name), value, `${name} must keep ID ${value}`);
}

for (const forbidden of [
  "effect_percent",
  "SET_ATTRIBUTE",
  "ADD_ATTRIBUTE",
  "GAIA_SET_ATTRIBUTE",
  "GAIA_ADD_ATTRIBUTE",
  "guard_state",
  "resource_delta",
  "set_building_capturable",
  "make_indestructible",
  "set_gaia_unconvertible",
  "create_trigger",
  "xsScriptCall",
  "create_object_group",
]) {
  assert.ok(!new RegExp(`\\b${forbidden}\\b`).test(code), `forbidden mechanic ${forbidden}`);
}

const terrainAliases = [
  "WATER_RING",
  "AUTO_BEACH",
  "DEEP_WATER_RING",
  "FACE_GROUND",
  "FACE_SHADOW",
  "FACE_LIGHT",
  "CHEEK_GROUND",
  "HAIR_FOREST",
  "BLACK_DETAIL",
  "WHITE_DETAIL",
  "LIP_GROUND",
  "STUBBLE_GROUND",
];
const terrainIds = terrainAliases.map((name) => constants.get(name));
assert.ok(!terrainIds.includes(45), "terrain 45 changes building damage");
assert.ok(!terrainIds.includes(47), "terrain 47 has known pathfinding defects");
assert.equal(constants.get("BLACK_DETAIL"), 129, "dark detail must use safe black-walkable terrain");
assert.equal(constants.get("WATER_RING"), 1, "the surrounding water must remain dockable");

const effects = [...code.matchAll(/\beffect_amount\s+([^\n]+)/g)].map((match) => match[1].trim());
assert.deepEqual(
  effects.sort(),
  [
    "MOD_RESOURCE AMOUNT_STARTING_FOOD ATTR_ADD -100",
    "MOD_RESOURCE AMOUNT_STARTING_WOOD ATTR_ADD -30",
  ].sort(),
  "only the 9-villager starting-resource adjustments are allowed",
);

const randomBlocks = [...code.matchAll(/\bstart_random\b([\s\S]*?)\bend_random\b/g)].map(
  (match) => match[1],
);
assert.equal(randomBlocks.length, 1, "only the independent player-side swap may be random");
assert.deepEqual(valuesFor("percent_chance", randomBlocks[0]), ["50", "50"]);

const rows = extractPortraitRows(source);
assert.equal(rows.length, 27, "portrait must contain exactly 27 screen-space rows");
for (const [index, row] of rows.entries()) {
  assert.equal(row.length, 25, `portrait row ${index} must contain exactly 25 columns`);
  assert.match(row, /^[.SDLCHKWRB]+$/, `portrait row ${index} contains an unknown tone`);
  for (let column = 0; column < row.length; column += 1) {
    assert.equal(
      row[column] === ".",
      row[row.length - 1 - column] === ".",
      `portrait coastline is asymmetric at row ${index}, column ${column}`,
    );
    if (row[column] === "H") {
      assert.equal(row[row.length - 1 - column], "H", `hair access is asymmetric at row ${index}`);
    }
  }
}

const minU = -12;
const minV = -14;
const pixel = (u, v) => rows[v - minV][u - minU];
assert.deepEqual(
  rows.slice(0, 5).map((row) => [...row].filter((value) => value === "H").length),
  [7, 13, 17, 19, 21],
  "short rounded hair cap drifted",
);
for (const v of [0, 1, 2]) {
  for (const u of [-10, -9, 9, 10]) {
    assert.equal(pixel(u, v), "S", `projected ear pad ${u},${v} must remain open face terrain`);
  }
}
assert.equal(rows[-minV].includes("KWB"), true, "left eye landmark is missing");
assert.equal(rows[-minV].includes("BWK"), true, "right eye landmark is missing");
assert.equal(pixel(0, 7), "W", "central tooth line is missing");
assert.equal(pixel(0, 8), "R", "central lower lip is missing");
assert.deepEqual(
  rows.slice(-3).map((row) => [...row].filter((value) => value !== ".").length),
  [17, 15, 11],
  "rounded jaw and chin silhouette drifted",
);

const rasterRuns = [];
for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
  const row = rows[rowIndex];
  let column = 0;
  while (column < row.length) {
    if (row[column] === ".") {
      column += 1;
      continue;
    }
    const start = column;
    const value = row[column];
    while (column + 1 < row.length && row[column + 1] === value) column += 1;
    rasterRuns.push({
      value,
      v: minV + rowIndex,
      fromU: minU + start,
      toU: minU + column,
    });
    column += 1;
  }
}
assert.equal(rasterRuns.length, 201, "photo-derived portrait run count drifted");

for (const [index] of rasterRuns.entries()) {
  const prefix = `RASTER_${String(index + 1).padStart(3, "0")}`;
  assert.equal(constants.get(`${prefix}_A_ZONE`), 1000 + index * 2, `${prefix}_A_ZONE drifted`);
  assert.equal(constants.get(`${prefix}_B_ZONE`), 1001 + index * 2, `${prefix}_B_ZONE drifted`);
}
assert.equal(
  [...constants.keys()].filter((name) => /^RASTER_\d{3}_[AB]_ZONE$/.test(name)).length,
  rasterRuns.length * 2,
  "unexpected generated raster zone constant",
);

const projectedPoint = (u, v) => [
  Math.round(50 + 1.5 * u + 2.8 * v),
  Math.round(50 - 1.5 * u + 2.8 * v),
];
const paletteAliases = new Map([
  ["S", "FACE_GROUND"],
  ["D", "FACE_SHADOW"],
  ["L", "FACE_LIGHT"],
  ["C", "CHEEK_GROUND"],
  ["H", "HAIR_FOREST"],
  ["K", "BLACK_DETAIL"],
  ["W", "WHITE_DETAIL"],
  ["R", "LIP_GROUND"],
  ["B", "STUBBLE_GROUND"],
]);

const lands = blocksFor("create_land", code, false);
assert.equal(lands.length, rasterRuns.length * 2 + 7, "generated portrait land count drifted");
for (const land of lands) {
  const position = pairFor("land_position", land.body);
  assert.ok(position, "every portrait land requires a fixed position");
  const [x, y] = position;
  assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, `land ${x},${y} projects off-map`);
  const left = Number(valueFor("left_border", land.body));
  const right = Number(valueFor("right_border", land.body));
  const top = Number(valueFor("top_border", land.body));
  const bottom = Number(valueFor("bottom_border", land.body));
  assert.ok(x >= left && x <= 100 - right, `land ${x},${y} exceeds horizontal bounds`);
  assert.ok(y >= top && y <= 100 - bottom, `land ${x},${y} exceeds vertical bounds`);
  assert.equal(valueFor("border_fuzziness", land.body), "100", `land ${x},${y} may not drift`);
  assert.equal(valueFor("clumping_factor", land.body), "100", `land ${x},${y} must stay compact`);
  assert.equal(
    valueFor("other_zone_avoidance_distance", land.body),
    "0",
    `land ${x},${y} must permit adjacent raster anchors`,
  );
}

const assignedLands = lands.filter((land) => /\bassign_to_player\b/.test(land.body));
assert.equal(assignedLands.length, 2, "only the projected ears may set player origins");
assert.deepEqual(
  assignedLands.map((land) => pairFor("land_position", land.body)),
  [
    [38, 68],
    [68, 38],
  ],
  "ear starts must be an x/y-swapped pair in map space",
);
assert.deepEqual(
  assignedLands.map((land) => valueFor("land_id", land.body)),
  ["LEFT_HOME_ID", "RIGHT_HOME_ID"],
);
for (const land of assignedLands) {
  assert.equal(valueFor("terrain_type", land.body), "FACE_GROUND");
  assert.equal(valueFor("number_of_tiles", land.body), "9");
  assert.equal(valueFor("base_size", land.body), "2");
  assert.deepEqual(valuesFor("assign_to_player", land.body).sort(), ["1", "2"]);
}

const rasterLands = lands.filter((land) => /^RASTER_/.test(valueFor("zone", land.body) ?? ""));
assert.equal(rasterLands.length, rasterRuns.length * 2, "each run requires two fixed anchors");
const rasterLandByZone = new Map();
for (const land of rasterLands) {
  const zone = valueFor("zone", land.body);
  assert.ok(!rasterLandByZone.has(zone), `duplicate raster anchor zone ${zone}`);
  rasterLandByZone.set(zone, land);
  assert.equal(valueFor("number_of_tiles", land.body), "4");
  assert.equal(valueFor("base_size", land.body), "1");
  assert.ok(paletteAliases.has([...paletteAliases].find(([, alias]) => alias === valueFor("terrain_type", land.body))?.[0]));
}

for (const [index, run] of rasterRuns.entries()) {
  const prefix = `RASTER_${String(index + 1).padStart(3, "0")}`;
  const expectedTerrain = paletteAliases.get(run.value);
  for (const [endpoint, u] of [
    ["A", run.fromU - 0.45],
    ["B", run.toU + 0.45],
  ]) {
    const land = rasterLandByZone.get(`${prefix}_${endpoint}_ZONE`);
    assert.ok(land, `${prefix}_${endpoint}_ZONE anchor is missing`);
    assert.equal(valueFor("terrain_type", land.body), expectedTerrain, `${prefix} tone drifted`);
    assert.deepEqual(
      pairFor("land_position", land.body),
      projectedPoint(u, run.v),
      `${prefix}_${endpoint} no longer follows the inverse isometric projection`,
    );
  }
}

const objectiveExpectations = new Map([
  ["LEFT_EYE_ID", { terrain: "WHITE_DETAIL", position: [43, 58] }],
  ["RIGHT_EYE_ID", { terrain: "WHITE_DETAIL", position: [58, 43] }],
  ["NOSE_ID", { terrain: "FACE_SHADOW", position: [61, 61] }],
  ["LEFT_SMILE_ID", { terrain: "BLACK_DETAIL", position: [62, 77] }],
  ["RIGHT_SMILE_ID", { terrain: "BLACK_DETAIL", position: [77, 62] }],
]);
for (const [id, expected] of objectiveExpectations) {
  const matches = lands.filter((land) => valueFor("land_id", land.body) === id);
  assert.equal(matches.length, 1, `${id} must identify exactly one objective land`);
  assert.equal(valueFor("terrain_type", matches[0].body), expected.terrain, `${id} tone drifted`);
  assert.deepEqual(pairFor("land_position", matches[0].body), expected.position, `${id} moved`);
  assert.equal(valueFor("zone", matches[0].body), "OBJECTIVE_ZONE");
}

const connections = connectionBlocks(code);
assert.equal(connections.length, rasterRuns.length, "each portrait run requires one scanline");
const connectionTerrains = ["WATER_RING", "DEEP_WATER_RING", "AUTO_BEACH", ...paletteAliases.values()];
for (const [index, connection] of connections.entries()) {
  const prefix = `RASTER_${String(index + 1).padStart(3, "0")}`;
  assert.equal(connection.from, `${prefix}_A_ZONE`, `${prefix} start zone drifted`);
  assert.equal(connection.to, `${prefix}_B_ZONE`, `${prefix} end zone drifted`);
  const expectedTarget = paletteAliases.get(rasterRuns[index].value);
  const replacements = tuplesFor("replace_terrain", connection.body, 2);
  assert.equal(replacements.length, connectionTerrains.length - 1, `${prefix} replacement set drifted`);
  assert.deepEqual(
    new Set(replacements.map(([, target]) => target)),
    new Set([expectedTarget]),
    `${prefix} paints the wrong terrain`,
  );
  assert.deepEqual(
    new Set(replacements.map(([from]) => from)),
    new Set(connectionTerrains.filter((terrain) => terrain !== expectedTarget)),
    `${prefix} cannot repaint every source tone`,
  );
  assert.deepEqual(
    new Map(tuplesFor("terrain_cost", connection.body, 2)),
    new Map(connectionTerrains.map((terrain) => [terrain, "1"])),
    `${prefix} must take the direct equal-cost route`,
  );
  assert.deepEqual(
    new Map(tuplesFor("terrain_size", connection.body, 3).map(([terrain, width, variance]) => [terrain, `${width} ${variance}`])),
    new Map(connectionTerrains.map((terrain) => [terrain, "5 0"])),
    `${prefix} scanline width drifted`,
  );
}

const terrainBlocks = blocksFor("create_terrain", code);
assert.equal(terrainBlocks.length, 1, "only the deep-water texture may be random");
assert.equal(terrainBlocks[0].name, "DEEP_WATER_RING");
assert.equal(valueFor("base_terrain", terrainBlocks[0].body), "WATER_RING");
assert.equal(valueFor("land_percent", terrainBlocks[0].body), "42");
assert.equal(valueFor("number_of_clumps", terrainBlocks[0].body), "20");
assert.equal(valueFor("terrain_mask", terrainBlocks[0].body), "1");

const objects = blocksFor("create_object", code);
const perPlayer = objects.filter((block) => /\bset_place_for_every_player\b/.test(block.body));
const neutral = objects.filter((block) => !/\bset_place_for_every_player\b/.test(block.body));
for (const [name, expected] of [
  ["TOWN_CENTER", 1],
  ["VILLAGER", 9],
  ["HOUSE", 2],
  ["SCOUT", 1],
  ["START_HERDABLE", 8],
  ["START_LUREABLE", 2],
  ["START_HUNTABLE", 4],
  ["FORAGE", 6],
  ["GOLD", 15],
  ["STONE", 9],
  ["START_TREE", 129],
  ["SHORE_FISH", 4],
  ["HARBOR_FISH", 6],
]) {
  assert.equal(totalFor(name, perPlayer), expected, `${name} per-player total must be ${expected}`);
}
for (const block of perPlayer) {
  assert.match(block.body, /\bforce_placement\b/, `${block.name} player object must be mandatory`);
}

const villagers = perPlayer.filter((block) => block.name === "VILLAGER");
assert.equal(villagers.length, 1, "villagers must use one compact start block");
assert.equal(valueFor("actor_area_to_place_in", villagers[0].body), "VILLAGER_AREA");
const townCenters = perPlayer.filter((block) => block.name === "TOWN_CENTER");
assert.equal(townCenters.length, 1, "each player requires exactly one Town Center block");
assert.equal(valueFor("actor_area", townCenters[0].body), "TC_AREA");

const relics = neutral.filter((block) => block.name === "RELIC");
assert.equal(neutral.length, relics.length, "only the five portrait relics may be neutral objects");
assert.equal(totalFor("RELIC", relics), 5, "the portrait requires exactly five relics");
assert.deepEqual(
  relics.map((block) => valueFor("place_on_specific_land_id", block.body)),
  ["LEFT_EYE_ID", "RIGHT_EYE_ID", "NOSE_ID", "LEFT_SMILE_ID", "RIGHT_SMILE_ID"],
  "relics must stay on the eyes, nose, and smile corners",
);
for (const relic of relics) assert.match(relic.body, /\bforce_placement\b/);

console.log(`Daut validation passed: ${rmsPath}`);
console.log(`  portrait: 25 x 27 photo-derived raster, ${rasterRuns.length} inverse-projected scanlines`);
console.log("  orientation: upright built-in minimap projection with mirrored coastline and hair access");
console.log("  identity: short hair, eyes, moustache, tooth line, lip, rounded jaw, and chin retained");
console.log("  start: mirrored 9-villager ear positions with fixed 120 x 120 map size");
console.log("  economy: 15 gold, 9 stone, 8 sheep, 2 boar, 4 deer, and 129 trees per player");
console.log("  hybrid food: 4 shore fish and 6 deep fish per player on dockable water");
console.log("  objectives: 5 relics on the eyes, nose, and smile corners");
console.log("  elevation and prohibited gameplay modifications: absent");
