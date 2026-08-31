/**
 * Island seed system — generative island archetypes for world map + lobby.
 *
 * Model (realm shell law):
 *   IslandArchetype  →  biome kit (assets, nodes, animals, NPCs, floor)
 *   shellModel       →  **lobby / world-map identity only** (card thumbnail)
 *   seed (number)    →  deterministic scatter of harvest / props / NPCs
 *   CHUNK (chunkIdx) →  playable cube window (1 cube = 1 m) — genArena IS the map
 *   water            →  real voxel bay (swim via heights < waterLevel)
 *   IslandPrefab     →  fixed seed for world-map placement & playtests
 *
 * Full maps are scenes/realms on their own. Play never stacks full-map GLBs
 * on a grass pad (walk-through “maps on map”). Multi-island packs rejected.
 *
 * Editor path: pick archetype + seed → buildWorldFile → play / export WorldFile.
 * Bake path: shells already via process-world-fleet + upload_world_fleet_r2;
 *   content (this file) is data-driven and does not re-bake GLBs.
 *
 * @see realmShellLaw.ts
 * @see docs/ISLAND_SEEDS.md
 * @see worldFleet.ts (shell registry)
 * @see mapTemplates.ts (lobby MapTemplate export)
 */

import type {
  ColliderObject,
  HarvestableObject,
  MapSpec,
  NpcBehavior,
  NpcObject,
  PropObject,
  SceneDoc,
  Vec3,
} from "./editorTypes";
import { emptyScene } from "./editorTypes";
import {
  WORLD_FILE_FORMAT,
  type WorldFile,
  type WorldFileParams,
} from "./worldShare";
import {
  isMultiMapPack,
  isRealmShellModel,
  realmOceanWaterSpec,
  stripRealmShellProps,
} from "./realmShellLaw";
import {
  TABERNA_INN_STAFF,
  innStaffWorldOffset,
  innStaffYaw,
  voxelModelForInnRace,
} from "./innStaff";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

/** High-level island product types for world fill. */
export type IslandArchetype =
  | "home"
  | "mountain"
  | "volcanic"
  | "tropical"
  | "plains"
  | "boss"
  | "event";

/** Biome kit: which content may appear (seed picks subset + positions). */
export interface IslandBiomeKit {
  /** modelCatalog shell key (local + cdnKey) */
  shellModel: string;
  /** Arena floor block */
  floor: string;
  beach?: boolean;
  greenScatter?: boolean;
  harvestRich?: boolean;
  withRaft?: boolean;
  landmarkModel?: string;
  /** Harvest def ids (harvest/defs.ts) */
  harvestPool: string[];
  /** Prop keys for decorative scatter */
  propPool: string[];
  /** Animal / creature model keys */
  animalPool: string[];
  /** Friendly or ambient NPCs */
  npcPool: { model: string; npcId?: string; behavior?: NpcBehavior }[];
  /** Optional boss-style NPC for boss/event */
  bossNpc?: { model: string; npcId?: string; scale?: number; behavior?: NpcBehavior };
  chunkIdx: number;
  tod: number;
  sizeLabel: string;
  blurbDefault: string;
}

/** Fixed prefab for world map / lobby — always same seed → same layout. */
export interface IslandPrefab {
  id: string;
  archetype: IslandArchetype;
  name: string;
  blurb: string;
  /** Deterministic world seed */
  seed: number;
  /** Always present on the ocean world map (not random fill) */
  alwaysInWorld: boolean;
  /** Override shell if prefab needs a specific GLB */
  shellModel?: string;
  landmarkModel?: string;
  icon?: string;
}

export interface BuildIslandOpts {
  name?: string;
  seed: number;
  archetype: IslandArchetype;
  shellModel?: string;
  landmarkModel?: string;
  /** Arena ground Y (default 48) */
  ground?: number;
}

