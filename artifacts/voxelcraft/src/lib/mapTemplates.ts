import type {
  BlockEdit,
  DungeonSpec,
  HarvestableObject,
  MapSpec,
  NpcObject,
  PathObject,
  PropObject,
  SceneDoc,
  Vec3,
} from "./editorTypes";
import { emptyScene } from "./editorTypes";
import {
  MOLTEN_DEPTHS,
  CRYPT_OF_SOULS,
  SUNKEN_SANCTUM,
  STONE_KEEP,
} from "@workspace/dungeon-spec";
import { dungeonSpawnPoint } from "./dungeonBuilder";
import {
  WORLD_FILE_FORMAT,
  type WorldFile,
  type WorldFileParams,
} from "./worldShare";
import { buildFallenKingBossArena } from "./fallenKingsHorn";
import {
  ISLAND_BIOME_KITS,
  ISLAND_PREFABS,
  buildPrefabIsland,
  type IslandPrefab,
} from "./islandSeeds";
import {
  buildDragonIslandWorldFile,
  listDragonIslandThemes,
  dragonMapTemplateId,
} from "./dragonIslands";
import {
  mapIdentityFor,
  sectorMapIdentity,
  SECTOR_SHELL_BY_INDEX,
  type MapFloor,
  type MapIdentity,
} from "./mapIdentity";
import { stripRealmShellProps } from "./realmShellLaw";

/**
 * Pre-made maps + Minecraft-style survival seed worlds. Arena/dungeon templates
 * use a finite containment box (genArena / genDungeon). Survival templates omit
 * `scene.map` so the engine builds procedural seed terrain (MC-chunk style).
 * Island prefabs: archetype + seed → shell + biome kit (see islandSeeds.ts).
 * All flow through the normal scene pipeline (solo localStorage save).
 *
 * **Cube law:** 1 cube = 1 m; explorer = 1.8 m (worldScale.ts). Dungeon cellSize = corridor cubes (uniform 6), not block rescale.
 */
export type MapGroup =
  | "survival"
  | "islands"
  | "home"
  | "sector"
  | "event"
  | "instance"
  | "reward"
  | "boss"
  | "dungeon";

/** Starter inventory kit applied when entering from the lobby. */
export type MapKit = "none" | "survival" | "island";

export interface MapTemplate {
  id: string;
  name: string;
  blurb: string;
  /** Difficulty/size hint shown in the picker. */
  size: string;
  build: () => WorldFile;
  /** Present on dungeon templates: the grid spec, used to draw the 2D minimap. */
  dungeon?: DungeonSpec;
  /** Lobby section grouping (defaults derived from id when omitted). */
  group?: MapGroup;
  /** Emoji / glyph for the row. */
  icon?: string;
  /** Inventory kit on enter. */
  kit?: MapKit;
  /** World seed shown in the picker (procedural / fixed). */
  seedLabel?: number;
}

/** Resolve kit for a template (explicit or id heuristics). */
export function mapTemplateKit(tpl: MapTemplate): MapKit {
  if (tpl.kit) return tpl.kit;
  if (tpl.group === "survival" || tpl.id.startsWith("survival-")) return "survival";
  if (
    tpl.group === "islands" ||
    tpl.id.startsWith("prefab-") ||
    tpl.id.startsWith("dragon-") ||
    tpl.id === "pirate-test-island" ||
    tpl.id === "lobby-hub" ||
    tpl.id === "starter-village" ||
    tpl.id === "water-taiga-village" ||
    tpl.id.startsWith("sector-") ||
    tpl.id.startsWith("event-") ||
    tpl.id.startsWith("instance-") ||
    tpl.id.startsWith("reward-") ||
    tpl.id.startsWith("elven-") ||
    tpl.id.startsWith("mountain-") ||
    tpl.id.startsWith("reef-")
  ) {
    return "island";
  }
  return "none";
}

