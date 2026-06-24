import type {
  DungeonSpec,
  MapSpec,
  NpcObject,
  PropObject,
  SceneDoc,
  Vec3,
} from "./editorTypes";
import { emptyScene } from "./editorTypes";
import { dungeonSpawnPoint } from "./dungeonBuilder";
import {
  WORLD_FILE_FORMAT,
  type WorldFile,
  type WorldFileParams,
} from "./worldShare";

/**
 * Pre-made bounded "arena" maps: hand-authored, self-contained worlds the
 * player can drop straight into. Each is a finite containment box (built by the
 * engine's genArena from the scene's `map`) with authored villagers, animals,
 * crafting stations + a player spawn laid on top. They flow through the normal
 * scene pipeline (solo localStorage save), so they cache/preload like any world.
 */
export interface MapTemplate {
  id: string;
  name: string;
  blurb: string;
  /** Difficulty/size hint shown in the picker. */
  size: string;
  build: () => WorldFile;
  /** Present on dungeon templates: the grid spec, used to draw the 2D minimap. */
  dungeon?: DungeonSpec;
}

let _seq = 0;
const nextId = (prefix: string) => `sv_${prefix}_${++_seq}`;

function npc(
  model: string,
  pos: Vec3,
  opts: Partial<NpcObject> = {},
): NpcObject {
  return {
    id: nextId("npc"),
    kind: "npc",
    model,
    pos,
    yaw: opts.yaw ?? 0,
    scale: opts.scale ?? 1,
    npcId: opts.npcId ?? null,
    behavior: opts.behavior ?? "idle",
  };
}

function prop(model: string, pos: Vec3, yaw = 0, scale = 1): PropObject {
  return { id: nextId("prop"), kind: "prop", model, pos, yaw, scale };
}

/* ----------------------------- Starter Village ---------------------------- */
/**
 * "Starter Village" — Medium 128 arena. A walled grassy bowl with a sunken
 * lake, a small village of chatty villagers + guards, farm animals on land,
 * water animals in the lake, and a working blacksmith (forge + anvil) by the
 * spawn. Profile: ground (grass) = 48, walls rise to 63 (+15), lake surface
 * = 46 over a 30×20 pool 30 deep; bedrock + 3 stone + 1 ore lining below.
 */
function buildStarterVillage(): WorldFile {
  _seq = 0;
  const G = 48; // grass surface
  const Y = G + 1; // entities stand on top of the grass cap
  const WY = 45; // water animals float near the sunken lake surface (46)

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: 15,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 3,
    oreLayers: 1,
    // 30 wide × 20 long × 30 deep pool, tucked to the east of the village.
    water: { x: 80, z: 54, w: 30, l: 20, depth: 30 },
  };

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });

  const npcs: NpcObject[] = [
    // Chatty villagers (box_hero humanoid + a chat personality from npcs.ts).
    npc("box_hero", at(38, 62), { npcId: "blacksmith", yaw: -Math.PI / 2 }),
    npc("box_hero", at(48, 56), { npcId: "trader", yaw: Math.PI }),
    npc("box_hero", at(52, 68), { npcId: "librarian", yaw: -Math.PI / 2 }),
    npc("box_hero", at(44, 72), { npcId: "explorer", yaw: 0 }),
    npc("box_hero", at(56, 74), { npcId: "witch", yaw: Math.PI / 2 }),
    // Village guards (static villager models, no chat).
    npc("villager_knight", at(34, 64), { yaw: Math.PI / 2 }),
    npc("villager_archer", at(60, 64), { yaw: -Math.PI / 2 }),

    // Farm animals on land.
    npc("pig", at(46, 58), { yaw: 0.4 }),
    npc("pig", at(49, 60), { yaw: 1.2 }),
    npc("sheep", at(50, 54), { yaw: -0.8 }),
    npc("sheep", at(53, 56), { yaw: 2.1 }),
    npc("chicken", at(44, 66), { yaw: 0.2 }),
    npc("chick", at(45, 67), { yaw: 0.9, scale: 1 }),
    npc("horse", at(58, 60), { yaw: -1.4 }),
    npc("cat", at(40, 68), { yaw: 1.7 }),
    npc("dog", at(42, 70), { yaw: -0.5 }),

    // Water animals in the sunken lake.
    npc("axolotl", at(88, 64, WY), { yaw: 0.3 }),
    npc("glow_squid", at(95, 68, WY - 1), { yaw: 1.1 }),
    npc("crocodile", at(102, 60, WY), { yaw: -0.7 }),
    npc("axolotl", at(100, 70, WY), { yaw: 2.4 }),
  ];

  const props: PropObject[] = [
    // Working blacksmith by the spawn (forge + anvil are usable in Play mode).
    prop("forge", at(36, 60), Math.PI / 2),
    prop("anvil", at(38, 60), Math.PI / 2),
    prop("grindstone", at(34, 60), Math.PI / 2),
    prop("weapon_rack", at(36, 58), 0),
    prop("barrel_water", at(40, 58), 0),
    // Homes + village flavour.
    prop("survival_house", at(30, 50), Math.PI / 4),
    prop("taiga_house", at(30, 78), -Math.PI / 4),
    prop("houses", at(62, 50), Math.PI),
    prop("campfire", at(46, 64)),
    prop("torch", at(43, 61)),
    prop("torch", at(49, 67)),
    // A little greenery + rocks around the lakeshore.
    prop("palm", at(76, 52), 0.5),
    prop("palm", at(112, 76), -0.6),
    prop("rock3", at(78, 78), 1.2),
    prop("rock11", at(114, 52), 0.3),
  ];

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs,
    props,
    spawn: { x: 42, y: Y, z: 64 },
  };

  const world: WorldFileParams = { seed: 70077, chunkIdx: 4, tod: 11 };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Starter Village",
    createdAt: Date.now(),
    world,
    scene,
  };
}

