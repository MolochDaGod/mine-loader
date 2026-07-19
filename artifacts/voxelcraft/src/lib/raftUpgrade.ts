/**
 * Home-island raft progression (Mine-Loader test + production concept).
 *
 * Base raft (pirates pack dock raft) → QuickCraft upgrades:
 *   sails  → faster turn/throttle
 *   chest  → onboard loot storage visual
 *   cannon → deck gun (cannon.glb attached when mounted / placed)
 *
 * Fully upgraded visual: upgraded_raft.glb (sails + structure from artist pack).
 */

export type RaftModule = "sails" | "chest" | "cannon";

export type RaftTierId =
  | "home_raft"
  | "raft_sails"
  | "raft_chest"
  | "raft_cannon"
  | "upgraded_raft";

export interface RaftTier {
  id: RaftTierId;
  name: string;
  /** modelCatalog prop key */
  modelKey: string;
  modules: RaftModule[];
  /** boat control multipliers while mounted */
  turnRate: number;
  maxSpeed: number;
  accel: number;
  /** sit height offset for character (world y above deck) */
  sitY: number;
  blurb: string;
}

export const RAFT_TIERS: RaftTier[] = [
  {
    id: "home_raft",
    name: "Home Raft",
    modelKey: "home_raft",
    modules: [],
    turnRate: 1.2,
    maxSpeed: 5,
    accel: 5,
    sitY: 0.55,
    blurb: "Starter dock raft from the pirate village pack.",
  },
  {
    id: "raft_sails",
    name: "Sailed Raft",
    modelKey: "home_raft",
    modules: ["sails"],
    turnRate: 1.35,
    maxSpeed: 7.5,
    accel: 7,
    sitY: 0.55,
    blurb: "Canvas sails — better throttle for ocean crossings.",
  },
  {
    id: "raft_chest",
    name: "Cargo Raft",
    modelKey: "home_raft",
    modules: ["sails", "chest"],
    turnRate: 1.3,
    maxSpeed: 7,
    accel: 6.5,
    sitY: 0.55,
    blurb: "Sails + deck chest for island loot runs.",
  },
  {
    id: "raft_cannon",
    name: "Armed Raft",
    modelKey: "home_raft",
    modules: ["sails", "chest", "cannon"],
    turnRate: 1.25,
    maxSpeed: 6.5,
    accel: 6,
    sitY: 0.55,
    blurb: "Sails, chest, and one deck cannon.",
  },
  {
    id: "upgraded_raft",
    name: "Upgraded Raft",
    modelKey: "upgraded_raft",
    modules: ["sails", "chest", "cannon"],
    turnRate: 1.45,
    maxSpeed: 8.5,
    accel: 7.5,
    sitY: 0.7,
    blurb: "Artist upgradedraft — full sails, chest, cannon loadout.",
  },
];

const BY_ID = new Map(RAFT_TIERS.map((t) => [t.id, t]));
const BY_MODEL = new Map(RAFT_TIERS.map((t) => [t.modelKey, t]));

export function getRaftTier(idOrModel: string): RaftTier | undefined {
  return BY_ID.get(idOrModel as RaftTierId) ?? BY_MODEL.get(idOrModel);
}

/** Prop keys that are rideable rafts/boats in the island test scene. */
export const RIDEABLE_WATERCRAFT = new Set([
  "rowboat",
  "boat",
  "dock_boat",
  "home_raft",
  "raft",
  "upgraded_raft",
  "raft_sails",
  "raft_chest",
  "raft_cannon",
]);

export function isRideableWatercraft(key: string | undefined): boolean {
  return !!key && RIDEABLE_WATERCRAFT.has(key);
}

export function raftHasModule(
  key: string | undefined,
  mod: RaftModule,
): boolean {
  if (!key) return false;
  const t = getRaftTier(key);
  if (t) return t.modules.includes(mod);
  // boat / dock_boat always get deck cannon in engine (existing behavior)
  if (key === "boat" || key === "dock_boat") return mod === "cannon";
  if (key === "upgraded_raft") return true;
  return false;
}

/** Upgrade chain for QuickCraft (item id → next prop/item). */
export const RAFT_UPGRADE_CHAIN: {
  from: string;
  to: RaftTierId;
  recipeId: string;
  requires: { id: string; count: number }[];
}[] = [
  {
    from: "home_raft",
    to: "raft_sails",
    recipeId: "raft_upgrade_sails",
    requires: [
      { id: "oak_log", count: 8 },
      { id: "string", count: 4 },
    ],
  },
  {
    from: "raft_sails",
    to: "raft_chest",
    recipeId: "raft_upgrade_chest",
    requires: [
      { id: "oak_log", count: 6 },
      { id: "iron_ingot", count: 2 },
    ],
  },
  {
    from: "raft_chest",
    to: "raft_cannon",
    recipeId: "raft_upgrade_cannon",
    requires: [
      { id: "iron_ingot", count: 6 },
      { id: "stone", count: 8 },
    ],
  },
  {
    from: "raft_cannon",
    to: "upgraded_raft",
    recipeId: "raft_upgrade_full",
    requires: [
      { id: "oak_log", count: 12 },
      { id: "iron_ingot", count: 8 },
      { id: "gold_ingot", count: 2 },
    ],
  },
];

/** Modular island roles (events / sink rewards concept). */
export type IslandRole =
  | "home"
  | "practice"
  | "event"
  | "reward"
  | "sink_salvage";

export interface ModularIslandSpec {
  id: string;
  role: IslandRole;
  /** modelCatalog key for shell GLB */
  shellModel: string;
  /** harvest def slugs preferred on this island */
  harvestDefs: string[];
  blurb: string;
}