/** Lobby section for a template. */
export function mapTemplateGroup(tpl: MapTemplate): MapGroup {
  if (tpl.group) return tpl.group;
  if (tpl.dungeon || tpl.id.startsWith("dungeon-")) return "dungeon";
  if (tpl.id.startsWith("survival-")) return "survival";
  if (tpl.id.startsWith("prefab-")) return "islands";
  if (tpl.id.startsWith("sector-")) return "sector";
  if (tpl.id.startsWith("event-")) return "event";
  if (tpl.id.startsWith("instance-")) return "instance";
  if (tpl.id.startsWith("reward-")) return "reward";
  if (tpl.id === "hollow-arena") return "boss";
  if (
    tpl.id === "pirate-test-island" ||
    tpl.id === "lobby-hub" ||
    tpl.id === "starter-village" ||
    tpl.id === "water-taiga-village" ||
    tpl.id.startsWith("elven-") ||
    tpl.id.startsWith("mountain-") ||
    tpl.id.startsWith("reef-")
  ) {
    return "home";
  }
  if (tpl.id.startsWith("dragon-") || tpl.id.includes("boss")) return "boss";
  if (tpl.id.startsWith("reward-")) return "reward";
  return "islands";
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

function harvestable(
  defId: string,
  pos: Vec3,
  yaw = 0,
  scale = 1,
): HarvestableObject {
  return {
    id: nextId("hrv"),
    kind: "harvestable",
    defId,
    pos,
    yaw,
    scale,
  };
}

/* ----------------------- Water Taiga Village Lobby ------------------------ */
/**
 * Default generic load / deploy-test lobby.
 *
 * - Landmark: `water_taiga_village` GLB (catalog targetHeight 16, footprint 56×44)
 *   so placement scale is SI-ish vs ~2.4-block heroes (not a 100× diorama).
 * - Textured floor + ring of water for the "water taiga" look.
 * - Craft stations + chests with E-interact kinds.
 * - Vendor NPCs (butcher, jeweller, blacksmith, barkeep, trader) with patrol paths.
 * - Path objects for pathfinding demos (yard → dock → boat).
 * - Starter kit for deployment assistance + gameplay testing.
 */
function buildWaterTaigaVillageLobby(): WorldFile {
  _seq = 0;
  const G = 48; // grass / snow pad surface
  const Y = G + 1;
  const WY = 45; // water surface animals
  const C = 64; // center of 128 arena

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: 12,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 3,
    oreLayers: 1,
    // Shore lake south/east of plaza (not full-map flood) — walkable pad stays dry
    water: { x: 52, z: 78, w: 64, l: 42, depth: 20 },
    floorBlock: "grass",
    wallBlock: "brickGrey",
    grassField: true,
  };

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });

  // Plaza center — dry pad north of the taiga lake
  const VX = C - 4;
  const VZ = C - 8;

  const props: PropObject[] = [
    // —— Landmark village (scaled by modelCatalog footprint + height) ——
    prop("water_taiga_village", at(VX, VZ, G - 1), 0, 1),
    // Satellite taiga house + shop for E-building tests
    prop("taiga_house", at(VX - 22, VZ - 14, G), Math.PI * 0.15, 1),
    prop("wood_shop", at(VX + 20, VZ - 10, G), -Math.PI * 0.2, 1),
    prop("survival_house", at(VX - 18, VZ + 16, G), Math.PI * 0.9, 1),
    // —— Craft / storage (E interact) — blacksmith pack vox→glb deployables ——
    prop("forge", at(VX - 6, VZ - 8), Math.PI / 2),
    prop("anvil", at(VX - 4, VZ - 8), Math.PI / 2),
    prop("workbench", at(VX - 2, VZ - 8), 0),
    prop("workbench_advanced", at(VX - 2, VZ - 6), 0),
    prop("grindstone", at(VX - 8, VZ - 8), Math.PI / 2),
    prop("bellow", at(VX - 7, VZ - 6), Math.PI / 2),
    prop("weapon_rack", at(VX + 4, VZ - 7), 0),
    prop("blacksmith_stand", at(VX + 6, VZ - 8), 0),
    prop("crate", at(VX + 3, VZ - 5), 0.2),
    prop("shelving_unit", at(VX + 8, VZ - 7), -0.2),
    prop("chest", at(VX + 2, VZ - 5), 0.4),
    prop("chest", at(VX - 10, VZ + 4), -0.3),
    prop("campfire", at(VX, VZ - 4), 0),
    prop("torch", at(VX - 12, VZ - 12)),
    prop("torch", at(VX + 12, VZ - 12)),
    prop("torch", at(VX - 12, VZ + 12)),
    prop("torch", at(VX + 12, VZ + 12)),
    prop("barrel_water", at(VX + 6, VZ - 6), 0),
    // —— Dock / boats on the lake shore (E-board + pathfind end) ——
    prop("rowboat", at(VX + 28, VZ + 36, WY), 0.35, 1),
    prop("dock_boat", at(VX + 22, VZ + 38, WY), -0.2, 1),
    prop("home_raft", at(VX + 34, VZ + 30, WY), 0.1, 1),
    prop("cannon", at(VX + 18, VZ + 30), Math.PI * 0.85, 1),
    // Shore trees (SI height via catalog)
    prop("palm", at(VX - 28, VZ + 10), 0.4, 1),
    prop("palm", at(VX + 32, VZ + 12), -0.5, 1),
    prop("redwood_tree", at(VX - 26, VZ - 18), 0.2, 1),
    prop("redwood_tree", at(VX + 26, VZ - 16), -0.7, 1),
    prop("rock3", at(VX + 18, VZ + 24), 0.5, 1),
    prop("rock11", at(VX - 20, VZ + 22), 1.1, 1),
  ];

  const harvestables: HarvestableObject[] = [
    harvestable("berry_bush", at(VX - 8, VZ + 10), 0, 1),
    harvestable("berry_bush", at(VX + 10, VZ + 8), 0.6, 1),
    harvestable("rock_chunk", at(VX + 18, VZ + 14), 0.3, 1),
    harvestable("mossy_rock_chunk", at(VX - 16, VZ + 14), 1.0, 1),
    harvestable("woods_grass_bush", at(VX - 14, VZ - 16), 0.2, 1),
  ];

  // Vendors + guards — chat personalities via npcId; patrol for pathfinding demos
  const npcs: NpcObject[] = [
    npc("village_butcher", at(VX + 8, VZ - 2), {
      npcId: "butcher",
      yaw: Math.PI,
      behavior: "patrol",
      patrolRadius: 6,
      patrolSpeed: 1.4,
    }),
    npc("village_jeweller", at(VX - 8, VZ), {
      npcId: "jeweller",
      yaw: Math.PI * 0.5,
      behavior: "idle",
    }),
    npc("village_pub_landlord", at(VX + 2, VZ + 6), {
      npcId: "barkeep",
      yaw: Math.PI,
      behavior: "idle",
    }),
    npc("village_old_man", at(VX - 5, VZ - 9), {
      npcId: "blacksmith",
      yaw: 0,
      behavior: "idle",
    }),
    npc("village_young_man", at(VX + 10, VZ - 6), {
      npcId: "trader",
      yaw: -Math.PI * 0.4,
      behavior: "idle",
    }),
    npc("village_market_woman", at(VX + 6, VZ + 2), {
      npcId: "trader",
      yaw: Math.PI * 1.2,
      behavior: "patrol",
      patrolRadius: 5,
      patrolSpeed: 1.2,
    }),
    // Guards + helpers
    npc("knight", at(VX - 14, VZ - 4), { yaw: Math.PI / 2, behavior: "idle" }),
    npc("ranger_captain", at(VX + 14, VZ - 4), {
      yaw: -Math.PI / 2,
      behavior: "idle",
    }),
    npc("village_old_man", at(VX, VZ + 10), {
      npcId: "explorer",
      yaw: Math.PI,
      behavior: "idle",
    }),
    // Light fauna
    npc("pig", at(VX - 12, VZ + 8), { yaw: 0.4 }),
    npc("sheep", at(VX + 12, VZ + 10), { yaw: -0.8 }),
    npc("chicken", at(VX - 4, VZ + 12), { yaw: 0.2 }),
    npc("horse", at(VX + 16, VZ + 4), { yaw: 1.1 }),
    // Water life
    npc("axolotl", at(VX + 28, VZ + 32, WY), { yaw: 0.3 }),
    npc("glow_squid", at(VX - 24, VZ + 34, WY - 1), { yaw: 1.1 }),
  ];

  // Pathfinding routes: plaza → dock → boat (NPC path behavior / unit orders)
  const pathYardToDock: PathObject = {
    id: nextId("path"),
    kind: "path",
    loop: true,
    speed: 1.6,
    waypoints: [
      at(VX, VZ - 2),
      at(VX + 8, VZ + 8),
      at(VX + 14, VZ + 18),
      at(VX + 20, VZ + 28),
      at(VX + 14, VZ + 18),
      at(VX + 8, VZ + 8),
    ],
  };
  const pathShopLoop: PathObject = {
    id: nextId("path"),
    kind: "path",
    loop: true,
    speed: 1.2,
    waypoints: [
      at(VX - 6, VZ - 2),
      at(VX + 6, VZ - 2),
      at(VX + 6, VZ + 6),
      at(VX - 6, VZ + 6),
    ],
  };

  // Link butcher to yard→dock path for pathfinding tests
  const butcher = npcs.find((n) => n.npcId === "butcher");
  if (butcher) {
    butcher.behavior = "path";
    butcher.pathId = pathYardToDock.id;
    butcher.speed = 1.5;
  }
  const market = npcs.find((n) => n.model === "village_market_woman");
  if (market) {
    market.behavior = "path";
    market.pathId = pathShopLoop.id;
    market.speed = 1.1;
  }

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs,
    props,
    harvestables,
    paths: [pathYardToDock, pathShopLoop],
    spawn: { x: VX, y: Y, z: VZ - 14 },
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Water Taiga Village",
    createdAt: Date.now(),
    world: { seed: 17001, chunkIdx: 4, tod: 10 },
    scene,
  };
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
    // Chatty villagers (TVS pack meshes + chat personality from npcs.ts).
    npc("village_old_man", at(38, 62), { npcId: "blacksmith", yaw: -Math.PI / 2 }),
    npc("village_market_woman", at(48, 56), { npcId: "trader", yaw: Math.PI }),
    npc("priest", at(52, 68), { npcId: "librarian", yaw: -Math.PI / 2 }),
    npc("ranger_hooded", at(44, 72), { npcId: "explorer", yaw: 0 }),
    npc("witch", at(56, 74), { npcId: "witch", yaw: Math.PI / 2 }),
    // Village guards (static villager models, no chat).
    npc("knight", at(34, 64), { yaw: Math.PI / 2 }),
    npc("knight_archer", at(60, 64), { yaw: -Math.PI / 2 }),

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
    // Working blacksmith by the spawn (vox→glb pack; forge/anvil/bench usable).
    prop("forge", at(36, 60), Math.PI / 2),
    prop("anvil", at(38, 60), Math.PI / 2),
    prop("workbench", at(40, 60), 0),
    prop("workbench_advanced", at(42, 58), 0),
    prop("grindstone", at(34, 60), Math.PI / 2),
    prop("bellow", at(35, 58), Math.PI / 2),
    prop("weapon_rack", at(36, 58), 0),
    prop("crate", at(39, 58), 0.2),
    prop("barrel_water", at(41, 60), 0),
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
    // Naval cannon on the lakeshore — Press E to fire (cannon.glb)
    prop("cannon", at(82, 56), Math.PI * 0.75),
    prop("rowboat", at(86, 58), 0.2),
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

/**
 * Wrap a (normalized) DungeonSpec into a loadable WorldFile, picking the
 * smallest chunk that fits the dungeon's grid footprint (grid cells × cellSize)
 * so a generated dungeon of any size loads without spilling past the world edge.
 * Used by the AI Dungeon Forge — the spec it gets has already been clamped
 * server-side, but we still size the world defensively from the actual grid.
 */