/* ------------------------------ Hollow Arena ------------------------------ */
/**
 * "The Hollow Arena" — a 96-wide boss-fight bowl built for team-vs-boss play.
 * A stone floor ringed by tall walls (no escape), eight unbreakable cover
 * columns laid in a readable grid for kiting + line-of-sight breaks, a corner
 * water pool, and a staged animated boss (The Hollow Knight) flanked by two
 * sword adds. Gear up at the weapon rack by spawn, then bring the boss down
 * through its three escalating enrage stages. See `docs/team-vs-boss-design.md`.
 */
function buildHollowArena(): WorldFile {
  _seq = 0;
  const G = 48; // stone floor surface
  const Y = G + 1; // entities stand on top of the floor
  const C = 48; // arena center (96 / 2)

  // Eight cover columns in a readable ring: four corners + four cardinals.
  const pillars = [
    { x: 30, z: 30, r: 1, height: 6 },
    { x: 66, z: 30, r: 1, height: 6 },
    { x: 30, z: 66, r: 1, height: 6 },
    { x: 66, z: 66, r: 1, height: 6 },
    { x: C, z: 28, r: 1, height: 7 },
    { x: C, z: 68, r: 1, height: 7 },
    { x: 28, z: C, r: 1, height: 7 },
    { x: 68, z: C, r: 1, height: 7 },
  ];

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: 18,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 3,
    oreLayers: 1,
    floorBlock: "stone",
    wallBlock: "brickGrey",
    // Small corner pool — a water element + hazard, off the main fight lanes.
    water: { x: 8, z: 76, w: 12, l: 10, depth: 8 },
    pillars,
    boss: { x: C, z: C, name: "The Hollow Knight", scale: 2.6 },
    minions: [
      { x: 38, z: 40 },
      { x: 58, z: 40 },
    ],
    // The player's team — a real team-vs-boss party. The ally brain derives each
    // role from weapon + skills: Bastion (sword + guard/taunt) tanks and pulls
    // aggro, Sable (crossbow + marksman) fires bolts from range, and Wren (staff
    // + heal/blessing) keeps the team topped up.
    allies: [
      {
        x: C - 6,
        z: G - 14,
        name: "Bastion",
        weapon: "Greatsword",
        skills: ["guard", "taunt", "shield"],
      },
      {
        x: C + 6,
        z: G - 14,
        name: "Sable",
        weapon: "Crossbow",
        skills: ["marksman", "snipe"],
      },
      {
        x: C,
        z: G - 16,
        name: "Wren",
        weapon: "Staff",
        skills: ["heal", "blessing", "mend"],
      },
    ],
  };

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });

  // Decor only — combatants come from map.boss / map.minions, not authored npcs.
  const props: PropObject[] = [
    prop("weapon_rack", at(44, 14), 0),
    prop("campfire", at(52, 14)),
    prop("torch", at(20, 20)),
    prop("torch", at(76, 20)),
    prop("torch", at(20, 76)),
    prop("torch", at(76, 76)),
  ];

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs: [],
    props,
    spawn: { x: C, y: Y, z: 14 },
  };

  const world: WorldFileParams = { seed: 1337, chunkIdx: 3, tod: 18 };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "The Hollow Arena",
    createdAt: Date.now(),
    world,
    scene,
  };
}

