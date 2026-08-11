#!/usr/bin/env node

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const rmsPath = process.argv[2] ? resolve(process.cwd(), process.argv[2]) : resolve(root, "The Lord.rms");
const generatorPath = resolve(here, "generate-portrait.mjs");
const gridPath = resolve(here, "portrait-grid.txt");
const source = readFileSync(rmsPath, "utf8");
const gridSource = readFileSync(gridPath, "utf8");
const grid = gridSource.trimEnd().split("\n");

if (rmsPath === resolve(root, "The Lord.rms")) {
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

assert.match(code, /\bdirect_placement\b/, "fixed corner starts require direct placement");
assert.match(code, /\bbehavior_version\s+2\b/, "behavior_version 2 is required");
assert.match(code, /\boverride_map_size\s+120\b/, "the image grid requires a 120-tile canvas");
assert.match(code, /\bai_info_map_type\s+RIVERS\s+0\s+0\s+0\b/, "AI must recognize the water map");
assert.match(code, /\bbase_terrain\s+WATER_RING\b/, "dockable water must be the base terrain");
assert.ok(!/\bbase_elevation\b/.test(code), "authored elevation is prohibited");
assert.ok(!/\bcreate_elevation\b/.test(code), "random elevation is prohibited");
assert.equal(blocksFor("create_connect_land_zones", code).length, 0, "image pixels may not use terrain connections");
assert.equal(blocksFor("create_terrain", code).length, 0, "random terrain would corrupt the portrait grid");

const constants = new Map();
for (const match of code.matchAll(/#const\s+([A-Z0-9_]+)\s+(-?\d+)/g)) {
  assert.ok(!constants.has(match[1]), `duplicate custom constant ${match[1]}`);
  constants.set(match[1], Number(match[2]));
}

const expectedConstants = new Map([
  ["WATER_RING", 1],
  ["HOME_BEACH", 2],
  ["HOME_GROUND", 0],
  ["BEARD_FOREST", 19],
  ["HAIR_FOREST", 19],
  ["BLACK_DETAIL", 129],
  ["FACE_SHADOW", 76],
  ["FACE_MID", 41],
  ["FACE_LIGHT", 79],
  ["FACE_WHITE", 35],
  ["START_HERDABLE", 594],
  ["START_LUREABLE", 48],
  ["START_HUNTABLE", 65],
  ["START_TREE", 349],
  ["HARBOR_FISH", 457],
  ["START_TRANSPORT", 545],
  ["LEFT_HOME_ZONE", 11],
  ["RIGHT_HOME_ZONE", 12],
  ["CENTRAL_RESOURCE_ZONE", 20],
  ["DOCK_BANK_ZONE", 30],
  ["WATER_RESOURCE_ZONE", 31],
  ["LEFT_DOCK_BANK_ID", 301],
  ["RIGHT_DOCK_BANK_ID", 302],
  ["LEFT_SHORE_COVE_ID", 311],
  ["RIGHT_SHORE_COVE_ID", 312],
  ["LEFT_SHORE_OUTER_ID", 313],
  ["RIGHT_SHORE_OUTER_ID", 314],
  ["LEFT_DEEP_A_ID", 321],
  ["LEFT_DEEP_B_ID", 322],
  ["LEFT_DEEP_C_ID", 323],
  ["RIGHT_DEEP_A_ID", 324],
  ["RIGHT_DEEP_B_ID", 325],
  ["RIGHT_DEEP_C_ID", 326],
  ["UPPER_OUTER_LEFT_DEEP_ID", 331],
  ["LOWER_OUTER_RIGHT_DEEP_ID", 332],
  ["UPPER_LEFT_DEEP_ID", 333],
  ["LOWER_RIGHT_DEEP_ID", 334],
  ["UPPER_INNER_LEFT_DEEP_ID", 335],
  ["LOWER_INNER_RIGHT_DEEP_ID", 336],
  ["UPPER_CENTER_DEEP_ID", 337],
  ["LOWER_CENTER_DEEP_ID", 338],
  ["UPPER_INNER_RIGHT_DEEP_ID", 339],
  ["LOWER_INNER_LEFT_DEEP_ID", 340],
  ["UPPER_RIGHT_DEEP_ID", 341],
  ["LOWER_LEFT_DEEP_ID", 342],
  ["UPPER_OUTER_RIGHT_DEEP_ID", 343],
  ["LOWER_OUTER_LEFT_DEEP_ID", 344],
  ["GOLD_UPPER_LEFT_ID", 201],
  ["GOLD_UPPER_RIGHT_ID", 202],
  ["GOLD_LOWER_LEFT_ID", 203],
  ["GOLD_LOWER_RIGHT_ID", 204],
  ["STONE_UPPER_LEFT_ID", 211],
  ["STONE_UPPER_RIGHT_ID", 212],
  ["STONE_LOWER_LEFT_ID", 213],
  ["STONE_LOWER_RIGHT_ID", 214],
  ["HUNT_LEFT_ID", 231],
  ["HUNT_RIGHT_ID", 232],
  ["RELIC_LEFT_OUTER_ID", 241],
  ["RELIC_LEFT_INNER_ID", 242],
  ["RELIC_CENTER_ID", 243],
  ["RELIC_RIGHT_INNER_ID", 244],
  ["RELIC_RIGHT_OUTER_ID", 245],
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

const terrainIds = [
  "WATER_RING",
  "HOME_BEACH",
  "HOME_GROUND",
  "BEARD_FOREST",
  "HAIR_FOREST",
  "BLACK_DETAIL",
  "FACE_SHADOW",
  "FACE_MID",
  "FACE_LIGHT",
  "FACE_WHITE",
].map((name) => constants.get(name));
assert.ok(!terrainIds.includes(45), "terrain 45 changes building damage");
assert.ok(!terrainIds.includes(47), "terrain 47 has known pathfinding defects");
assert.equal(constants.get("BEARD_FOREST"), 19, "beard trees must use proven harvestable forest terrain");
assert.equal(constants.get("HAIR_FOREST"), 19, "hair must use harvestable forest terrain");
assert.equal(constants.get("BLACK_DETAIL"), 129, "dark detail must use safe black-walkable terrain");
assert.equal(constants.get("WATER_RING"), 1, "the sea must remain dockable around both homes");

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

assert.equal(
  createHash("sha256").update(gridSource).digest("hex"),
  "9cd13c8f967e05c1588e5c6792c12e75a292e5c13bcd35156d0bd49930d6d274",
  "reviewed portrait grid hash drifted",
);
assert.equal(grid.length, 101, "portrait grid must have 101 rows");
const symbolToTerrain = new Map([
  ["A", "HOME_BEACH"],
  ["B", "BEARD_FOREST"],
  ["G", "HOME_GROUND"],
  ["H", "HAIR_FOREST"],
  ["K", "BLACK_DETAIL"],
  ["D", "FACE_SHADOW"],
  ["M", "FACE_MID"],
  ["L", "FACE_LIGHT"],
  ["W", "FACE_WHITE"],
]);
const expectedGridCounts = { ".": 4610, A: 240, B: 21, G: 1370, H: 493, K: 537, D: 796, M: 1078, L: 1040, W: 16 };
const gridCounts = {};
for (const [y, row] of grid.entries()) {
  assert.equal(row.length, 101, `portrait grid row ${y} width drifted`);
  assert.match(row, /^[.ABGHKDMLW]+$/);
  for (const symbol of row) gridCounts[symbol] = (gridCounts[symbol] ?? 0) + 1;
}
assert.deepEqual(gridCounts, expectedGridCounts, "portrait grid tone counts drifted");

const visited = new Set();
const components = [];
for (let y = 0; y <= 100; y += 1) {
  for (let x = 0; x <= 100; x += 1) {
    const start = `${x},${y}`;
    if (grid[y][x] === "." || visited.has(start)) continue;
    const queue = [[x, y]];
    visited.add(start);
    let size = 0;
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const [currentX, currentY] = queue[cursor];
      size += 1;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nextX = currentX + dx;
        const nextY = currentY + dy;
        const key = `${nextX},${nextY}`;
        if (
          nextX >= 0 &&
          nextY >= 0 &&
          nextX <= 100 &&
          nextY <= 100 &&
          grid[nextY][nextX] !== "." &&
          !visited.has(key)
        ) {
          visited.add(key);
          queue.push([nextX, nextY]);
        }
      }
    }
    components.push(size);
  }
}
assert.deepEqual(
  components.sort((a, b) => b - a),
  [3981, 805, 805],
  "the portrait and two home islands must remain three separate landmasses",
);

for (let y = 0; y <= 100; y += 1) {
  for (let x = 0; x <= 100; x += 1) {
    if (!"AG".includes(grid[y][x])) continue;
    assert.equal(grid[100 - x][100 - y], grid[y][x], `home pixel ${x},${y} lacks its screen mirror`);
  }
}

const faceCoordinates = [];
for (let y = 0; y <= 100; y += 1) {
  for (let x = 0; x <= 100; x += 1) {
    if ("BHKDMLW".includes(grid[y][x])) faceCoordinates.push({ u: x + y - 100, v: y - x });
  }
}
assert.deepEqual(
  [
    Math.min(...faceCoordinates.map(({ u }) => u)),
    Math.max(...faceCoordinates.map(({ u }) => u)),
    Math.min(...faceCoordinates.map(({ v }) => v)),
    Math.max(...faceCoordinates.map(({ v }) => v)),
  ],
  [-32, 32, -70, 74],
  "upright portrait screen-space bounds drifted",
);

let waterFacingHairOutline = 0;
const beardPlatformCenters = [
  [22, 58],
  [42, 78],
  [19, 71],
  [29, 81],
];
for (let y = 0; y <= 100; y += 1) {
  for (let x = 0; x <= 100; x += 1) {
    const symbol = grid[y][x];
    const neighbors = [
      grid[y - 1]?.[x],
      grid[y + 1]?.[x],
      grid[y]?.[x - 1],
      grid[y]?.[x + 1],
    ];
    if (symbol === "H") {
      assert.ok(y - x <= -30, `forest tile ${x},${y} escaped the upper hair region`);
      assert.ok(!neighbors.includes("."), `forest tile ${x},${y} must retain a walkable shoreline outline`);
    }
    if (symbol === "B") {
      assert.ok(y - x >= 50, `beard forest tile ${x},${y} escaped the lower beard`);
      assert.ok(!neighbors.includes("."), `beard forest tile ${x},${y} reached the shoreline`);
      assert.equal(grid[100 - x][100 - y], "B", `beard forest tile ${x},${y} lacks its screen mirror`);
      assert.ok(
        beardPlatformCenters.every(
          ([platformX, platformY]) => (x - platformX) ** 2 + (y - platformY) ** 2 > 7 ** 2,
        ),
        `beard forest tile ${x},${y} overlaps a central resource platform`,
      );
    }
    if (symbol === "K" && y - x <= -30 && neighbors.includes(".")) waterFacingHairOutline += 1;
  }
}
assert.equal(waterFacingHairOutline, 34, "the dark water-facing hair outline drifted");

const lands = blocksFor("create_land", code, false);
assert.equal(
  lands.length,
  5634,
  "image tiles, homes, dock banks, fish parcels, or central platforms are missing",
);
const pixelLands = lands.filter(
  (land) => !valueFor("land_id", land.body) && !/\bassign_to_player\b/.test(land.body),
);
assert.equal(pixelLands.length, 5591, "every non-water image pixel requires exactly one land");
const pixelLandByPosition = new Map();
for (const land of pixelLands) {
  const position = pairFor("land_position", land.body);
  assert.ok(position, "every image land requires a fixed position");
  const key = position.join(",");
  assert.ok(!pixelLandByPosition.has(key), `duplicate image tile ${key}`);
  pixelLandByPosition.set(key, land);
  assert.equal(valueFor("base_size", land.body), "1", `${key} base size drifted`);
  assert.equal(valueFor("number_of_tiles", land.body), "0", `${key} must use image-to-rms tile semantics`);
}
for (let y = 0; y <= 100; y += 1) {
  for (let x = 0; x <= 100; x += 1) {
    const symbol = grid[y][x];
    const land = pixelLandByPosition.get(`${x},${y}`);
    if (symbol === ".") {
      assert.equal(land, undefined, `water pixel ${x},${y} unexpectedly creates land`);
    } else {
      assert.ok(land, `image tile ${x},${y} is missing`);
      assert.equal(valueFor("terrain_type", land.body), symbolToTerrain.get(symbol), `${x},${y} tone drifted`);
    }
  }
}

const assignedLands = lands.filter((land) => /\bassign_to_player\b/.test(land.body));
assert.equal(assignedLands.length, 2, "only the two side islands may set player origins");
assert.deepEqual(
  assignedLands.map((land) => pairFor("land_position", land.body)),
  [
    [13, 13],
    [87, 87],
  ],
  "player origins must remain at the left and right minimap vertices",
);
assert.deepEqual(
  assignedLands.map((land) => valueFor("zone", land.body)),
  ["LEFT_HOME_ZONE", "RIGHT_HOME_ZONE"],
  "player land zones must remain distinct",
);
assert.ok(
  lands.slice(0, 2).every((land) => /\bassign_to_player\b/.test(land.body)),
  "assigned player origins must be generated before every neutral raster land",
);
for (const land of assignedLands) {
  assert.equal(valueFor("terrain_type", land.body), "HOME_GROUND");
  assert.equal(valueFor("number_of_tiles", land.body), "25");
  assert.equal(valueFor("base_size", land.body), "3");
  assert.deepEqual(valuesFor("assign_to_player", land.body).sort(), ["1", "2"]);
  assert.equal(
    valueFor("land_id", land.body),
    undefined,
    "land_id disables set_place_for_every_player on assigned lands in DE",
  );
}

const fixedRectangleExpectations = new Map([
  ["LEFT_DOCK_BANK_ID", { terrain: "HOME_BEACH", zone: "DOCK_BANK_ZONE", position: [22, 26], borders: [20, 77, 23, 71] }],
  ["RIGHT_DOCK_BANK_ID", { terrain: "HOME_BEACH", zone: "DOCK_BANK_ZONE", position: [78, 74], borders: [77, 20, 71, 23] }],
  ["LEFT_SHORE_COVE_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [27, 26], borders: [24, 70, 23, 71] }],
  ["RIGHT_SHORE_COVE_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [73, 74], borders: [70, 24, 71, 23] }],
  ["LEFT_SHORE_OUTER_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [19, 33], borders: [17, 79, 31, 65] }],
  ["RIGHT_SHORE_OUTER_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [81, 67], borders: [79, 17, 65, 31] }],
  ["LEFT_DEEP_A_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [35, 24], borders: [32, 62, 21, 73] }],
  ["RIGHT_DEEP_A_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [65, 76], borders: [62, 32, 73, 21] }],
  ["LEFT_DEEP_B_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [26, 35], borders: [23, 71, 32, 62] }],
  ["RIGHT_DEEP_B_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [74, 65], borders: [71, 23, 62, 32] }],
  ["LEFT_DEEP_C_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [33, 30], borders: [31, 65, 28, 68] }],
  ["RIGHT_DEEP_C_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [67, 70], borders: [65, 31, 68, 28] }],
  ["UPPER_OUTER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [40, 5], borders: [38, 58, 3, 93] }],
  ["LOWER_OUTER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [60, 95], borders: [58, 38, 93, 3] }],
  ["UPPER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [50, 5], borders: [48, 48, 3, 93] }],
  ["LOWER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [50, 95], borders: [48, 48, 93, 3] }],
  ["UPPER_INNER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [60, 5], borders: [58, 38, 3, 93] }],
  ["LOWER_INNER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [40, 95], borders: [38, 58, 93, 3] }],
  ["UPPER_CENTER_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [91, 9], borders: [89, 7, 7, 89] }],
  ["LOWER_CENTER_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [9, 91], borders: [7, 89, 89, 7] }],
  ["UPPER_INNER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [95, 40], borders: [93, 3, 38, 58] }],
  ["LOWER_INNER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [5, 60], borders: [3, 93, 58, 38] }],
  ["UPPER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [95, 50], borders: [93, 3, 48, 48] }],
  ["LOWER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [5, 50], borders: [3, 93, 48, 48] }],
  ["UPPER_OUTER_RIGHT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [95, 60], borders: [93, 3, 58, 38] }],
  ["LOWER_OUTER_LEFT_DEEP_ID", { terrain: "WATER_RING", zone: "WATER_RESOURCE_ZONE", position: [5, 40], borders: [3, 93, 38, 58] }],
]);

for (const [id, expected] of fixedRectangleExpectations) {
  const matches = lands.filter((land) => valueFor("land_id", land.body) === id);
  assert.equal(matches.length, 1, `${id} must identify exactly one rectangle`);
  const land = matches[0];
  assert.equal(valueFor("terrain_type", land.body), expected.terrain, `${id} terrain drifted`);
  assert.deepEqual(pairFor("land_position", land.body), expected.position, `${id} moved`);
  assert.deepEqual(
    ["left_border", "right_border", "top_border", "bottom_border"].map((name) =>
      Number(valueFor(name, land.body)),
    ),
    expected.borders,
    `${id} bounds drifted`,
  );
  assert.equal(valueFor("land_percent", land.body), "100", `${id} must fill its rectangle`);
  assert.equal(valueFor("base_size", land.body), "1", `${id} needs a one-tile origin`);
  assert.equal(valueFor("border_fuzziness", land.body), "100");
  assert.equal(valueFor("clumping_factor", land.body), "100");
  assert.equal(valueFor("other_zone_avoidance_distance", land.body), "0");
  assert.equal(valueFor("zone", land.body), expected.zone, `${id} zone drifted`);
}

assert.deepEqual(
  lands.slice(5593, 5619).map((land) => valueFor("land_id", land.body)),
  [...fixedRectangleExpectations.keys()],
  "dock banks must be painted after the image, followed by water coves and fish parcels",
);
const leftBank = fixedRectangleExpectations.get("LEFT_DOCK_BANK_ID");
const leftCove = fixedRectangleExpectations.get("LEFT_SHORE_COVE_ID");
const rightBank = fixedRectangleExpectations.get("RIGHT_DOCK_BANK_ID");
const rightCove = fixedRectangleExpectations.get("RIGHT_SHORE_COVE_ID");
assert.equal(100 - leftBank.borders[1] + 1, leftCove.borders[0]);
assert.deepEqual(leftBank.borders.slice(2), leftCove.borders.slice(2));
assert.equal(100 - rightCove.borders[1] + 1, rightBank.borders[0]);
assert.deepEqual(rightBank.borders.slice(2), rightCove.borders.slice(2));

const screenPoint = (u, v) => [(100 + u - v) / 2, (100 + u + v) / 2];
const platformExpectations = new Map([
  ["GOLD_UPPER_LEFT_ID", { type: "GOLD", position: screenPoint(-22, -18), terrain: "FACE_LIGHT", tiles: "49", base: "3", count: 7 }],
  ["GOLD_UPPER_RIGHT_ID", { type: "GOLD", position: screenPoint(22, -18), terrain: "FACE_LIGHT", tiles: "49", base: "3", count: 7 }],
  ["GOLD_LOWER_LEFT_ID", { type: "GOLD", position: screenPoint(-20, 36), terrain: "FACE_LIGHT", tiles: "49", base: "3", count: 7 }],
  ["GOLD_LOWER_RIGHT_ID", { type: "GOLD", position: screenPoint(20, 36), terrain: "FACE_LIGHT", tiles: "49", base: "3", count: 7 }],
  ["STONE_UPPER_LEFT_ID", { type: "STONE", position: screenPoint(-30, 6), terrain: "FACE_MID", tiles: "36", base: "3", count: 5 }],
  ["STONE_UPPER_RIGHT_ID", { type: "STONE", position: screenPoint(30, 6), terrain: "FACE_MID", tiles: "36", base: "3", count: 5 }],
  ["STONE_LOWER_LEFT_ID", { type: "STONE", position: screenPoint(-10, 52), terrain: "FACE_MID", tiles: "36", base: "3", count: 5 }],
  ["STONE_LOWER_RIGHT_ID", { type: "STONE", position: screenPoint(10, 52), terrain: "FACE_MID", tiles: "36", base: "3", count: 5 }],
  ["HUNT_LEFT_ID", { type: "START_HUNTABLE", position: screenPoint(-14, 20), terrain: "FACE_LIGHT", tiles: "36", base: "3", count: 6 }],
  ["HUNT_RIGHT_ID", { type: "START_HUNTABLE", position: screenPoint(14, 20), terrain: "FACE_LIGHT", tiles: "36", base: "3", count: 6 }],
  ["RELIC_LEFT_OUTER_ID", { type: "RELIC", position: screenPoint(-26, -46), terrain: "BLACK_DETAIL", tiles: "0", base: "1", count: 1 }],
  ["RELIC_LEFT_INNER_ID", { type: "RELIC", position: screenPoint(-12, -56), terrain: "BLACK_DETAIL", tiles: "0", base: "1", count: 1 }],
  ["RELIC_CENTER_ID", { type: "RELIC", position: screenPoint(0, -62), terrain: "BLACK_DETAIL", tiles: "0", base: "1", count: 1 }],
  ["RELIC_RIGHT_INNER_ID", { type: "RELIC", position: screenPoint(12, -56), terrain: "BLACK_DETAIL", tiles: "0", base: "1", count: 1 }],
  ["RELIC_RIGHT_OUTER_ID", { type: "RELIC", position: screenPoint(26, -46), terrain: "BLACK_DETAIL", tiles: "0", base: "1", count: 1 }],
]);

const objects = blocksFor("create_object", code);
const perPlayer = objects.filter((block) => /\bset_place_for_every_player\b/.test(block.body));
const neutral = objects.filter((block) => !/\bset_place_for_every_player\b/.test(block.body));
for (const [id, expected] of platformExpectations) {
  const landMatches = lands.filter((land) => valueFor("land_id", land.body) === id);
  assert.equal(landMatches.length, 1, `${id} must identify exactly one platform`);
  const land = landMatches[0];
  assert.deepEqual(pairFor("land_position", land.body), expected.position, `${id} moved`);
  assert.equal(valueFor("terrain_type", land.body), expected.terrain, `${id} terrain drifted`);
  assert.equal(valueFor("number_of_tiles", land.body), expected.tiles, `${id} size drifted`);
  assert.equal(valueFor("base_size", land.body), expected.base, `${id} base drifted`);
  assert.equal(valueFor("zone", land.body), "CENTRAL_RESOURCE_ZONE");

  const objectMatches = neutral.filter((object) => valueFor("place_on_specific_land_id", object.body) === id);
  assert.equal(objectMatches.length, 1, `${id} requires exactly one neutral resource block`);
  assert.equal(objectMatches[0].name, expected.type, `${id} object type drifted`);
  assert.equal(objectQuantity(objectMatches[0]), expected.count, `${id} object count drifted`);
  assert.match(objectMatches[0].body, /\bforce_placement\b/, `${id} resource must be mandatory`);
}

const fixedFishExpectations = new Map([
  ["LEFT_SHORE_COVE_ID", "SHORE_FISH"],
  ["RIGHT_SHORE_COVE_ID", "SHORE_FISH"],
  ["LEFT_SHORE_OUTER_ID", "SHORE_FISH"],
  ["RIGHT_SHORE_OUTER_ID", "SHORE_FISH"],
  ["LEFT_DEEP_A_ID", "HARBOR_FISH"],
  ["RIGHT_DEEP_A_ID", "HARBOR_FISH"],
  ["LEFT_DEEP_B_ID", "HARBOR_FISH"],
  ["RIGHT_DEEP_B_ID", "HARBOR_FISH"],
  ["LEFT_DEEP_C_ID", "HARBOR_FISH"],
  ["RIGHT_DEEP_C_ID", "HARBOR_FISH"],
  ["UPPER_OUTER_LEFT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_OUTER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_LEFT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_INNER_LEFT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_INNER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_CENTER_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_CENTER_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_INNER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_INNER_LEFT_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_LEFT_DEEP_ID", "HARBOR_FISH"],
  ["UPPER_OUTER_RIGHT_DEEP_ID", "HARBOR_FISH"],
  ["LOWER_OUTER_LEFT_DEEP_ID", "HARBOR_FISH"],
]);
const neutralFish = neutral.filter((object) =>
  ["SHORE_FISH", "HARBOR_FISH"].includes(object.name),
);
assert.equal(neutralFish.length, fixedFishExpectations.size, "every fish parcel needs one block");
assert.equal(totalFor("SHORE_FISH", neutralFish), 8, "four shore parcels need two fish each");
assert.equal(totalFor("HARBOR_FISH", neutralFish), 40, "twenty deep parcels need two fish each");

for (const [id, fishType] of fixedFishExpectations) {
  const matches = neutralFish.filter(
    (object) => valueFor("place_on_specific_land_id", object.body) === id,
  );
  assert.equal(matches.length, 1, `${id} requires exactly one fish block`);
  const fish = matches[0];
  assert.equal(fish.name, fishType, `${id} fish type drifted`);
  assert.equal(valueFor("number_of_objects", fish.body), "1");
  assert.equal(valueFor("number_of_groups", fish.body), "2");
  assert.equal(valueFor("group_placement_radius", fish.body), "1");
  assert.equal(valueFor("avoid_other_land_zones", fish.body), "0");
  assert.equal(valueFor("terrain_to_place_on", fish.body), "WATER_RING");
  assert.equal(valueFor("temp_min_distance_group_placement", fish.body), "4");
  assert.match(fish.body, /\bset_gaia_object_only\b/);
  assert.match(fish.body, /\bfind_closest\b/);
  assert.match(fish.body, /\bforce_placement\b/);
  assert.ok(!/\bset_place_for_every_player\b/.test(fish.body));
}

for (const side of ["LEFT", "RIGHT"]) {
  const sideFish = neutralFish.filter((fish) =>
    valueFor("place_on_specific_land_id", fish.body).startsWith(`${side}_`),
  );
  assert.equal(totalFor("SHORE_FISH", sideFish), 4, `${side} side needs four shore fish`);
  assert.equal(totalFor("HARBOR_FISH", sideFish), 6, `${side} side needs six deep fish`);
}

const outerSeaFish = neutralFish.filter((fish) =>
  /^(UPPER|LOWER)_/.test(valueFor("place_on_specific_land_id", fish.body)),
);
assert.equal(outerSeaFish.length, 14, "the upper and lower sea need fourteen fish parcels");
assert.equal(totalFor("HARBOR_FISH", outerSeaFish), 28, "the outer sea needs 28 deep fish");

for (const [name, expected] of [
  ["TOWN_CENTER", 1],
  ["VILLAGER", 9],
  ["HOUSE", 2],
  ["SCOUT", 1],
  ["START_TRANSPORT", 1],
  ["START_HERDABLE", 8],
  ["START_LUREABLE", 2],
  ["START_HUNTABLE", 4],
  ["FORAGE", 6],
  ["GOLD", 15],
  ["STONE", 9],
  ["START_TREE", 79],
  ["SHORE_FISH", 0],
  ["HARBOR_FISH", 0],
]) {
  assert.equal(totalFor(name, perPlayer), expected, `${name} per-player total must be ${expected}`);
}
for (const block of perPlayer) {
  assert.match(block.body, /\bforce_placement\b/, `${block.name} player object must be mandatory`);
}

assert.equal(totalFor("GOLD", neutral), 28, "central portrait must contain 28 neutral gold tiles");
assert.equal(totalFor("STONE", neutral), 20, "central portrait must contain 20 neutral stone tiles");
assert.equal(totalFor("START_TREE", neutral), 0, "portrait wood must come from forest terrain, not failed tree objects");
assert.equal(totalFor("START_HUNTABLE", neutral), 12, "central portrait must contain 12 neutral deer");
assert.equal(totalFor("RELIC", neutral), 5, "central portrait must contain five relics");
assert.equal(
  neutral.length,
  platformExpectations.size + fixedFishExpectations.size,
  "only deterministic central treasure and fixed fish may be neutral",
);

const villagers = perPlayer.filter((block) => block.name === "VILLAGER");
assert.equal(villagers.length, 1, "villagers must use one compact start block");
assert.equal(valueFor("actor_area_to_place_in", villagers[0].body), "VILLAGER_AREA");
const villagerAnchors = perPlayer.filter(
  (block) => valueFor("actor_area", block.body) === "VILLAGER_AREA",
);
assert.equal(villagerAnchors.length, 1, "villagers need one shared placement anchor");
assert.equal(
  valueFor("actor_area_radius", villagerAnchors[0].body),
  "4",
  "the villager clearance must remain large enough for all nine units to exit",
);
const blockingHomeObjects = perPlayer.filter(
  (block) =>
    ["HOUSE", "FORAGE", "GOLD", "STONE", "START_TREE"].includes(block.name) &&
    block !== villagerAnchors[0],
);
assert.equal(blockingHomeObjects.length, 10, "all blocking home-object blocks must be tracked");
for (const block of blockingHomeObjects) {
  assert.match(
    block.body,
    /\bavoid_actor_area\s+VILLAGER_AREA\b/,
    `${block.name} must not enclose the starting villagers`,
  );
}
const groupedHomeWood = blockingHomeObjects.filter(
  (block) => block.name === "START_TREE" && valueFor("number_of_objects", block.body) === "35",
);
assert.equal(groupedHomeWood.length, 2, "both 35-tree home woodlines must be tracked");
for (const woodline of groupedHomeWood) {
  assert.match(woodline.body, /\bavoid_actor_area\s+TC_AREA\b/);
}
const transports = perPlayer.filter((block) => block.name === "START_TRANSPORT");
assert.equal(transports.length, 1, "each player requires one starting transport block");
assert.equal(valueFor("terrain_to_place_on", transports[0].body), "WATER_RING");

console.log(`The Lord validation passed: ${rmsPath}`);
console.log("  geometry: 5,591 exact image-to-rms-style terrain tiles on a 101 x 101 grid");
console.log("  orientation: upright built-in minimap axes, face u=-32..32 and v=-70..74");
console.log("  topology: one 3,981-tile portrait island and two isolated 805-tile home islands");
console.log("  start: ID-free assigned lands first, mirrored 9-villager islands, one Transport Ship each");
console.log("  home economy: 15 gold, 9 stone, standard food, 79 trees, and 10 channel fish per side");
console.log("  outer sea: 28 additional deep fish in 14 mirrored upper/lower parcels");
console.log("  dock access: mirrored 7-tile straight beach banks with inset terrain-1 coves");
console.log("  central treasure: 493 hair + 21 beard forest tiles, 28 gold, 20 stone, 12 deer, 5 relics");
console.log("  elevation, terrain connections, and prohibited gameplay modifications: absent");