export function buildDungeonWorldFile(
  name: string,
  spec: DungeonSpec,
  seed = Math.floor(Math.random() * 1_000_000),
): WorldFile {
  // Mirror voxelEngine's CHUNK_SIZES (kept inline to avoid importing the whole
  // engine module just for the size ladder).
  const chunkSizes = [16, 32, 64, 96, 128, 256, 512, 1024];
  const rows = spec.cells.length;
  const cols = spec.cells.reduce((m, r) => Math.max(m, r.length), 1);
  const footprint = Math.max(rows, cols) * spec.cellSize;
  let chunkIdx = chunkSizes.findIndex((s) => s >= footprint);
  if (chunkIdx === -1) chunkIdx = chunkSizes.length - 1;
  return buildDungeonFile(name, spec, { seed, chunkIdx, tod: 0 });
}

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

/* --------------------------- Pirate Test Island --------------------------- */
/**
 * Dual-island home + practice sandbox for grudge6 / RTS production tests.
 *
 * Island A (home): cleaned pirate shell, dock raft + boat, buildings, harvest.
 * Ocean channel: sail / steer / sit / bob physics (Tactical Infinity feel).
 * Island B (tropical practice): second shell for crossings + richer reward nodes.
 *
 * Raft progression: home_raft → sails/chest/cannon → upgraded_raft (QuickCraft).
 * Modular island roles: home | practice | event | reward | sink_salvage.
 */
function buildPirateTestIsland(): WorldFile {
  _seq = 0;
  const G = 48;
  const Y = G + 1;
  // 256 arena — room for home island + ocean + tropical practice island
  const CHUNK = 256;
  const HOME = { x: 72, z: 72 }; // home island center
  const TROP = { x: 188, z: 180 }; // tropical practice center

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: 8,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 3,
    oreLayers: 1,
    // Wide ocean channel between the two islands (sail practice)
    water: { x: 48, z: 110, w: 160, l: 56, depth: 22 },
    floorBlock: "sand",
    wallBlock: "stone",
    grassField: true,
    grassCenter: { x: HOME.x, z: HOME.z - 4 },
    grassHalfExtents: { x: 26, z: 22 },
  };

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });
  // water surface Y for floating craft (arena pool surface = G - 2)
  const WY = G - 1;

  // Home meadow grass ellipse
  const blockEdits: BlockEdit[] = [];
  for (let z = HOME.z - 28; z <= HOME.z + 24; z++) {
    for (let x = HOME.x - 30; x <= HOME.x + 30; x++) {
      const dx = (x - HOME.x) / 28;
      const dz = (z - (HOME.z - 4)) / 22;
      if (dx * dx + dz * dz > 1) continue;
      if (Math.abs(x - HOME.x) <= 2 && z >= HOME.z - 10 && z <= HOME.z + 12)
        continue;
      blockEdits.push({ x, y: G, z, type: "grass" });
    }
  }
  // Tropical practice pad (smaller grass island east/south)
  for (let z = TROP.z - 16; z <= TROP.z + 16; z++) {
    for (let x = TROP.x - 18; x <= TROP.x + 18; x++) {
      const dx = (x - TROP.x) / 18;
      const dz = (z - TROP.z) / 16;
      if (dx * dx + dz * dz > 1) continue;
      blockEdits.push({ x, y: G, z, type: "grass" });
    }
  }

  // Home beach palms
  const palmSpots: { x: number; z: number; yaw: number }[] = [
    { x: HOME.x - 36, z: HOME.z - 28, yaw: 0.4 },
    { x: HOME.x - 28, z: HOME.z + 30, yaw: -0.5 },
    { x: HOME.x + 34, z: HOME.z - 26, yaw: 1.1 },
    { x: HOME.x + 28, z: HOME.z + 28, yaw: -0.8 },
    { x: HOME.x - 10, z: HOME.z - 34, yaw: 0.2 },
    { x: HOME.x + 12, z: HOME.z - 34, yaw: -0.3 },
    { x: HOME.x - 8, z: HOME.z + 36, yaw: 1.6 },
    { x: HOME.x + 14, z: HOME.z + 36, yaw: 2.2 },
    { x: HOME.x - 40, z: HOME.z, yaw: 0.9 },
    { x: HOME.x + 40, z: HOME.z + 4, yaw: -1.2 },
  ];

  // Tropical island palms (sail destination)
  const tropPalms: { x: number; z: number; yaw: number }[] = [
    { x: TROP.x - 14, z: TROP.z - 12, yaw: 0.3 },
    { x: TROP.x + 12, z: TROP.z - 10, yaw: -0.7 },
    { x: TROP.x - 10, z: TROP.z + 14, yaw: 1.4 },
    { x: TROP.x + 14, z: TROP.z + 12, yaw: 2.1 },
    { x: TROP.x, z: TROP.z - 16, yaw: 0.1 },
    { x: TROP.x + 4, z: TROP.z + 16, yaw: -1.5 },
  ];

  // Home + tropical rock seeds (stylised_rocks + woods pack harvest defs)
  const rockSpots: {
    x: number;
    z: number;
    yaw: number;
    scale: number;
    def: string;
    prop: string;
  }[] = [
    { x: HOME.x - 20, z: HOME.z - 16, yaw: 0.3, scale: 0.85, def: "rock_chunk", prop: "plain_rock" },
    { x: HOME.x - 8, z: HOME.z - 28, yaw: 1.1, scale: 1, def: "mossy_rock_chunk", prop: "mossy_rock" },
    { x: HOME.x + 22, z: HOME.z - 18, yaw: 2.0, scale: 0.9, def: "rock_chunk", prop: "plain_rock" },
    { x: HOME.x + 26, z: HOME.z + 10, yaw: 0.6, scale: 1.1, def: "woods_boulder", prop: "woods_boulder" },
    { x: HOME.x - 18, z: HOME.z + 20, yaw: -0.4, scale: 0.95, def: "mossy_rock_chunk", prop: "mossy_rock" },
    { x: HOME.x + 16, z: HOME.z + 24, yaw: 1.4, scale: 1, def: "rock_chunk", prop: "plain_rock" },
    { x: HOME.x - 24, z: HOME.z + 6, yaw: 0.8, scale: 0.9, def: "woods_boulder", prop: "woods_boulder" },
    { x: HOME.x + 8, z: HOME.z - 22, yaw: -1.1, scale: 1.05, def: "mossy_rock_chunk", prop: "mossy_rock" },
    { x: TROP.x - 8, z: TROP.z - 6, yaw: 0.5, scale: 0.9, def: "rock_chunk", prop: "plain_rock" },
    { x: TROP.x + 10, z: TROP.z + 4, yaw: -0.9, scale: 1.05, def: "rock_chunk", prop: "plain_rock" },
    { x: TROP.x - 4, z: TROP.z + 10, yaw: 1.2, scale: 0.8, def: "woods_boulder", prop: "woods_boulder" },
    { x: TROP.x + 6, z: TROP.z - 12, yaw: 0.2, scale: 0.95, def: "mossy_rock_chunk", prop: "mossy_rock" },
  ];
  const foliageSpots: { x: number; z: number; yaw: number }[] = [
    { x: HOME.x - 12, z: HOME.z + 14, yaw: 0.2 },
    { x: HOME.x + 14, z: HOME.z + 8, yaw: -0.5 },
    { x: HOME.x - 6, z: HOME.z - 14, yaw: 1.0 },
    { x: TROP.x - 12, z: TROP.z + 8, yaw: 0.4 },
  ];

  const canopySpots: { x: number; z: number; model: string; yaw: number }[] = [
    { x: HOME.x - 14, z: HOME.z - 6, model: "tvs_tree", yaw: 0.4 },
    { x: HOME.x + 12, z: HOME.z - 8, model: "tvs_tree2", yaw: -0.6 },
    { x: HOME.x, z: HOME.z + 10, model: "tvs_tree", yaw: 1.2 },
    { x: HOME.x - 10, z: HOME.z + 4, model: "apple_tree", yaw: 0.1 },
    { x: HOME.x + 10, z: HOME.z + 6, model: "lemon_tree", yaw: -0.9 },
  ];

  // NO full-map shell GLBs (pirate/tropical/sector) — those were walk-through
  // “maps on map”. Playable map = solid voxels + real water + props only.
  const props: PropObject[] = [
    // Shore sand mounds
    prop("sand1", at(HOME.x + 30, HOME.z + 20), 0.2, 1.1),
    prop("sand2", at(HOME.x + 34, HOME.z + 8), -0.5, 1),
    prop("sand1", at(HOME.x - 32, HOME.z - 10), 1.0, 0.9),
    prop("sand2", at(TROP.x - 16, TROP.z - 8), 0.4, 1.05),
    // Beach palms (home + tropical)
    ...palmSpots.map((p) => prop("palm", at(p.x, p.z), p.yaw, 1)),
    ...tropPalms.map((p) => prop("palm", at(p.x, p.z), p.yaw, 1)),
    ...rockSpots.map((r) => prop(r.prop, at(r.x, r.z), r.yaw, r.scale)),
    ...foliageSpots.map((f) => prop("woods_grass_bush", at(f.x, f.z), f.yaw, 1)),
    ...canopySpots.map((c) => prop(c.model, at(c.x, c.z), c.yaw, 1)),
    // RTS / warlords buildings on home pad
    prop("survival_house", at(HOME.x - 12, HOME.z - 4), Math.PI / 6, 1),
    prop("wood_shop", at(HOME.x + 14, HOME.z + 12), -Math.PI / 4, 1),
    prop("farm_barn", at(HOME.x - 18, HOME.z + 12), Math.PI / 2, 1),
    prop("castle_tower", at(HOME.x + 20, HOME.z - 10), 0, 0.85),
    prop("building", at(HOME.x, HOME.z - 16), Math.PI, 1),
    // Defensive shore battery
    prop("cannon", at(HOME.x + 8, HOME.z + 28), Math.PI * 0.95, 1),
    prop("cannon", at(HOME.x - 6, HOME.z + 30), Math.PI * 1.05, 1),
    // Craft / land-height tools stations
    prop("forge", at(HOME.x - 6, HOME.z + 2), Math.PI / 2),
    prop("anvil", at(HOME.x - 4, HOME.z + 2), Math.PI / 2),
    prop("workbench_advanced", at(HOME.x - 2, HOME.z + 4), 0),
    prop("campfire", at(HOME.x, HOME.z), 0),
    prop("torch", at(HOME.x - 10, HOME.z - 8)),
    prop("torch", at(HOME.x + 10, HOME.z + 4)),
    prop("chest", at(HOME.x - 2, HOME.z - 2), 0.5),
    // --- Dock: starter raft + first boat (from pirates pack extracts) ---
    prop("home_raft", at(HOME.x + 18, HOME.z + 38, WY), 0.2, 1),
    prop("dock_boat", at(HOME.x + 28, HOME.z + 42, WY), -0.35, 1),
    // Viking fisherman dock town prefab — neutral NPC pathfinding yard→dock→boat
    prop("viking_fisherman_house", at(HOME.x + 22, HOME.z + 30, Y - 1), Math.PI * 0.9, 1),
    // Elven treehouse sample on tropical practice (Fabled / event preview)
    prop("elven_treehouse", at(TROP.x - 18, TROP.z + 10, Y - 1), Math.PI * 0.25, 1),
    // Fully upgraded raft sample on tropical dock (target after QuickCraft)
    // Far from home spawn → enemy watercraft AI (hostile flotilla)
    prop("upgraded_raft", at(TROP.x - 12, TROP.z - 22, WY), Math.PI * 0.6, 1),
    // Hostile patrol boat mid-channel (aggro when player sails)
    prop("dock_boat", at(130, 145, WY), Math.PI * 0.2, 1),
    // Mid-tier rowboat on ocean for comparison (friendly / practice)
    prop("rowboat", at(HOME.x + 40, HOME.z + 50, WY), 0.4, 1),
    // Green belt (redwood 4–8 m, plants pack) — not full-map shells
    prop("redwood_tree", at(HOME.x - 22, HOME.z + 4), 0.2, 1),
    prop("redwood_tree", at(HOME.x + 18, HOME.z + 14), -0.8, 1),
    prop("green_plant", at(HOME.x - 8, HOME.z + 12), 0.1, 1),
    prop("green_plant", at(HOME.x + 6, HOME.z + 14), 0.6, 1),
    prop("shallowstead_pirate_tavern", at(HOME.x + 8, HOME.z - 20), Math.PI, 1),
  ];

  const harvestables: HarvestableObject[] = [
    ...palmSpots.map((p) => harvestable("palm_tree", at(p.x, p.z), p.yaw, 1)),
    ...tropPalms.map((p) => harvestable("palm_tree", at(p.x, p.z), p.yaw, 1)),
    ...rockSpots.map((r) => harvestable(r.def, at(r.x, r.z), r.yaw, r.scale)),
    ...foliageSpots.map((f) =>
      harvestable("woods_grass_bush", at(f.x, f.z), f.yaw, 1),
    ),
    harvestable("berry_bush", at(HOME.x - 6, HOME.z + 8), 0, 1),
    harvestable("berry_bush", at(HOME.x + 6, HOME.z + 10), 0.5, 1),
    harvestable("beach_scrap", at(HOME.x + 24, HOME.z + 34, Y), 0, 1),
    harvestable("beach_scrap", at(HOME.x + 32, HOME.z + 36, Y), 0.8, 1),
    // Reward-tier harvest on tropical practice (sink-island concept)
    harvestable("iron_ore_node", at(TROP.x - 6, TROP.z + 2), 0.3, 1),
    harvestable("gold_ore_node", at(TROP.x + 8, TROP.z - 4), 1.1, 1),
    harvestable("herb_moonpetal", at(TROP.x, TROP.z + 6), 0, 1),
  ];

  const npcs: NpcObject[] = [
    // Grudge / RTS stand-ins on home pad
    // TVS showcase packs (same keys as modelCatalog / villagers VILLAGER_MODELS)
    npc("crusader", at(HOME.x, HOME.z - 6), { yaw: Math.PI, behavior: "idle" }),
    npc("ranger_captain", at(HOME.x + 4, HOME.z - 6), {
      yaw: Math.PI,
      behavior: "idle",
    }),
    npc("knight", at(HOME.x - 10, HOME.z), {
      yaw: Math.PI / 2,
      behavior: "idle",
    }),
    npc("knight_archer", at(HOME.x + 10, HOME.z - 2), {
      yaw: -Math.PI / 2,
      behavior: "idle",
    }),
    npc("village_butcher", at(HOME.x, HOME.z - 10), {
      npcId: "blacksmith",
      yaw: 0,
      behavior: "idle",
    }),
    // light fauna
    npc("pig", at(HOME.x - 14, HOME.z + 8), { yaw: 0.5 }),
    npc("chicken", at(HOME.x + 8, HOME.z + 6), { yaw: -0.3 }),
    npc("horse", at(HOME.x - 16, HOME.z + 2), { yaw: 1.1 }),
  ];

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs,
    props: stripRealmShellProps(props),
    harvestables,
    blockEdits,
    spawn: { x: HOME.x, y: Y, z: HOME.z - 8 },
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Pirate Test Island",
    createdAt: Date.now(),
    // chunkIdx 5 = 256 (CHUNK_SIZES ladder)
    world: { seed: 424242, chunkIdx: 5, tod: 11 },
    scene,
  };
}