/* ============================== Dungeons ================================= */
/**
 * Pre-made bounded "dungeon" maps: grid-based ASCII layouts (hand-digitized from
 * the four reference top-down maps) turned into fully-enclosed 3D voxel dungeons
 * by the engine's `genDungeon` (from the scene's `map`). Like arenas they ride
 * `SceneDoc.map`, so they flow through solo saves + multiplayer for free. Each
 * cell is one square of `cellSize` blocks; features (lava/water/spikes/chests/
 * crystals/torches/statues/altars/wells/pillars/rituals/cracked walls) and the
 * entrance/boss/enemy spawns are baked into the grid chars (see DUNGEON_CHARS).
 */
const DUNGEON_CELL = 6; // 21 grid cells × 6 = 126 blocks, fits chunkIdx 4 (128)
const DUNGEON_FLOOR = 40;

function buildDungeonFile(
  name: string,
  spec: DungeonSpec,
  world: WorldFileParams,
): WorldFile {
  _seq = 0;
  const spawn = dungeonSpawnPoint(spec);
  const scene: SceneDoc = {
    ...emptyScene(),
    map: spec,
    spawn,
  };
  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name,
    createdAt: Date.now(),
    world,
    scene,
  };
}

/* ---------------------------- Molten Depths ----------------------------- */
const MOLTEN_DEPTHS: DungeonSpec = {
  kind: "dungeon",
  cellSize: DUNGEON_CELL,
  floorY: DUNGEON_FLOOR,
  corridorHeight: 4,
  bedrockLayers: 2,
  wallBlock: "brickRed",
  floorBlock: "stone",
  ceilingBlock: "brickDark",
  boss: { name: "The Molten Tyrant", scale: 2.6 },
  cells: [
    "#####################",
    "#....#~~~~~##..E...##",
    "#.S..#~~~~~.....T..##",
    "#e.e.#~~~~~##......##",
    "#.e..#~~~~~##......##",
    "#....#~~~~~#LLLLLLL##",
    "#....#......LLLLLLL##",
    "###.####..##LLLLLLL##",
    "###.##........#######",
    "#.S..#....*...##....#",
    "#..T.#..*..I..##.C..#",
    "#.A.........*.......#",
    "#....#...*....##..T.#",
    "#.............##....#",
    "##.###.###.##########",
    "#....#.T.....T.#....#",
    "#.e..#....B.....K...#",
    "#..e.#....R....#..C.#",
    "#....#..^...^..#....#",
    "#####################",
  ],
  rooms: [
    { name: "Spider Nest", x: 1, z: 1, w: 4, l: 6, height: 5 },
    { name: "Flooded Hall", x: 6, z: 1, w: 5, l: 6, height: 3 },
    { name: "Entrance", x: 13, z: 1, w: 6, l: 4, height: 4 },
    { name: "Lava River", x: 12, z: 5, w: 7, l: 3, height: 2 },
    { name: "Library", x: 1, z: 9, w: 4, l: 5, height: 4 },
    { name: "Crystal Cavern", x: 6, z: 8, w: 8, l: 6, height: 6 },
    { name: "Armory", x: 16, z: 9, w: 4, l: 5, height: 4 },
    { name: "Boss Arena", x: 6, z: 15, w: 9, l: 4, height: 6 },
    { name: "SW Corridor", x: 1, z: 15, w: 4, l: 4, height: 3 },
    { name: "Hidden Passage", x: 16, z: 15, w: 4, l: 4, height: 2 },
  ],
};

