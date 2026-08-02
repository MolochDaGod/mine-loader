import type { DungeonSpec } from "./types";

/**
 * The four hand-authored reference dungeons (digitized from the provided
 * top-down maps). They are the single source of truth for BOTH the pre-made
 * dungeon templates the player can drop into (voxelcraft `mapTemplates`) AND the
 * few-shot examples that steer the AI dungeon generator (api-server). Because
 * both consume the same constants, a generated dungeon learns from exactly the
 * structures the player can play.
 */
export interface ReferenceDungeon {
  id: string;
  name: string;
  /** A short natural-language description — the kind of prompt that would
   *  produce this dungeon, used as the "user" half of each few-shot example. */
  prompt: string;
  spec: DungeonSpec;
}

/**
 * Uniform cube law: 1 block = 1 m. `cellSize` = corridor width in cubes
 * (not a second cube scale). Same value on every reference dungeon so
 * explorer avatars (1.8 m) and navmesh feel consistent across maps.
 * 21 grid cells × 6 = 126 blocks → chunkIdx 4 (128).
 */
export const DUNGEON_CELL = 6;
const DUNGEON_FLOOR = 40;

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

export const REFERENCE_DUNGEONS: ReferenceDungeon[] = [
  {
    id: "molten-depths",
    name: "Molten Depths",
    prompt:
      "A volcanic crypt with lava rivers, a spider nest, a glittering crystal cavern, an armory, and a ritual boss arena.",
    spec: MOLTEN_DEPTHS,
  },
  {
    id: "crypt-of-souls",
    name: "Crypt of Souls",
    prompt:
      "A cross-shaped tomb with a bloodstained altar, a well of souls, and treasure sealed behind a cracked wall, with the boss in the eastern arena.",
    spec: CRYPT_OF_SOULS,
  },
  {
    id: "sunken-sanctum",
    name: "Sunken Sanctum",
    prompt:
      "A flooded sanctum with a crystal cavern, a library, a deadly spike pit, and a water-crossing to an armory before the boss.",
    spec: SUNKEN_SANCTUM,
  },
  {
    id: "stone-keep",
    name: "Stone Keep",
    prompt:
      "A classic stone dungeon with a guard room, a treasure vault, a trap corridor lined with spikes, and a false wall hiding loot, with the boss in a summoning arena.",
    spec: STONE_KEEP,
  },
];

export { MOLTEN_DEPTHS, CRYPT_OF_SOULS, SUNKEN_SANCTUM, STONE_KEEP };