export const MODULAR_ISLANDS: ModularIslandSpec[] = [
  {
    id: "home_pirate",
    role: "home",
    shellModel: "pirate_test_island",
    harvestDefs: ["palm_tree", "rock_chunk", "berry_bush", "beach_scrap"],
    blurb: "Player home shell — buildings, dock, defensive pad.",
  },
  {
    id: "tropical_practice",
    role: "practice",
    shellModel: "tropical_practice_island",
    harvestDefs: ["palm_tree", "rock_chunk", "herb_moonpetal"],
    blurb: "Sail target for raft steering / sit / physics practice.",
  },
  {
    id: "event_reward_rich",
    role: "reward",
    shellModel: "tropical_practice_island",
    harvestDefs: ["gold_ore_node", "iron_ore_node", "palm_tree", "rock_chunk"],
    blurb: "Richer harvestables for sink-island / event rewards.",
  },
];

export type StarterInvItem = {
  id: string;
  name: string;
  emoji: string;
  count: number;
  kind?: string;
  model?: string;
  ranged?: boolean;
  ammo?: string;
};

/**
 * Minecraft-like survival starter kit: wood/stone tools, torches, basic
 * building blocks and a few materials — enough to punch trees and dig in.
 */
export function survivalStarterInventory(): StarterInvItem[] {
  return [
    {
      id: "pickaxe_stone",
      name: "Stone Pickaxe",
      emoji: "⛏️",
      count: 1,
      kind: "tool",
      model: "pickaxe_stone",
    },
    {
      id: "axe_stone",
      name: "Stone Axe",
      emoji: "🪓",
      count: 1,
      kind: "tool",
      model: "axe_stone",
    },
    {
      id: "shovel_stone",
      name: "Stone Shovel",
      emoji: "🥄",
      count: 1,
      kind: "tool",
      model: "shovel_stone",
    },
    {
      id: "sword_stone",
      name: "Stone Sword",
      emoji: "🗡️",
      count: 1,
      kind: "weapon",
      model: "sword_stone",
    },
    { id: "torch", name: "Torch", emoji: "🔦", count: 16, kind: "material" },
    { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 16, kind: "material" },
    { id: "stick", name: "Stick", emoji: "🥢", count: 16, kind: "material" },
    { id: "dirt", name: "Dirt", emoji: "🟫", count: 32, kind: "material" },
    { id: "cobblestone", name: "Cobblestone", emoji: "🪨", count: 32, kind: "material" },
    { id: "bread", name: "Bread", emoji: "🍞", count: 8, kind: "material" },
  ];
}

/**
 * Island test starter kit: harvest tools ready for Harvest mode,
 * combat weapons for Combat mode (HUD toggle).
 */
export function islandTestStarterInventory(): StarterInvItem[] {
  return [
    // --- Harvest mode rack (tools) — diamond tier ready ---
    {
      id: "pickaxe_diamond",
      name: "Diamond Pickaxe",
      emoji: "⛏️",
      count: 1,
      kind: "tool",
      model: "pickaxe_diamond",
    },
    {
      id: "axe_diamond",
      name: "Diamond Axe",
      emoji: "🪓",
      count: 1,
      kind: "tool",
      model: "axe_diamond",
    },
    {
      id: "shovel_diamond",
      name: "Diamond Shovel",
      emoji: "🥄",
      count: 1,
      kind: "tool",
      model: "shovel_diamond",
    },
    {
      id: "pickaxe_stone",
      name: "Stone Pickaxe",
      emoji: "⛏️",
      count: 1,
      kind: "tool",
      model: "pickaxe_stone",
    },
    {
      id: "axe_stone",
      name: "Stone Axe",
      emoji: "🪓",
      count: 1,
      kind: "tool",
      model: "axe_stone",
    },
    // terrain for land height adjustment tests
    { id: "dirt", name: "Dirt", emoji: "🟫", count: 64, kind: "material" },
    { id: "sand", name: "Sand", emoji: "🟨", count: 64, kind: "material" },
    { id: "grass_block", name: "Grass Block", emoji: "🟩", count: 64, kind: "material" },
    { id: "stone", name: "Stone", emoji: "🪨", count: 64, kind: "material" },
    // --- Combat mode bar ---
    {
      id: "sword_diamond",
      name: "Diamond Sword",
      emoji: "🗡️",
      count: 1,
      kind: "weapon",
      model: "sword_diamond",
    },
    {
      id: "sword_gold",
      name: "Golden Sword",
      emoji: "🗡️",
      count: 1,
      kind: "weapon",
      model: "sword_gold",
    },
    {
      id: "crossbow",
      name: "Crossbow",
      emoji: "🏹",
      count: 1,
      kind: "weapon",
      model: "crossbow",
      ranged: true,
      ammo: "bolt",
    },
    { id: "bolt", name: "Crossbow Bolt", emoji: "➳", count: 48 },
    { id: "arrow", name: "Arrow", emoji: "➤", count: 32 },
    // raft upgrade mats (QuickCraft chain)
    { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 48, kind: "material" },
    { id: "stick", name: "Stick", emoji: "🥢", count: 32, kind: "material" },
    { id: "string", name: "String", emoji: "🧵", count: 16, kind: "material" },
    { id: "iron_ingot", name: "Iron Ingot", emoji: "⚙️", count: 24, kind: "material" },
    { id: "gold_ingot", name: "Gold Ingot", emoji: "🥇", count: 8, kind: "material" },
    { id: "torch", name: "Torch", emoji: "🔦", count: 16, kind: "material" },
    {
      id: "home_raft",
      name: "Home Raft",
      emoji: "🛶",
      count: 1,
      kind: "material",
      model: "home_raft",
    },
  ];
}