/* ---------------------------- Crypt of Souls ---------------------------- */
const CRYPT_OF_SOULS: DungeonSpec = {
  kind: "dungeon",
  cellSize: DUNGEON_CELL,
  floorY: DUNGEON_FLOOR,
  corridorHeight: 4,
  bedrockLayers: 2,
  boss: { name: "The Bone Sovereign", scale: 2.6 },
  cells: [
    "#####################",
    "#########.....#######",
    "#########..ee.#######",
    "#########.....#######",
    "####..........#######",
    "####.T..T.#.#########",
    "####..A...#.##......#",
    "####..R...#.##.T..T.#",
    "#.........#.##..B...#",
    "#E..............R...#",
    "#......e.^..........#",
    "####...........T..T.#",
    "#####.#####.##......#",
    "###.....#.K..########",
    "###.T...#....########",
    "###..O..#....########",
    "###...T.#.C..########",
    "###.....#....########",
    "#####################",
    "#####################",
  ],
  rooms: [
    { name: "Entrance", x: 1, z: 8, w: 3, l: 3, height: 2 },
    { name: "Altar Room", x: 4, z: 4, w: 6, l: 6, height: 4 },
    { name: "North Corridor", x: 9, z: 1, w: 5, l: 4, height: 3 },
    { name: "Central Hall", x: 4, z: 9, w: 10, l: 3, height: 3 },
    { name: "Well of Souls", x: 3, z: 13, w: 5, l: 5, height: 4 },
    { name: "Hidden Treasure", x: 9, z: 13, w: 4, l: 5, height: 3 },
    { name: "Boss Arena", x: 14, z: 6, w: 6, l: 7, height: 5 },
  ],
};

/* --------------------------- Sunken Sanctum ----------------------------- */
const SUNKEN_SANCTUM: DungeonSpec = {
  kind: "dungeon",
  cellSize: DUNGEON_CELL,
  floorY: DUNGEON_FLOOR,
  corridorHeight: 4,
  bedrockLayers: 2,
  boss: { name: "The Drowned King", scale: 2.6 },
  cells: [
    "#####################",
    "######.T.....T#######",
    "######....B...#.....#",
    "#~~~~#....R...#.S...#",
    "#~*~~#........#...A.#",
    "#~~~~#.T.....T......#",
    "#~~*~#........#.T...#",
    "#~~~~#.###.####.....#",
    "#~*~~.e..#.####.....#",
    "#......e.....##.....#",
    "#.........^..#......#",
    "#.L..##.#^.^........#",
    "#..L..#.#....#..C...#",
    "#............#....T.#",
    "#####........#.K....#",
    "#####........#......#",
    "######........#######",
    "######.T....T.#######",
    "######...E....#######",
    "######........#######",
    "#####################",
  ],
  rooms: [
    { name: "Boss Arena", x: 6, z: 1, w: 8, l: 6, height: 6 },
    { name: "Crystal Cavern", x: 1, z: 3, w: 4, l: 11, height: 4 },
    { name: "Library", x: 15, z: 2, w: 5, l: 8, height: 4 },
    { name: "Armory", x: 14, z: 10, w: 6, l: 6, height: 4 },
    { name: "Spider Nest", x: 5, z: 8, w: 4, l: 3, height: 3 },
    { name: "Spike Pit", x: 9, z: 9, w: 4, l: 4, height: 3 },
    { name: "West Corridor", x: 5, z: 13, w: 4, l: 3, height: 3 },
    { name: "South Corridor", x: 9, z: 13, w: 4, l: 3, height: 3 },
    { name: "Entrance", x: 6, z: 16, w: 8, l: 4, height: 3 },
  ],
};