/**
 * Turtle Islands event — A'Tuin disc rises from water (runtime anim).
 * Map seeds: turtle shell + arena3 pad + treasure/boss/crystal nodes on disc.
 */
function buildTurtleIslandEvent(): WorldFile {
  _seq = 0;
  const G = 48;
  const Y = G + 1;
  const C = 128; // 256 arena — room for turtle disc + water
  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: 6,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 2,
    oreLayers: 1,
    water: { x: C - 40, z: C - 40, w: 80, l: 80, depth: 20 },
    floorBlock: "sand",
    wallBlock: "stone",
    grassField: false,
  };
  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });
  const WY = G - 2;

  // Disc-local pads (mirrored from turtleEvent.ts) around map center
  const pads = [
    { id: "north_spire", x: 0, z: 12, treasure: 2, boss: false, nodes: ["crystal_node", "rare_ore_node", "gold_ore_node"] },
    { id: "east_vault", x: 14, z: 2, treasure: 3, boss: false, nodes: ["gold_ore_node", "iron_ore_node"] },
    { id: "south_boss", x: 0, z: -13, treasure: 1, boss: true, nodes: ["crystal_node", "rare_ore_node"] },
    { id: "west_garden", x: -13, z: 0, treasure: 1, boss: false, nodes: ["herb_moonpetal", "berry_bush", "crystal_node"] },
    { id: "center_altar", x: 0, z: 0, treasure: 1, boss: true, nodes: ["rare_ore_node", "crystal_node", "gold_ore_node"] },
  ] as const;

  // No turtle_event / arena3 full-map shells (walk-through multi-maps).
  // Voxel arena + water bay + harvest pads are the play map.
  const props: PropObject[] = [
    prop("home_raft", at(C - 30, C + 28, WY), 0.3, 1),
    prop("dock_boat", at(C - 36, C + 32, WY), -0.5, 1),
    prop("campfire", at(C - 20, C + 18), 0),
    prop("chest", at(C - 18, C + 16), 0.4),
  ];

  const harvestables: HarvestableObject[] = [];
  const npcs: NpcObject[] = [
    npc("crusader", at(C - 22, C + 20), { yaw: Math.PI, behavior: "idle" }),
  ];

  for (const pad of pads) {
    const px = C + pad.x;
    const pz = C + pad.z;
    // Bonus resource nodes
    pad.nodes.forEach((defId, i) => {
      const a = (i / pad.nodes.length) * Math.PI * 2;
      harvestables.push(
        harvestable(defId, at(px + Math.cos(a) * 2.5, pz + Math.sin(a) * 2.5), a, 1),
      );
    });
    // Treasures
    for (let t = 0; t < pad.treasure; t++) {
      const a = t * 1.9;
      props.push(
        prop("chest", at(px + Math.cos(a) * 1.5, pz + Math.sin(a) * 1.5), a, 1),
      );
    }
    // Bosses
    if (pad.boss) {
      npcs.push(
        npc(pad.id === "center_altar" ? "master_wizard" : "knight_champion", at(px, pz), {
          yaw: 0,
          scale: pad.id === "center_altar" ? 2.8 : 2.2,
          npcId: pad.id === "center_altar" ? "disc_tyrant" : "shell_warden",
          behavior: "boss",
        }),
      );
    }
  }

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    props,
    harvestables,
    npcs,
    spawn: { x: C - 28, y: Y, z: C + 22 },
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Event · Turtle Islands",
    createdAt: Date.now(),
    world: { seed: 44001, chunkIdx: 5, tod: 14 },
    scene,
  };
}