/* -------------------------------------------------------------------------- */
/* Deterministic PRNG (mulberry32)                                            */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length) % arr.length]!;
}

function pickN<T>(rng: () => number, arr: T[], n: number): T[] {
  if (arr.length === 0 || n <= 0) return [];
  const copy = [...arr];
  const out: T[] = [];
  const count = Math.min(n, copy.length);
  for (let i = 0; i < count; i++) {
    const j = Math.floor(rng() * copy.length) % copy.length;
    out.push(copy.splice(j, 1)[0]!);
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Biome kits per archetype                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Shell keys prefer fleet / catalog entries that already have (or get) cdnKey.
 * Local: public/assets/islands/**
 * CDN:   models/islands/world-fleet/** or models/islands/shells/**
 */
export const ISLAND_BIOME_KITS: Record<IslandArchetype, IslandBiomeKit> = {
  home: {
    shellModel: "pirate_test_island",
    floor: "grass",
    beach: true,
    greenScatter: true,
    harvestRich: true,
    withRaft: true,
    harvestPool: [
      "palm_tree",
      "oak_tree",
      "rock_chunk",
      "mossy_rock_chunk",
      "berry_bush",
      "iron_ore_node",
    ],
    propPool: [
      "palm",
      "campfire",
      "chest",
      "workbench_advanced",
      "survival_house",
      "taberna_inn",
      "forge",
      "home_raft",
      "dock_boat",
    ],
    landmarkModel: "taberna_inn",
    animalPool: ["pig", "sheep", "chicken", "cat", "dog"],
    npcPool: [
      { model: "farm_farmer", npcId: "farmer" },
      { model: "village_pub_landlord", npcId: "innkeeper" },
      { model: "village_barmaid", npcId: "barkeep" },
      { model: "village_market_woman", npcId: "trader" },
    ],
    chunkIdx: 5,
    tod: 11,
    sizeLabel: "Home · 256",
    blurbDefault: "Player home shell — dock, harvest, stations, animals.",
  },
  mountain: {
    shellModel: "mountain_cave",
    floor: "stone",
    greenScatter: true,
    harvestRich: true,
    harvestPool: [
      "rock_chunk",
      "mossy_rock_chunk",
      "iron_ore_node",
      "gold_ore_node",
      "crystal_node",
      "oak_tree",
    ],
    propPool: [
      "rock3",
      "rock11",
      "campfire",
      "chest",
      "nature_tree_vol1",
      "gameready_ivy",
      "asiatic_lily",
    ],
    animalPool: ["sheep", "wolf", "owl"],
    npcPool: [
      { model: "ranger_hooded", npcId: "explorer" },
      { model: "knight_archer", npcId: "explorer" },
    ],
    landmarkModel: "asiatic_lily",
    chunkIdx: 4,
    tod: 10,
    sizeLabel: "Mountain · 128",
    blurbDefault: "Rocky peaks, ore nodes, cave-ready pads.",
  },
  volcanic: {
    // Single-map shell only — never multi-island packs (chicken_gun / islands_pack).
    shellModel: "sector_05_terrain",
    floor: "stone",
    greenScatter: false,
    harvestRich: true,
    harvestPool: [
      "rock_chunk",
      "iron_ore_node",
      "gold_ore_node",
      "rare_ore_node",
      "crystal_node",
    ],
    propPool: ["rock3", "rock12", "meteor", "campfire", "chest", "cannon"],
    animalPool: [],
    npcPool: [{ model: "warlock", npcId: "explorer" }],
    bossNpc: { model: "knight_champion", npcId: "shell_warden", scale: 2.2 },
    chunkIdx: 4,
    tod: 17,
    sizeLabel: "Volcanic · 128",
    blurbDefault: "Ash pads, rare ore, siege / heat events.",
  },
  tropical: {
    shellModel: "tropical_island",
    floor: "sand",
    beach: true,
    greenScatter: true,
    harvestRich: true,
    withRaft: true,
    harvestPool: [
      "palm_tree",
      "berry_bush",
      "rock_chunk",
      "herb_moonpetal",
      "beach_scrap",
    ],
    propPool: [
      "palm",
      "florida_palm_plant",
      "florida_fern",
      "campfire",
      "chest",
      "rowboat",
      "alien_plant",
    ],
    animalPool: ["pig", "chicken", "axolotl", "glow_squid"],
    npcPool: [
      { model: "village_market_woman", npcId: "trader" },
      { model: "ranger_captain", npcId: "explorer" },
    ],
    chunkIdx: 4,
    tod: 12,
    sizeLabel: "Tropical · 128",
    blurbDefault: "Palm coasts, beach harvest, sail practice.",
  },
  plains: {
    shellModel: "low_poly_island",
    floor: "grass",
    greenScatter: true,
    harvestRich: false,
    withRaft: true,
    harvestPool: [
      "oak_tree",
      "berry_bush",
      "rock_chunk",
      "mossy_rock_chunk",
      "herb_moonpetal",
    ],
    propPool: [
      "redwood_tree",
      "nature_tree_vol1",
      "green_plant",
      "campfire",
      "chest",
      "workbench_advanced",
      "taberna_inn",
    ],
    landmarkModel: "taberna_inn",
    animalPool: ["pig", "sheep", "chicken", "horse"],
    npcPool: [
      { model: "village_market_woman", npcId: "trader" },
      { model: "priest", npcId: "librarian" },
      { model: "knight", npcId: "explorer" },
    ],
    chunkIdx: 4,
    tod: 9,
    sizeLabel: "Plains · 128",
    blurbDefault: "Open grass pads, farms, settlement tests.",
  },
  boss: {
    shellModel: "arena3",
    floor: "stone",
    greenScatter: false,
    harvestRich: false,
    harvestPool: ["rock_chunk", "crystal_node"],
    propPool: ["campfire", "chest", "weapon_rack", "torch"],
    animalPool: [],
    npcPool: [{ model: "knight", npcId: "explorer" }, { model: "knight_archer", npcId: "explorer" }],
    bossNpc: { model: "master_wizard", npcId: "disc_tyrant", scale: 2.6 },
    chunkIdx: 3,
    tod: 18,
    sizeLabel: "Boss · 96",
    blurbDefault: "Combat pad — boss + adds, telegraph ring ready.",
  },
  event: {
    shellModel: "tropical_island",
    floor: "sand",
    beach: true,
    greenScatter: true,
    harvestRich: true,
    withRaft: true,
    harvestPool: [
      "palm_tree",
      "gold_ore_node",
      "crystal_node",
      "berry_bush",
      "rock_chunk",
    ],
    propPool: [
      "palm",
      "campfire",
      "chest",
      "home_raft",
      "shallowstead_pirate_tavern",
    ],
    animalPool: ["pig", "chicken"],
    npcPool: [
      { model: "village_market_woman", npcId: "trader" },
      { model: "crusader", npcId: "explorer" },
    ],
    landmarkModel: "shallowstead_pirate_tavern",
    chunkIdx: 4,
    tod: 14,
    sizeLabel: "Event · 128",
    blurbDefault: "Timed event pad — richer loot and landmarks.",
  },
};

/* -------------------------------------------------------------------------- */
/* Prefab seeds — a few of each for world map + lobby                         */
/* -------------------------------------------------------------------------- */

/**
 * Curated prefabs. `alwaysInWorld` islands are permanent world-map anchors;
 * others can be used as random sector fill or lobby playtests.
 */
export const ISLAND_PREFABS: IslandPrefab[] = [
  // —— Home (always) ——
  {
    id: "prefab-home-pirate",
    archetype: "home",
    name: "Home · Pirate Anchorage",
    blurb: "Primary home — dock, raft, harvest, stations. Always on the map.",
    seed: 424242,
    alwaysInWorld: true,
    shellModel: "pirate_test_island",
    landmarkModel: "taberna_inn",
    icon: "🏴‍☠️",
  },
  {
    id: "prefab-home-reef",
    archetype: "home",
    name: "Home · Reef Watch",
    blurb: "Secondary home — unique sector_01 reef shell.",
    seed: 424243,
    alwaysInWorld: true,
    shellModel: "sector_01_home_reef",
    icon: "🏠",
  },
  // —— Tropical ——
  {
    id: "prefab-tropical-alpha",
    archetype: "tropical",
    name: "Tropical · Palm Ring",
    blurb: "Unique sector_02 tropical shell — sail + beach harvest.",
    seed: 202406,
    alwaysInWorld: true,
    shellModel: "sector_02_tropical",
    icon: "🏝️",
  },
  {
    id: "prefab-tropical-beta",
    archetype: "tropical",
    name: "Tropical · Practice Atoll",
    blurb: "Distinct tropical_practice_island shell for practice sails.",
    seed: 202407,
    alwaysInWorld: false,
    shellModel: "tropical_practice_island",
    icon: "🌴",
  },
  // —— Mountain ——
  {
    id: "prefab-mountain-spire",
    archetype: "mountain",
    name: "Mountain · Spire Ridge",
    blurb: "Ore-rich pad on sector_05 modular terrain shell.",
    seed: 77002,
    alwaysInWorld: true,
    shellModel: "sector_05_terrain",
    icon: "⛰️",
  },
  {
    id: "prefab-mountain-lilies",
    archetype: "mountain",
    name: "Mountain · Lily Slope",
    blurb: "Scenic pad on sector_03 lowpoly + lilies.",
    seed: 77001,
    alwaysInWorld: false,
    shellModel: "sector_03_lowpoly",
    landmarkModel: "asiatic_lily",
    icon: "🪷",
  },
  // —— Volcanic ——
  {
    id: "prefab-volcanic-ash",
    archetype: "volcanic",
    name: "Volcanic · Ash Crown",
    blurb: "Siege heat on sector_08 skycastle shell.",
    seed: 88002,
    alwaysInWorld: true,
    shellModel: "sector_08_skycastle",
    icon: "🌋",
  },
  {
    id: "prefab-volcanic-rim",
    archetype: "volcanic",
    name: "Volcanic · Rim Camp",
    blurb: "Rim camp on sector_09 castle-town shell (distinct seed).",
    seed: 88022,
    alwaysInWorld: false,
    shellModel: "sector_09_castle_town",
    icon: "🔥",
  },
  // —— Plains ——
  {
    id: "prefab-plains-meadow",
    archetype: "plains",
    name: "Plains · Open Meadow",
    blurb: "Grass settlement on sector_03 lowpoly shell.",
    seed: 55010,
    alwaysInWorld: true,
    shellModel: "sector_03_lowpoly",
    icon: "🌾",
  },
  {
    id: "prefab-plains-isles",
    archetype: "plains",
    name: "Plains · Pack Isles",
    blurb: "Multi-pad plains on sector_09 castle-town shell.",
    seed: 55011,
    alwaysInWorld: false,
    shellModel: "sector_09_castle_town",
    icon: "🟩",
  },
  // —— Boss ——
  {
    id: "prefab-boss-arena3",
    archetype: "boss",
    name: "Boss · Arena 3",
    blurb: "Combat pad — unique arena3 shell + hostiles.",
    seed: 44002,
    alwaysInWorld: true,
    shellModel: "arena3",
    icon: "⚔️",
  },
  {
    id: "prefab-boss-hollow-seed",
    archetype: "boss",
    name: "Boss · Hollow Seed",
    blurb: "Boss seed on sector_04 docks shell (distinct from arena3).",
    seed: 1337,
    alwaysInWorld: false,
    shellModel: "sector_04_docks",
    icon: "☠️",
  },
  // —— Event ——
  {
    id: "prefab-event-tavern",
    archetype: "event",
    name: "Event · Pirate Tavern",
    blurb: "Shallowstead inn on sector_07 village shell.",
    seed: 88004,
    alwaysInWorld: true,
    shellModel: "sector_07_village",
    landmarkModel: "shallowstead_pirate_tavern",
    icon: "🍺",
  },
  {
    id: "prefab-event-beach",
    archetype: "event",
    name: "Event · Beach Skirmish",
    blurb: "Timed beach on sector_06 beach shell.",
    seed: 88001,
    alwaysInWorld: false,
    shellModel: "sector_06_beach",
    icon: "⛱️",
  },
  {
    id: "prefab-event-sky",
    archetype: "event",
    name: "Event · Sky Fort",
    blurb: "Fortress on sector_08 skycastle (seed 88003 layout).",
    seed: 88003,
    alwaysInWorld: false,
    shellModel: "sector_08_skycastle",
    icon: "🏯",
  },
];

export function prefabsByArchetype(
  arch: IslandArchetype,
): IslandPrefab[] {
  return ISLAND_PREFABS.filter((p) => p.archetype === arch);
}

export function alwaysInWorldPrefabs(): IslandPrefab[] {
  return ISLAND_PREFABS.filter((p) => p.alwaysInWorld);
}

export function getPrefab(id: string): IslandPrefab | undefined {
  return ISLAND_PREFABS.find((p) => p.id === id);
}

/* -------------------------------------------------------------------------- */
/* Shell → CDN mapping helpers                                                */
/* -------------------------------------------------------------------------- */

/** R2 prefix used by upload_world_fleet_r2.mjs */
export const ISLAND_CDN_PREFIX = "models/islands/world-fleet";

/**
 * Expected cdnKey for a fleet relative path under public/assets/islands/.
 * e.g. sectors/sector_01_home_reef.glb → models/islands/world-fleet/sectors/...
 */
export function fleetCdnKey(relativeUnderIslands: string): string {
  const rel = relativeUnderIslands.replace(/^\/+/, "").replace(/\\/g, "/");
  return `${ISLAND_CDN_PREFIX}/${rel}`;
}

/* -------------------------------------------------------------------------- */
/* Build WorldFile from archetype + seed                                      */
/* -------------------------------------------------------------------------- */

let _seq = 0;
const nextId = (prefix: string) => `isl_${prefix}_${++_seq}`;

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
    patrolRadius: opts.patrolRadius,
    patrolSpeed: opts.patrolSpeed,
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

/**
 * Resolve a safe single-map shell key (never multi-island packs).
 */
function resolveRealmShell(
  requested: string | undefined,
  kitShell: string,
): string {
  const raw = requested ?? kitShell;
  if (isMultiMapPack(raw)) {
    // Fall back to kit default if that is also a pack; then tropical_island.
    if (!isMultiMapPack(kitShell) && kitShell !== raw) return kitShell;
    return "tropical_island";
  }
  return raw;
}

/**
 * Build a playable island WorldFile from archetype + seed.
 * Same seed + archetype ⇒ same layout (deterministic).
 *
 * Realm law: **one playable map = genArena at CHUNK×1m cubes**. Solid voxels
 * are colliders. Voxel water bay drives swim. Full-map shell GLBs are NOT
 * placed in the play scene (lobby identity only) — that was the stacked
 * walk-through “maps on map” bug.
 */
export function buildIslandWorldFile(opts: BuildIslandOpts): WorldFile {
  _seq = 0;
  const kit = ISLAND_BIOME_KITS[opts.archetype];
  const rng = mulberry32(opts.seed ^ (opts.archetype.length * 9973));
  const G = opts.ground ?? 48;
  const Y = G + 1;
  const chunkIdx = kit.chunkIdx;
  const size =
    [16, 32, 64, 96, 128, 256, 512, 1024][chunkIdx] ?? 128;
  const C = Math.floor(size / 2);
  // Keep shell key on prefab for lobby cards / map identity — never as play prop.
  const shell = resolveRealmShell(opts.shellModel, kit.shellModel);
  const landmarkRaw = opts.landmarkModel ?? kit.landmarkModel;
  // Landmarks must be props/buildings — never a full map shell or pack.
  const landmark =
    landmarkRaw &&
    !isRealmShellModel(landmarkRaw) &&
    !isMultiMapPack(landmarkRaw)
      ? landmarkRaw
      : undefined;

  // Coastal bay of real voxel water (swim). Boss / mountain keep a smaller pool.
  const coastal =
    kit.beach === true ||
    opts.archetype === "home" ||
    opts.archetype === "tropical" ||
    opts.archetype === "plains" ||
    opts.archetype === "event" ||
    opts.archetype === "volcanic";
  const water = coastal
    ? realmOceanWaterSpec(size, rng)
    : {
        x: Math.floor(6 + rng() * Math.max(4, size - 48)),
        z: Math.floor(6 + rng() * Math.max(4, size - 40)),
        w: Math.min(48, Math.floor(size * (0.22 + rng() * 0.2))),
        l: Math.min(40, Math.floor(size * (0.18 + rng() * 0.18))),
        depth: 12 + Math.floor(rng() * 12),
      };

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight:
      opts.archetype === "boss" ? 12 : opts.archetype === "volcanic" ? 10 : 6 + Math.floor(rng() * 4),
    wallThickness: opts.archetype === "boss" ? 3 : 1 + Math.floor(rng() * 2),
    bedrockLayers: 1,
    stoneLayers: opts.archetype === "mountain" || opts.archetype === "volcanic" ? 3 : 2,
    oreLayers: kit.harvestRich ? 1 : 0,
    water,
    floorBlock: kit.floor,
    wallBlock: opts.archetype === "volcanic" ? "stone" : "brickGrey",
    grassField: kit.greenScatter !== false && opts.archetype !== "boss",
    grassCenter: { x: C - 6 + Math.floor(rng() * 8) - 4, z: C + Math.floor(rng() * 6) - 3 },
    grassHalfExtents: { x: 12 + Math.floor(rng() * 10), z: 10 + Math.floor(rng() * 10) },
    pillars:
      opts.archetype === "boss" || rng() > 0.35
        ? [
            {
              x: C - 8 - Math.floor(rng() * 6),
              z: C + 4 + Math.floor(rng() * 4),
              r: 1,
              height: 3 + Math.floor(rng() * 4),
            },
            {
              x: C + 10 + Math.floor(rng() * 4),
              z: C - 6 - Math.floor(rng() * 4),
              r: 1,
              height: 4 + Math.floor(rng() * 3),
            },
          ]
        : [],
    minions:
      opts.archetype === "boss" || opts.archetype === "volcanic"
        ? [
            { x: C + 6, z: C + 8, scale: 1 },
            { x: C - 8, z: C + 10, scale: 1.05 },
          ]
        : undefined,
  };

  const at = (x: number, z: number, y = Y): Vec3 => ({ x, y, z });
  const WY = G - 1;

  // Play props: stations / boats / scatter only — **no full-map shell GLB**.
  // shellModel remains on prefab for lobby identity (mapIdentity / cards).
  const props: PropObject[] = [];
  const npcs: NpcObject[] = [];
  void shell; // identity for fingerprint / future map card metadata

  // Decorative landmark only (building/prop — never a second realm map)
  if (landmark) {
    props.push(prop(landmark, at(C + 10, C - 8), rng() * 2, 1));
  }

  // No free-floating shell pad colliders — voxels own collision.
  const colliders: ColliderObject[] = [];

  // Stations (home / plains / event)
  if (
    opts.archetype === "home" ||
    opts.archetype === "plains" ||
    opts.archetype === "event"
  ) {
    props.push(prop("campfire", at(C - 10, C + 2)));
    props.push(prop("chest", at(C - 8, C + 4), 0.3));
    props.push(prop("workbench_advanced", at(C - 12, C + 4)));
    if (opts.archetype === "home") {
      props.push(prop("forge", at(C - 14, C + 2), Math.PI / 2));
      props.push(prop("survival_house", at(C - 18, C - 6), Math.PI / 6, 1));
    }
    if (
      opts.archetype === "home" ||
      opts.archetype === "plains" ||
      opts.archetype === "event"
    ) {
      const innX = C + 8;
      const innZ = C - 12;
      const innYaw = Math.PI;
      props.push(prop("taberna_inn", at(innX, innZ), innYaw, 1));
      for (const s of TABERNA_INN_STAFF) {
        const pad = innStaffWorldOffset(s, innYaw);
        npcs.push(
          npc(voxelModelForInnRace(s.race), at(innX + pad.dx, innZ + pad.dz), {
            npcId: s.npcId,
            behavior: s.travel ? "patrol" : "idle",
            yaw: innStaffYaw(s, innYaw),
            patrolRadius: s.travel ? 1.4 : undefined,
            patrolSpeed: s.travel ? 0.35 : undefined,
          }),
        );
      }
    }
  } else {
    props.push(prop("campfire", at(C - 8, C + 2)));
    props.push(prop("chest", at(C - 6, C + 3), 0.2));
  }

  // Raft / boat
  if (kit.withRaft || opts.archetype === "tropical" || opts.archetype === "home") {
    props.push(prop("home_raft", at(C + 14, C + 18, WY), 0.4, 1));
    if (opts.archetype === "home" || rng() > 0.4) {
      props.push(prop("dock_boat", at(C + 18, C + 16, WY), -0.5, 1));
    }
  }

  // Prop scatter from pool — never second full-map shells or multi-map packs
  const propCount = 4 + Math.floor(rng() * 5);
  const propsPicked = pickN(rng, kit.propPool, Math.min(propCount, kit.propPool.length));
  propsPicked.forEach((key) => {
    if (key === shell || key === landmark) return;
    if (isRealmShellModel(key) || isMultiMapPack(key)) return;
    if (
      key === "home_raft" ||
      key === "dock_boat" ||
      key === "campfire" ||
      key === "chest" ||
      key === "workbench_advanced" ||
      key === "forge" ||
      key === "survival_house" ||
      key === "taberna_inn"
    ) {
      return; // already placed
    }
    const ang = rng() * Math.PI * 2;
    const dist = 8 + rng() * 18;
    props.push(
      prop(
        key,
        at(C + Math.cos(ang) * dist, C + Math.sin(ang) * dist),
        rng() * Math.PI * 2,
        0.85 + rng() * 0.3,
      ),
    );
  });

  // Harvest nodes
  const harvestables: HarvestableObject[] = [];
  const hCount = kit.harvestRich ? 8 + Math.floor(rng() * 6) : 4 + Math.floor(rng() * 4);
  for (let i = 0; i < hCount; i++) {
    const defId = pick(rng, kit.harvestPool);
    const ang = (i / hCount) * Math.PI * 2 + rng() * 0.4;
    const dist = 6 + rng() * 20;
    harvestables.push(
      harvestable(
        defId,
        at(C + Math.cos(ang) * dist, C + Math.sin(ang) * dist),
        rng() * Math.PI * 2,
        0.9 + rng() * 0.2,
      ),
    );
  }

  // Animals
  const animalN = Math.min(kit.animalPool.length, 2 + Math.floor(rng() * 4));
  for (let i = 0; i < animalN; i++) {
    const model = pick(rng, kit.animalPool);
    // Skip unknown animal keys that may not exist (e.g. cow)
    const ang = rng() * Math.PI * 2;
    const dist = 5 + rng() * 12;
    npcs.push(
      npc(model, at(C + Math.cos(ang) * dist, C + Math.sin(ang) * dist), {
        yaw: rng() * Math.PI * 2,
      }),
    );
  }

  // Hostile brain NPCs (enemy behavior → updateFoes + A* on arena nav)
  if (
    opts.archetype === "boss" ||
    opts.archetype === "volcanic" ||
    opts.archetype === "event" ||
    rng() > 0.55
  ) {
    const hostileN =
      opts.archetype === "boss" ? 3 : opts.archetype === "volcanic" ? 2 : 1;
    for (let i = 0; i < hostileN; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 10 + rng() * 12;
      npcs.push(
        npc(
          i === 0 ? "knight_helm_down" : "warlock",
          at(C + Math.cos(ang) * dist, C + Math.sin(ang) * dist),
          {
            yaw: ang + Math.PI,
            behavior: opts.archetype === "boss" && i === 0 ? "boss" : "enemy",
            npcId: opts.archetype === "boss" && i === 0 ? "disc_tyrant" : "bandit",
            scale: opts.archetype === "boss" && i === 0 ? 2.2 : 1,
          },
        ),
      );
    }
  }

  // Ambient NPCs
  const npcN = Math.min(kit.npcPool.length, 1 + Math.floor(rng() * 3));
  const npcPick = pickN(rng, kit.npcPool, npcN);
  npcPick.forEach((n, i) => {
    npcs.push(
      npc(n.model, at(C - 10 + i * 3, C + 6 + i), {
        npcId: n.npcId,
        behavior: (n.behavior ?? "idle") as NpcBehavior,
        yaw: rng() * Math.PI * 2,
      }),
    );
  });

  // Boss
  if (kit.bossNpc) {
    npcs.push(
      npc(kit.bossNpc.model, at(C + 6, C - 4), {
        npcId: kit.bossNpc.npcId,
        scale: kit.bossNpc.scale ?? 2.4,
        behavior: (kit.bossNpc.behavior ?? "boss") as NpcBehavior,
        yaw: Math.PI,
      }),
    );
  }

  // Hard law: zero full-map shells / multi-packs in play props
  const playProps = stripRealmShellProps(props);

  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    props: playProps,
    colliders,
    harvestables,
    npcs,
    // Spawn on solid land (away from bay origin which sits on a wall edge)
    spawn: { x: C, y: Y, z: C },
  };

  const world: WorldFileParams = {
    seed: opts.seed,
    chunkIdx,
    tod: kit.tod,
  };

  const name =
    opts.name ??
    `${opts.archetype[0]!.toUpperCase()}${opts.archetype.slice(1)} · seed ${opts.seed}`;

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name,
    createdAt: Date.now(),
    world,
    scene,
  };
}

/** Build from a named prefab (lobby / world map). */
export function buildPrefabIsland(prefab: IslandPrefab): WorldFile {
  return buildIslandWorldFile({
    archetype: prefab.archetype,
    seed: prefab.seed,
    name: prefab.name,
    shellModel: prefab.shellModel,
    landmarkModel: prefab.landmarkModel,
  });
}

/**
 * Editor / test helper: arbitrary seed for an archetype.
 * Use from Setup, console, or future Island Seed Editor UI.
 */
export function buildIslandForEditor(
  archetype: IslandArchetype,
  seed: number,
  name?: string,
): WorldFile {
  return buildIslandWorldFile({ archetype, seed, name });
}

/** Stable fingerprint for tests (prop models + harvest defs + seed). */
export function islandContentFingerprint(file: WorldFile): string {
  const props = (file.scene.props ?? [])
    .map((p) => p.model)
    .sort()
    .join(",");
  const hrv = (file.scene.harvestables ?? [])
    .map((h) => h.defId)
    .sort()
    .join(",");
  return `${file.world.seed}|${file.world.chunkIdx}|${props}|${hrv}`;
}