/* ----------------------------- Stone Keep ------------------------------- */
const STONE_KEEP: DungeonSpec = {
  kind: "dungeon",
  cellSize: DUNGEON_CELL,
  floorY: DUNGEON_FLOOR,
  corridorHeight: 4,
  bedrockLayers: 2,
  wallBlock: "brickGrey",
  floorBlock: "stone",
  boss: { name: "The Warden", scale: 2.6 },
  cells: [
    "#####################",
    "#......##.E..#.....##",
    "#..S...##T..T...e..##",
    "#....e.......#....K##",
    "#......##....#.....##",
    "#......##....#####.##",
    "#...................#",
    "#...................#",
    "#.C...C........^.^C.#",
    "#...............^...#",
    "#..C................#",
    "#............###.####",
    "###.######.#####.####",
    "#.....#.T....T.#....#",
    "#..T..#........#....#",
    "#.........B......C..#",
    "#.A...#........#....#",
    "#...I.#...R....#..T.#",
    "#.....#.T....T.#....#",
    "#######........######",
    "#####################",
  ],
  rooms: [
    { name: "Entrance", x: 9, z: 1, w: 4, l: 4, height: 4 },
    { name: "Guard Room", x: 1, z: 1, w: 6, l: 5, height: 4 },
    { name: "Prison Cell", x: 14, z: 1, w: 5, l: 4, height: 4 },
    { name: "Treasure Vault", x: 1, z: 6, w: 8, l: 6, height: 4 },
    { name: "North Corridor", x: 9, z: 5, w: 4, l: 7, height: 4 },
    { name: "Trap Corridor", x: 13, z: 6, w: 7, l: 5, height: 4 },
    { name: "Puzzle Room", x: 1, z: 13, w: 5, l: 6, height: 4 },
    { name: "Boss Arena", x: 7, z: 13, w: 8, l: 7, height: 5 },
    { name: "Storeroom", x: 16, z: 13, w: 4, l: 6, height: 4 },
  ],
};

export const DUNGEON_TEMPLATES: MapTemplate[] = [
  {
    id: "molten-depths",
    name: "Molten Depths",
    blurb:
      "A volcanic crypt of lava rivers, a spider nest and a glittering crystal cavern. Loot the armory, then face the Molten Tyrant in the ritual arena.",
    size: "Dungeon · 126",
    build: () =>
      buildDungeonFile("Molten Depths", MOLTEN_DEPTHS, {
        seed: 81021,
        chunkIdx: 4,
        tod: 0,
      }),
    dungeon: MOLTEN_DEPTHS,
  },
  {
    id: "crypt-of-souls",
    name: "Crypt of Souls",
    blurb:
      "A cross-shaped tomb: a bloodstained altar, the Well of Souls and treasure sealed behind a cracked wall. The Bone Sovereign waits in the eastern arena.",
    size: "Dungeon · 126",
    build: () =>
      buildDungeonFile("Crypt of Souls", CRYPT_OF_SOULS, {
        seed: 40513,
        chunkIdx: 4,
        tod: 0,
      }),
    dungeon: CRYPT_OF_SOULS,
  },
  {
    id: "sunken-sanctum",
    name: "Sunken Sanctum",
    blurb:
      "A flooded sanctum with a crystal cavern, a library and a deadly spike pit. Cross the water, raid the armory and bring down the Drowned King.",
    size: "Dungeon · 126",
    build: () =>
      buildDungeonFile("Sunken Sanctum", SUNKEN_SANCTUM, {
        seed: 27640,
        chunkIdx: 4,
        tod: 6,
      }),
    dungeon: SUNKEN_SANCTUM,
  },
  {
    id: "stone-keep",
    name: "Stone Keep",
    blurb:
      "A classic stone dungeon: guard room, treasure vault, a trap corridor lined with spikes and a false wall hiding loot. The Warden rules the summoning arena.",
    size: "Dungeon · 126",
    build: () =>
      buildDungeonFile("Stone Keep", STONE_KEEP, {
        seed: 59328,
        chunkIdx: 4,
        tod: 12,
      }),
    dungeon: STONE_KEEP,
  },
];

export const MAP_TEMPLATES: MapTemplate[] = [
  {
    id: "starter-village",
    name: "Starter Village",
    blurb:
      "A walled village with a lake, friendly villagers, farm & water animals, and a working forge. No falling off the edge.",
    size: "Medium · 128",
    build: buildStarterVillage,
  },
  {
    id: "hollow-arena",
    name: "The Hollow Arena",
    blurb:
      "A walled boss arena with cover columns and a three-stage boss — The Hollow Knight — plus two adds. Bring friends: gang up, kite around the pillars, dodge the ground-slam.",
    size: "Boss · 96",
    build: buildHollowArena,
  },
];