/* ---------------------- Sector / lobby / event maps --------------------- */
/**
 * Lightweight sandbox arenas for ocean sectors, lobby hub, events, instances.
 * shellModel is **lobby identity only** — never placed as a play prop
 * (walk-through “maps on map”). Play = solid genArena + voxel water + props.
 */
function buildFleetShellMap(opts: {
  name: string;
  shellModel: string;
  seed: number;
  floor?: string;
  harvestRich?: boolean;
  withRaft?: boolean;
  /** Extra landmark (e.g. pirate tavern) */
  landmarkModel?: string;
  /** Scatter redwood trees 4–8 m + green plants */
  greenScatter?: boolean;
  beach?: boolean;
  /** Seed-unique water/relief/hostiles from mapIdentity */
  identity?: MapIdentity;
}): WorldFile {
  _seq = 0;
  const id =
    opts.identity ??
    mapIdentityFor(opts.seed, opts.shellModel, {
      floor: (opts.floor as MapFloor) || undefined,
      harvestRich: opts.harvestRich,
      withRaft: opts.withRaft,
      grass: opts.greenScatter,
      landmarkModel: opts.landmarkModel,
    });
  const G = 48;
  const Y = G + 1;
  const C = 64; // 128 arena center
  void opts.shellModel; // lobby card identity — not a play prop
  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: id.wallHeight,
    wallThickness: id.wallThickness,
    bedrockLayers: 1,
    stoneLayers: 2 + Math.floor((opts.seed % 3)),
    oreLayers: id.harvestRich ? 1 : 0,
    water: id.waterOffset,
    floorBlock: opts.floor ?? id.floor,
    wallBlock: id.wall,
    grassField: id.grass,
    grassCenter: {
      x: C - 8 + (opts.seed % 7) - 3,
      z: C + (opts.seed % 5) - 2,
    },
    grassHalfExtents: {
      x: 14 + (opts.seed % 8),
      z: 12 + (opts.seed % 6),
    },
    // Seed-unique cover pillars so layouts aren't one flat box
    pillars: [
      {
        x: C - 10 - (opts.seed % 4),
        z: C + 6 + (opts.seed % 3),
        r: 1,
        height: 3 + (opts.seed % 3),
      },
      {
        x: C + 12 + (opts.seed % 3),
        z: C - 8,
        r: 1,
        height: 4 + (opts.seed % 2),
      },
    ],
  };
  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });
  const WY = G - 1;

  // Seed-rotated palm ring so sectors don't share prop layouts
  const palmBase = (opts.seed * 17) % 360;
  const palms = [0, 90, 180, 270].map((deg, i) => {
    const rad = ((palmBase + deg) * Math.PI) / 180;
    const dist = 16 + (i % 2) * 4 + (opts.seed % 3);
    return [
      Math.round(C + Math.cos(rad) * dist),
      Math.round(C + Math.sin(rad) * dist),
    ] as const;
  });
  // Sector / event / lobby shell harvest seeds from stylised + woods packs
  const rocks: {
    x: number;
    z: number;
    def: string;
    prop: string;
    scale: number;
  }[] = [
    { x: C - 10, z: C - 8, def: "rock_chunk", prop: "plain_rock", scale: 0.9 },
    { x: C + 6, z: C + 4, def: "mossy_rock_chunk", prop: "mossy_rock", scale: 1 },
    { x: C - 4, z: C + 12, def: "woods_boulder", prop: "woods_boulder", scale: 0.95 },
    { x: C + 12, z: C - 6, def: "rock_chunk", prop: "plain_rock", scale: 0.85 },
    { x: C - 14, z: C + 8, def: "mossy_rock_chunk", prop: "mossy_rock", scale: 1.05 },
  ];
  const bushes = [
    [C - 8, C + 2],
    [C + 4, C - 10],
  ] as const;
  // Redwood stand (4–8 m) + plants_asset_set green scatter
  const redwoods = opts.greenScatter !== false
    ? [
        [C - 18, C - 6],
        [C - 12, C + 10],
        [C + 10, C + 8],
        [C + 2, C - 14],
      ] as const
    : [];
  const greenPlants = opts.greenScatter !== false
    ? [
        [C - 6, C + 6],
        [C + 8, C - 4],
        [C - 2, C - 8],
        [C + 4, C + 12],
        [C - 16, C + 2],
        [C + 14, C + 2],
      ] as const
    : [];

  // NO full-map shell prop — solid voxels are the map
  const props: PropObject[] = [
    ...palms.map(([x, z], i) => prop("palm", at(x, z), i * 0.7, 1)),
    ...rocks.map((r, i) => prop(r.prop, at(r.x, r.z), i, r.scale)),
    ...bushes.map(([x, z], i) => prop("woods_grass_bush", at(x, z), i * 0.4, 1)),
    // Tall redwoods (modelCatalog redwood_tree → 4–8 m target)
    ...redwoods.map(([x, z], i) => prop("redwood_tree", at(x, z), i * 0.9, 1)),
    ...greenPlants.map(([x, z], i) => prop("green_plant", at(x, z), i * 0.5, 1)),
    // Florida understory (ferns / palm plants) on green pads
    ...greenPlants.slice(0, 3).map(([x, z], i) =>
      prop("florida_fern", at(x + 1.2, z - 0.8), i * 0.4, 1),
    ),
    prop("florida_palm_plant", at(C + 6, C - 8), 0.3, 1),
    // Nature pack vol.1 trees + ivy polish on structures
    prop("nature_tree_vol1", at(C - 20, C + 4), 0.5, 1),
    prop("nature_tree_vol1", at(C + 14, C + 6), -0.3, 1),
    prop("gameready_ivy", at(C - 13, C + 3), 0.2, 1),
    // Faction blacksmith yard — local blacksmith pack only.
    // (smeltery_setup CDN GLB not on R2 yet — do not request missing assets)
    prop("blacksmith_stand", at(C - 16, C + 6), Math.PI / 4, 0.9),
    prop("forge", at(C - 14, C + 2), Math.PI / 2),
    prop("forge_02", at(C - 18, C + 2), -Math.PI / 2),
    prop("workbench", at(C - 13, C + 4), 0),
    prop("workbench_advanced", at(C - 11, C + 4), 0),
    prop("anvil", at(C - 14, C + 4), Math.PI / 2),
    prop("grindstone", at(C - 16, C + 3), Math.PI / 2),
    prop("weapon_rack", at(C - 10, C + 5), 0),
    prop("shelving_unit", at(C - 9, C + 3), -0.3),
    prop("campfire", at(C - 12, C)),
    prop("chest", at(C - 10, C + 2), 0.3),
    prop("crate", at(C - 11, C + 1), 0.2),
  ];
  if (opts.beach) {
    // Shallow beach flora — use shipped Florida pack (alien_plants_kit not on CDN)
    props.push(prop("florida_fern", at(C + 16, C + 18), 0.1, 0.9));
    props.push(prop("florida_palm_plant", at(C + 20, C + 14), 1.2, 1.1));
    props.push(prop("florida_fern", at(C + 12, C + 22), 2.0, 0.85));
  }
  if (opts.landmarkModel) {
    props.push(prop(opts.landmarkModel, at(C + 6, C + 2), -Math.PI / 5, 1));
  }
  if (opts.withRaft) {
    props.push(prop("home_raft", at(C + 18, C + 20, WY), 0.2, 1));
    props.push(prop("dock_boat", at(C + 24, C + 22, WY), -0.4, 1));
  }

  const harvestables: HarvestableObject[] = [
    ...palms.map(([x, z], i) => harvestable("palm_tree", at(x, z), i * 0.5, 1)),
    ...rocks.map((r, i) => harvestable(r.def, at(r.x, r.z), i, r.scale)),
    ...bushes.map(([x, z], i) =>
      harvestable("woods_grass_bush", at(x, z), i * 0.3, 1),
    ),
    // Redwoods harvest as oak_tree / pine stand-ins until dedicated def
    ...redwoods.map(([x, z], i) =>
      harvestable("redwood_tree", at(x, z), i * 0.4, 1),
    ),
    ...greenPlants.map(([x, z], i) =>
      harvestable("green_plant", at(x, z), i * 0.3, 1),
    ),
  ];
  if (opts.harvestRich) {
    harvestables.push(
      harvestable("iron_ore_node", at(C - 6, C + 8), 0, 1),
      harvestable("gold_ore_node", at(C + 2, C + 10), 0.5, 1),
      harvestable("berry_bush", at(C - 8, C - 2), 0, 1),
      harvestable("woods_boulder", at(C + 10, C + 10), 0.7, 1),
    );
  }

  // Friendly vendors + optional hostiles (pathfind + attack in Play)
  const npcs: NpcObject[] = [
    npc("crusader", at(C - 12, C - 4), {
      yaw: Math.PI,
      behavior: "patrol",
      patrolRadius: 5,
      patrolSpeed: 1.2,
    }),
    npc("village_chef", at(C - 10, C - 6), {
      npcId: "trader",
      yaw: 0,
      behavior: "idle",
    }),
  ];
  const hostileModels = ["warlock", "knight_helm_down", "knight_archer"];
  for (let h = 0; h < id.hostiles; h++) {
    const ang = (h / Math.max(1, id.hostiles)) * Math.PI * 2 + opts.seed * 0.01;
    const dist = 14 + h * 3;
    npcs.push(
      npc(
        hostileModels[h % hostileModels.length]!,
        at(C + Math.cos(ang) * dist, C + Math.sin(ang) * dist),
        {
          yaw: ang + Math.PI,
          behavior: "enemy",
          npcId: h === 0 ? "shell_warden" : "bandit",
          scale: 1 + h * 0.05,
        },
      ),
    );
  }

  // Pathfinding demo routes (dock ↔ plaza) for allies/path movers
  const paths: PathObject[] = [
    {
      id: nextId("path"),
      kind: "path",
      loop: true,
      speed: 1.4,
      waypoints: [
        { x: C - 14, y: Y, z: C - 8 },
        { x: C - 8, y: Y, z: C },
        { x: C + 10, y: Y, z: C + 10 },
        {
          x: id.waterOffset.x + id.waterOffset.w / 2,
          y: Y,
          z: id.waterOffset.z + 2,
        },
      ],
    },
  ];

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    props: stripRealmShellProps(props),
    harvestables,
    npcs,
    paths,
    spawn: { x: C - 14, y: Y, z: C - 8 },
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: opts.name,
    createdAt: Date.now(),
    world: { seed: opts.seed, chunkIdx: 4, tod: id.tod },
    scene,
  };
}

function sectorTemplate(
  index: number,
  _legacyModelKey: string,
  name: string,
  blurbExtra: string,
  _harvestRich = false,
  _extra?: {
    landmarkModel?: string;
    floor?: string;
    beach?: boolean;
    greenScatter?: boolean;
  },
): MapTemplate {
  const seed = 50000 + index * 97;
  const identity = sectorMapIdentity(index);
  const shell = SECTOR_SHELL_BY_INDEX[index] ?? identity.shellModel;
  return {
    id: `sector-${String(index).padStart(2, "0")}`,
    name: `Sector ${index} · ${name}`,
    blurb: `${blurbExtra} Unique fleet shell \`${shell}\` · seed ${seed}.`,
    size: "Sector · 128",
    group: "sector",
    icon: "🌊",
    kit: "island",
    seedLabel: seed,
    build: () =>
      buildFleetShellMap({
        name: `Sector ${index} · ${name}`,
        shellModel: shell,
        seed,
        harvestRich: identity.harvestRich,
        withRaft: identity.withRaft,
        landmarkModel: identity.landmarkModel,
        floor: identity.floor,
        beach: identity.floor === "sand",
        greenScatter: identity.grass,
        identity,
      }),
  };
}

/* -------------------- Minecraft-style survival seed worlds ------------------- */
/**
 * Procedural seed world: no `scene.map` → engine genWorld (biomes, caves, ore).
 * Places a tiny survival camp near map center so the first night is playable.
 * Seeds are fixed so the same lobby button always opens the same terrain.
 */
function buildSurvivalSeed(opts: {
  name: string;
  seed: number;
  /** chunkIdx on CHUNK_SIZES ladder — 4=128, 5=256, 6=512 */
  chunkIdx?: number;
  tod?: number;
  /** Extra surface props (camp variants). */
  coastal?: boolean;
}): WorldFile {
  _seq = 0;
  // Procedural height varies; spawn Y is corrected by the engine on terrain.
  // Center of a 128/256 window is a stable landmark for props.
  const size = [16, 32, 64, 96, 128, 256, 512, 1024][opts.chunkIdx ?? 4] ?? 128;
  const C = Math.floor(size / 2);
  const Y = 52; // provisional; engine snaps to surface under spawn

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });

  const props: PropObject[] = [
    prop("campfire", at(C + 2, C - 1), 0),
    prop("chest", at(C + 3, C + 1), 0.4),
    prop("workbench_advanced", at(C - 2, C + 1), 0),
    prop("torch", at(C, C - 2), 0),
    prop("torch", at(C + 4, C + 2), 0),
  ];
  if (opts.coastal) {
    props.push(prop("rowboat", at(C + 10, C + 8, Y - 2), 0.3));
  }

  const harvestables: HarvestableObject[] = [
    harvestable("oak_tree", at(C - 6, C + 4), 0.2, 1),
    harvestable("oak_tree", at(C + 8, C - 5), -0.5, 1),
    harvestable("rock_chunk", at(C - 3, C - 6), 0.8, 0.9),
    harvestable("berry_bush", at(C + 5, C + 5), 0.1, 1),
  ];

  const scene: SceneDoc = {
    ...emptyScene(),
    // No map → infinite procedural terrain for this seed window
    map: null,
    props,
    harvestables,
    spawn: { x: C, y: Y, z: C },
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: opts.name,
    createdAt: Date.now(),
    world: {
      seed: opts.seed,
      chunkIdx: opts.chunkIdx ?? 4,
      tod: opts.tod ?? 8,
    },
    scene,
  };
}

function survivalTemplate(
  id: string,
  name: string,
  blurb: string,
  seed: number,
  opts?: { chunkIdx?: number; coastal?: boolean; sizeLabel?: string; icon?: string },
): MapTemplate {
  const chunkIdx = opts?.chunkIdx ?? 4;
  const blocks = [16, 32, 64, 96, 128, 256, 512, 1024][chunkIdx] ?? 128;
  return {
    id,
    name,
    blurb,
    size: opts?.sizeLabel ?? `Survival · ${blocks}`,
    group: "survival",
    icon: opts?.icon ?? "⛏️",
    kit: "survival",
    seedLabel: seed,
    build: () =>
      buildSurvivalSeed({
        name,
        seed,
        chunkIdx,
        coastal: opts?.coastal,
      }),
  };
}

/** Convert island prefabs → lobby MapTemplates (seed island system). */
function prefabToMapTemplate(p: IslandPrefab): MapTemplate {
  const kit = ISLAND_BIOME_KITS[p.archetype];
  return {
    id: p.id,
    name: p.name,
    blurb: p.blurb,
    size: kit.sizeLabel + (p.alwaysInWorld ? " · map pin" : ""),
    group: "islands",
    icon: p.icon ?? "🏝️",
    kit: p.archetype === "boss" ? "none" : "island",
    seedLabel: p.seed,
    build: () => buildPrefabIsland(p),
  };
}

/** Prefab seeds for world-map placement + lobby playtests. */
export const ISLAND_SEED_TEMPLATES: MapTemplate[] =
  ISLAND_PREFABS.map(prefabToMapTemplate);

/** God-aspect mountain-bowl islands (sector-ready; test in #/play?boss=). */
export const DRAGON_ISLAND_TEMPLATES: MapTemplate[] =
  listDragonIslandThemes().map((t) => ({
    id: dragonMapTemplateId(t.aspectId),
    name: t.name,
    blurb: t.blurb,
    size: t.chunkIdx >= 5 ? "Dragon · 256" : "Dragon · 128",
    group: "boss" as MapGroup,
    icon: t.icon,
    kit: "island" as MapKit,
    seedLabel: t.seed,
    build: () => buildDragonIslandWorldFile(t.aspectId),
  }));

/** Canonical default map for generic load / deploy assist / playtest. */
export const DEFAULT_LOBBY_MAP_ID = "water-taiga-village";

export const MAP_TEMPLATES: MapTemplate[] = [
  // —— DEFAULT lobby / deploy-test hub (first home pick) ——
  {
    id: DEFAULT_LOBBY_MAP_ID,
    name: "Water Taiga Village",
    blurb:
      "Default load map — SI-scaled water_taiga_village landmark, textured pad, pathfinding routes, E-interact stations & vendors, boats/cannon for deploy + gameplay testing.",
    size: "Lobby · 128",
    group: "home",
    icon: "🌲",
    kit: "island",
    seedLabel: 17001,
    build: buildWaterTaigaVillageLobby,
  },

  // —— Dragon roost islands (mountain bowl + harvest + boss pad) ——
  ...DRAGON_ISLAND_TEMPLATES,

  // —— Island seed prefabs (home / mountain / volcanic / tropical / plains / boss / event) ——
  ...ISLAND_SEED_TEMPLATES,

  // —— Minecraft-like survival seeds (procedural, fixed seeds) ——
  survivalTemplate(
    "survival-classic",
    "Survival · Classic",
    "Minecraft-style seed world — biomes, caves, ore, day/night. Starter camp + stone tools. Punch trees, dig, craft.",
    42,
    { chunkIdx: 4, icon: "🧊" },
  ),
  survivalTemplate(
    "survival-plains",
    "Survival · Open Plains",
    "Wide open seed for building. Same gen pipeline as Setup / Quick Play, fixed seed 70077.",
    70077,
    { chunkIdx: 4, icon: "🌾" },
  ),
  survivalTemplate(
    "survival-coast",
    "Survival · Coastline",
    "Coastal seed with a rowboat — explore shore biomes and shallow water.",
    202406,
    { chunkIdx: 5, coastal: true, sizeLabel: "Survival · 256", icon: "🏝️" },
  ),
  survivalTemplate(
    "survival-mountains",
    "Survival · High Peaks",
    "Rugged mountain seed — tall ranges, deep caves, snow lines. Bring torches.",
    133742,
    { chunkIdx: 5, sizeLabel: "Survival · 256", icon: "⛰️" },
  ),
  survivalTemplate(
    "survival-epic",
    "Survival · Epic Map",
    "Large 512-block window into the infinite seed field (MC 16×16 chunks). Long-haul exploration.",
    8675309,
    { chunkIdx: 6, sizeLabel: "Survival · 512", icon: "🗺️" },
  ),

  {
    id: "starter-village",
    name: "Starter Village",
    blurb:
      "A walled village with a lake, friendly villagers, farm & water animals, and a working forge. No falling off the edge.",
    size: "Medium · 128",
    group: "home",
    icon: "🏡",
    kit: "island",
    seedLabel: 70077,
    build: buildStarterVillage,
  },
  {
    id: "pirate-test-island",
    name: "Pirate Test Island",
    blurb:
      "Dual-island home + tropical sail target — dock raft/boat, upgraded raft, harvest & combat kits, buildings for grudge6 / RTS deployment tests. Ocean channel for steering + sit physics.",
    size: "Archipelago · 256",
    group: "home",
    icon: "🏴‍☠️",
    kit: "island",
    seedLabel: 424242,
    build: buildPirateTestIsland,
  },
  {
    id: "lobby-hub",
    name: "Lobby Hub",
    blurb: "Pre-game lobby island + docks — unique `lobby_hub_island` shell + character pad.",
    size: "Lobby · 128",
    group: "home",
    icon: "🏛️",
    kit: "island",
    seedLabel: 11001,
    build: () =>
      buildFleetShellMap({
        name: "Lobby Hub",
        shellModel: "lobby_hub_island",
        seed: 11001,
        floor: "grass",
        withRaft: true,
        identity: mapIdentityFor(11001, "lobby_hub_island", {
          floor: "grass",
          withRaft: true,
          hostiles: 0,
          grass: true,
        }),
      }),
  },
  // UNIQUE sector shells (sector_01…09) — never reuse tropical_island/low_poly for all
  sectorTemplate(1, "sector_01_home_reef", "Home Reef", "Unique reef shell `sector_01_home_reef`."),
  sectorTemplate(2, "sector_02_tropical", "Tropical Ring", "Unique tropical shell `sector_02_tropical`."),
  sectorTemplate(3, "sector_03_lowpoly", "Lowpoly Isles", "Unique exploration shell `sector_03_lowpoly`."),
  sectorTemplate(4, "sector_04_docks", "Trade Docks", "Unique docks shell `sector_04_docks`."),
  sectorTemplate(5, "sector_05_terrain", "Modular Terrain", "Unique modular terrain `sector_05_terrain`."),
  sectorTemplate(6, "sector_06_beach", "Beach Arena", "Unique beach shell `sector_06_beach`."),
  sectorTemplate(7, "sector_07_village", "Settlement", "Unique village shell `sector_07_village` + viking dock."),
  sectorTemplate(8, "sector_08_skycastle", "Sky Fortress", "Unique fortress shell `sector_08_skycastle`."),
  sectorTemplate(9, "sector_09_castle_town", "Castle Town", "Unique capital shell `sector_09_castle_town`."),
  {
    id: "event-beach-skirmish",
    name: "Event · Beach Skirmish",
    blurb: "Timed beach event on unique sector_06 beach shell + hostiles.",
    size: "Event · 128",
    group: "event",
    icon: "⛱️",
    kit: "island",
    seedLabel: 88001,
    build: () =>
      buildFleetShellMap({
        name: "Event · Beach Skirmish",
        shellModel: "sector_06_beach",
        seed: 88001,
        withRaft: true,
        floor: "sand",
        beach: true,
        greenScatter: true,
        identity: mapIdentityFor(88001, "sector_06_beach", {
          floor: "sand",
          withRaft: true,
          hostiles: 2,
          harvestRich: true,
        }),
      }),
  },
  {
    id: "event-sky-fort",
    name: "Event · Sky Fort",
    blurb: "Fortress assault on unique sector_08 skycastle shell.",
    size: "Event · 128",
    group: "event",
    icon: "🏯",
    kit: "island",
    seedLabel: 88002,
    build: () =>
      buildFleetShellMap({
        name: "Event · Sky Fort",
        shellModel: "sector_08_skycastle",
        seed: 88002,
        harvestRich: true,
        greenScatter: false,
        identity: mapIdentityFor(88002, "sector_08_skycastle", {
          floor: "stone",
          hostiles: 3,
          harvestRich: true,
          grass: false,
        }),
      }),
  },
  {
    id: "event-pirate-tavern",
    name: "Event · Pirate Tavern",
    blurb: "Shallowstead inn on unique sector_07 village shell.",
    size: "Event · 128",
    group: "event",
    icon: "🍺",
    kit: "island",
    seedLabel: 88004,
    build: () =>
      buildFleetShellMap({
        name: "Event · Pirate Tavern",
        shellModel: "sector_07_village",
        landmarkModel: "shallowstead_pirate_tavern",
        seed: 88004,
        floor: "grass",
        harvestRich: true,
        greenScatter: true,
        withRaft: true,
        identity: mapIdentityFor(88004, "sector_07_village", {
          floor: "grass",
          hostiles: 1,
          harvestRich: true,
          landmarkModel: "shallowstead_pirate_tavern",
        }),
      }),
  },
  {
    id: "elven-island",
    name: "Elven Island",
    blurb:
      "Fabled / elven forest — unique sector_03 lowpoly shell + treehouse.",
    size: "Elven · 128",
    group: "home",
    icon: "🧝",
    kit: "island",
    seedLabel: 55001,
    build: () =>
      buildFleetShellMap({
        name: "Elven Island",
        shellModel: "sector_03_lowpoly",
        landmarkModel: "elven_treehouse",
        seed: 55001,
        floor: "grass",
        harvestRich: true,
        greenScatter: true,
        withRaft: true,
      }),
  },
  {
    id: "event-elven-grove",
    name: "Event · Elven Grove",
    blurb: "Timed elven event — treehouse pad + nature trees.",
    size: "Event · 128",
    group: "event",
    icon: "🌳",
    kit: "island",
    seedLabel: 55002,
    build: () =>
      buildFleetShellMap({
        name: "Event · Elven Grove",
        shellModel: "sector_03_lowpoly",
        landmarkModel: "elven_treehouse",
        seed: 55002,
        floor: "grass",
        harvestRich: true,
        greenScatter: true,
        identity: mapIdentityFor(55002, "sector_03_lowpoly", {
          floor: "grass",
          hostiles: 1,
          harvestRich: true,
        }),
      }),
  },
  {
    id: "event-dark-elf-canopy",
    name: "Event · Dark Elf Canopy",
    blurb:
      "Dark-elf canopy on sector_05 terrain shell (distinct pad) + cooler floor.",
    size: "Event · 128",
    group: "event",
    icon: "🌑",
    kit: "island",
    seedLabel: 55003,
    build: () =>
      buildFleetShellMap({
        name: "Event · Dark Elf Canopy",
        shellModel: "sector_05_terrain",
        landmarkModel: "elven_treehouse",
        seed: 55003,
        floor: "dirt",
        harvestRich: true,
        greenScatter: true,
        identity: mapIdentityFor(55003, "sector_05_terrain", {
          floor: "dirt",
          hostiles: 2,
          relief: 1.6,
          grass: true,
        }),
      }),
  },
  {
    id: "event-turtle-islands",
    name: "Event · Turtle Islands",
    blurb:
      "A'Tuin rises from the sector sea — disc islands with treasures, bosses, crystal & rare nodes. Smart mesh water + turtle physics. Arena3 combat pad.",
    size: "Event · 256",
    group: "event",
    icon: "🐢",
    kit: "island",
    seedLabel: 44001,
    build: buildTurtleIslandEvent,
  },
  {
    id: "event-arena3",
    name: "Event · Arena 3",
    blurb: "Sector-held arena shell for boss fights and skirmishes.",
    size: "Event · 128",
    group: "event",
    icon: "⚔️",
    kit: "island",
    seedLabel: 44002,
    build: () =>
      buildFleetShellMap({
        name: "Event · Arena 3",
        shellModel: "arena3",
        seed: 44002,
        floor: "stone",
        harvestRich: true,
        greenScatter: false,
      }),
  },
  {
    id: "reward-tropical-rich",
    name: "Reward · Rich Tropical",
    blurb: "High-tier harvestables on tropical_island shell.",
    size: "Reward · 128",
    group: "reward",
    icon: "💎",
    kit: "island",
    seedLabel: 88003,
    build: () =>
      buildFleetShellMap({
        name: "Reward · Rich Tropical",
        shellModel: "tropical_island",
        seed: 88003,
        harvestRich: true,
        withRaft: true,
        floor: "sand",
        beach: true,
        greenScatter: true,
      }),
  },
  {
    id: "instance-dungeon-isle",
    name: "Instance · Dungeon Isle",
    blurb: "Instanced dungeon on low_poly_island shell.",
    size: "Instance · 128",
    group: "instance",
    icon: "🕳️",
    kit: "island",
    seedLabel: 99001,
    build: () =>
      buildFleetShellMap({
        name: "Instance · Dungeon Isle",
        shellModel: "low_poly_island",
        seed: 99001,
        harvestRich: true,
        greenScatter: true,
      }),
  },
  {
    id: "mountain-scenic-lilies",
    name: "Mountain · Asiatic Lilies",
    blurb:
      "Mountain island without dungeon — asiatic lilies, ivy drape, nature vol.1 trees.",
    size: "Mountain · 128",
    group: "home",
    icon: "🪷",
    kit: "island",
    seedLabel: 77001,
    build: () =>
      buildFleetShellMap({
        name: "Mountain · Asiatic Lilies",
        shellModel: "low_poly_island",
        seed: 77001,
        floor: "stone",
        harvestRich: false,
        greenScatter: true,
        landmarkModel: "asiatic_lily",
      }),
  },
  {
    id: "mountain-cave-dungeon",
    name: "Mountain · Cave Dungeon",
    blurb:
      "Rock mountain with cave — dungeon entrance at cave mouth + ivy polish.",
    size: "Mountain · 128",
    group: "home",
    icon: "🗻",
    kit: "island",
    seedLabel: 77002,
    build: () =>
      buildFleetShellMap({
        name: "Mountain · Cave Dungeon",
        shellModel: "mountain_cave",
        seed: 77002,
        floor: "stone",
        harvestRich: true,
        greenScatter: true,
        withRaft: false,
      }),
  },
  {
    id: "reef-underwater-garden",
    name: "Reef · Underwater Garden",
    blurb: "Shallow reef with alien plants / coral kit for underwater greens.",
    size: "Reef · 128",
    group: "home",
    icon: "🪸",
    kit: "island",
    seedLabel: 66001,
    build: () =>
      buildFleetShellMap({
        name: "Reef · Underwater Garden",
        shellModel: "tropical_island",
        seed: 66001,
        floor: "sand",
        beach: true,
        withRaft: true,
        greenScatter: true,
        landmarkModel: "alien_plant",
      }),
  },
  {
    id: "hollow-arena",
    name: "The Hollow Arena",
    blurb:
      "A walled boss arena with cover columns and a three-stage boss — The Hollow Knight — plus two adds. Bring friends: gang up, kite around the pillars, dodge the ground-slam.",
    size: "Boss · 96",
    group: "boss",
    icon: "☠️",
    kit: "none",
    seedLabel: 1337,
    build: buildHollowArena,
  },
  {
    id: "fallen-king-arena",
    name: "Fallen King Arena",
    blurb:
      "Boss trial opened by the Fallen Kings Horn. Defeat the King, open the chest, and the survival portal links to a new land chunk.",
    size: "Boss · Horn",
    build: () => buildFallenKingBossArena(9001),
  },
];

