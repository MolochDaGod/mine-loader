/**
 * Harvestable / fauna / scrap template catalog.
 * Definitions are SSOT for tool, profession, HP, drops, respawn, animation, collider.
 */

import { definitionId } from "./uuid";
import { HarvestLayer } from "./layers";
import type { ProfessionId } from "./professions";

export type HarvestKind =
  | "tree"
  | "ore"
  | "herb"
  | "crystal"
  | "fishing"
  | "scrap"
  | "animal"
  | "crop"
  | "debris";

export type ToolFamily =
  | "hand"
  | "axe"
  | "pickaxe"
  | "shovel"
  | "hoe"
  | "rod"
  | "knife"
  | "any";

export interface HarvestDrop {
  itemId: string;
  name: string;
  emoji: string;
  minQty: number;
  maxQty: number;
  /** 0..1 */
  chance: number;
  /** Optional model key for inventory 3D icon */
  model?: string;
}

export interface HarvestColliderSpec {
  /** Box half-extents around origin (world units) */
  halfExtents: { x: number; y: number; z: number };
  /** Offset from instance origin to collider center */
  offset?: { x: number; y: number; z: number };
  layer: number;
  /** Prefer mesh trimesh when GLB present (baked offline) */
  preferMesh?: boolean;
}

export interface HarvestAnimSpec {
  /** Player one-shot candidates when harvesting this def */
  playerSwing: string[];
  /** Idle loop on the harvestable mesh (sway / sparkle) */
  idle?: string[];
  /** Hit react on node */
  hit?: string[];
  /** Break / fall sequence */
  destroy: string[];
  /** Chunk scatter count for destruction VFX */
  chunkCount: number;
  /** Post-process pulse on break */
  breakFx: "none" | "dust" | "spark" | "leaf" | "splash" | "bone";
}

export interface HarvestDef {
  /** hrvd_<slug> */
  id: string;
  slug: string;
  name: string;
  description: string;
  kind: HarvestKind;
  modelKey?: string;
  /** Optional CDN multipack + isolation (stylised rocks / woods foliage). */
  packKey?: string;
  meshName?: string;
  requiredTool: ToolFamily;
  profession: ProfessionId;
  skillLevel: number;
  maxHealth: number;
  /** Seconds until regrow after fully harvested */
  respawnSec: number;
  /** Partial regrow stages (0..1 health fractions that look different) */
  regrowStages?: number[];
  experience: number;
  drops: HarvestDrop[];
  zones: string[];
  collider: HarvestColliderSpec;
  anim: HarvestAnimSpec;
  /** Optional time-of-day gate (0–24 world hours) */
  timeRestriction?: { start: number; end: number };
  /** When true, node never despawns (fishing spot) — only cooldown */
  persistent?: boolean;
  /** After a full break, spawn this leftover node (harvested rock / stump). */
  remainderSlug?: string;
  remainderScale?: number;
}

function def(
  slug: string,
  partial: Omit<HarvestDef, "id" | "slug">,
): HarvestDef {
  return { id: definitionId(slug), slug, ...partial };
}

const TREE_COLLIDER: HarvestColliderSpec = {
  halfExtents: { x: 0.55, y: 1.6, z: 0.55 },
  offset: { x: 0, y: 1.6, z: 0 },
  layer: HarvestLayer.HARVESTABLE,
  preferMesh: true,
};

const ORE_COLLIDER: HarvestColliderSpec = {
  halfExtents: { x: 0.7, y: 0.55, z: 0.7 },
  offset: { x: 0, y: 0.55, z: 0 },
  layer: HarvestLayer.HARVESTABLE,
};

const HERB_COLLIDER: HarvestColliderSpec = {
  halfExtents: { x: 0.35, y: 0.4, z: 0.35 },
  offset: { x: 0, y: 0.35, z: 0 },
  layer: HarvestLayer.HARVESTABLE,
};

export const HARVEST_DEFS: HarvestDef[] = [
  def("oak_tree", {
    name: "Oak Tree",
    description:
      "Sturdy oak — Kenney CDN tree_oak (SI canopy). Yields logs; player axe swing uses explorer clips.",
    kind: "tree",
    /** Fleet Kenney single GLB — preferred over missing local tree.fbx */
    modelKey: "kenney_oak_tree",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 1,
    maxHealth: 100,
    respawnSec: 300,
    regrowStages: [0.2, 0.45, 0.7, 1.0],
    experience: 15,
    drops: [
      { itemId: "oak_log", name: "Oak Log", emoji: "🪵", minQty: 3, maxQty: 8, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 1, maxQty: 4, chance: 0.45 },
    ],
    zones: ["forest", "plains", "home", "sector", "event"],
    collider: TREE_COLLIDER,
    anim: {
      /** Explorer / Danger Room weapon skill swing aliases (CharacterAnimator) */
      playerSwing: ["Axe", "Chop", "Harvest", "Attack", "SwordAttack", "GreatSword"],
      idle: ["Idle", "Sway"],
      hit: ["Hit"],
      destroy: ["Fall", "Death"],
      chunkCount: 6,
      breakFx: "leaf",
    },
  }),
  def("kenney_pine_tree", {
    name: "Pine Tree",
    description: "Kenney nature-kit pine — home/plains woodcutting.",
    kind: "tree",
    modelKey: "kenney_pine_tree",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 1,
    maxHealth: 95,
    respawnSec: 280,
    regrowStages: [0.25, 0.55, 1.0],
    experience: 14,
    drops: [
      { itemId: "oak_log", name: "Pine Log", emoji: "🪵", minQty: 2, maxQty: 7, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 1, maxQty: 4, chance: 0.5 },
    ],
    zones: ["forest", "plains", "home", "mountain", "sector"],
    collider: TREE_COLLIDER,
    anim: {
      playerSwing: ["Axe", "Attack", "SwordAttack"],
      idle: ["Sway"],
      destroy: ["Fall"],
      chunkCount: 6,
      breakFx: "leaf",
    },
  }),
  def("kenney_flower_herb", {
    name: "Wild Flower",
    description: "Kenney flower — herbalism scatter on green islands.",
    kind: "herb",
    modelKey: "kenney_flower",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 12,
    respawnSec: 80,
    experience: 3,
    drops: [
      { itemId: "herb", name: "Herb", emoji: "☘️", minQty: 1, maxQty: 2, chance: 1 },
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 0, maxQty: 2, chance: 0.35 },
    ],
    zones: ["plains", "home", "forest", "sector", "event"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 2,
      breakFx: "leaf",
    },
  }),
  def("redwood_tree", {
    name: "Redwood",
    description:
      "Tall stylized redwood (4–8 m) from stylised_redwood_trees pack — sector green belts. Respawn canopy uses plant_generation_only_leaves stages.",
    kind: "tree",
    modelKey: "redwood_tree",
    packKey: "stylised_redwood_trees",
    meshName: "TreePackDisplayScene_TreeBig001:Wood_0",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 3,
    maxHealth: 140,
    respawnSec: 420,
    // Leaf canopy stages (bare → buds → mid → full) via foliageGrowth.leavesForRegrowStage
    regrowStages: [0.2, 0.45, 0.7, 1.0],
    experience: 22,
    drops: [
      { itemId: "oak_log", name: "Redwood Log", emoji: "🪵", minQty: 4, maxQty: 10, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 2, maxQty: 5, chance: 0.5 },
    ],
    zones: ["forest", "sector", "event", "home", "plains"],
    collider: {
      ...TREE_COLLIDER,
      halfExtents: { x: 0.7, y: 3.2, z: 0.7 },
      offset: { x: 0, y: 3.2, z: 0 },
    },
    anim: {
      playerSwing: ["Axe", "Attack"],
      idle: ["Sway"],
      destroy: ["Fall"],
      chunkCount: 8,
      breakFx: "leaf",
    },
  }),
  def("green_plant", {
    name: "Green Plant",
    description: "plants_asset_set foliage for green areas (fiber / herbs).",
    kind: "herb",
    modelKey: "green_plant",
    packKey: "plants_asset_set",
    meshName: "Object_4",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 22,
    respawnSec: 100,
    experience: 4,
    drops: [
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 1, maxQty: 4, chance: 1 },
      { itemId: "herb", name: "Herb", emoji: "☘️", minQty: 1, maxQty: 2, chance: 0.4 },
    ],
    zones: ["forest", "plains", "sector", "event", "home", "beach"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 3,
      breakFx: "leaf",
    },
  }),
  def("florida_fern", {
    name: "Florida Fern",
    description: "florida_foliage fern — understory green for sectors and mossy rocks.",
    kind: "herb",
    modelKey: "florida_fern",
    packKey: "florida_foliage",
    meshName: "fern_3",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 18,
    respawnSec: 90,
    regrowStages: [0.35, 0.7, 1],
    experience: 4,
    drops: [
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 1, maxQty: 3, chance: 1 },
      { itemId: "herb", name: "Herb", emoji: "☘️", minQty: 1, maxQty: 2, chance: 0.5 },
    ],
    zones: ["forest", "sector", "event", "home", "tropical", "beach"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 3,
      breakFx: "leaf",
    },
  }),
  def("florida_palm_plant", {
    name: "Florida Palm Plant",
    description: "florida_foliage palm_plant03 — tropical green scatter.",
    kind: "herb",
    modelKey: "florida_palm_plant",
    packKey: "florida_foliage",
    meshName: "palm_plant03_13",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 28,
    respawnSec: 120,
    regrowStages: [0.4, 1],
    experience: 5,
    drops: [
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 2, maxQty: 4, chance: 1 },
    ],
    zones: ["tropical", "beach", "sector", "event"],
    collider: {
      ...HERB_COLLIDER,
      halfExtents: { x: 0.45, y: 0.7, z: 0.45 },
      offset: { x: 0, y: 0.5, z: 0 },
    },
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 4,
      breakFx: "leaf",
    },
  }),
  def("alien_coral", {
    name: "Reef Fern",
    description: "Beach / reef flora (uses shipped Florida pack until alien_plants_kit is on CDN).",
    kind: "herb",
    modelKey: "florida_fern",
    packKey: "florida_foliage",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 35,
    respawnSec: 200,
    regrowStages: [0.35, 0.7, 1],
    experience: 8,
    drops: [
      { itemId: "fiber", name: "Sea Fiber", emoji: "🪸", minQty: 1, maxQty: 3, chance: 1 },
      { itemId: "herb", name: "Reef Herb", emoji: "🌿", minQty: 1, maxQty: 2, chance: 0.4 },
    ],
    zones: ["beach", "tropical", "underwater", "sector", "event"],
    collider: {
      ...HERB_COLLIDER,
      halfExtents: { x: 0.5, y: 0.6, z: 0.5 },
      offset: { x: 0, y: 0.4, z: 0 },
    },
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 4,
      breakFx: "splash",
    },
  }),
  def("asiatic_lily", {
    name: "Asiatic Lily",
    description: "Mountain flower for scenic peaks (no-dungeon mountain islands).",
    kind: "herb",
    modelKey: "asiatic_lily",
    packKey: "asiatic_lily",
    meshName: "GFAL01",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 2,
    maxHealth: 20,
    respawnSec: 150,
    regrowStages: [0.5, 1],
    experience: 6,
    drops: [
      { itemId: "herb", name: "Lily Petal", emoji: "🪷", minQty: 1, maxQty: 3, chance: 1 },
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 1, maxQty: 2, chance: 0.35 },
    ],
    zones: ["mountain", "sector", "event", "home"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Break"],
      chunkCount: 3,
      breakFx: "leaf",
    },
  }),
  def("nature_tree_vol1", {
    name: "Stylized Tree",
    description: "Nature pack vol.1 tree for islands, events, and maps.",
    kind: "tree",
    modelKey: "nature_tree_vol1",
    packKey: "stylized_nature_pack_vol1",
    meshName: "Object_2",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 1,
    maxHealth: 110,
    respawnSec: 320,
    regrowStages: [0.2, 0.45, 0.7, 1.0],
    experience: 16,
    drops: [
      { itemId: "oak_log", name: "Log", emoji: "🪵", minQty: 3, maxQty: 8, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 1, maxQty: 4, chance: 0.45 },
    ],
    zones: ["forest", "island", "sector", "event", "plains", "home"],
    collider: TREE_COLLIDER,
    anim: {
      playerSwing: ["Axe", "Attack"],
      idle: ["Sway"],
      destroy: ["Fall"],
      chunkCount: 6,
      breakFx: "leaf",
    },
  }),
  def("pine_tree", {
    name: "Pine Tree",
    description: "Tall pine — more sticks, fewer planks.",
    kind: "tree",
    modelKey: "tree_pine",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 3,
    maxHealth: 120,
    respawnSec: 360,
    regrowStages: [0.3, 0.65, 1],
    experience: 18,
    drops: [
      { itemId: "oak_log", name: "Pine Log", emoji: "🪵", minQty: 2, maxQty: 6, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 2, maxQty: 6, chance: 0.6 },
    ],
    zones: ["forest", "mountains"],
    collider: TREE_COLLIDER,
    anim: {
      playerSwing: ["Axe", "Attack"],
      destroy: ["Fall"],
      chunkCount: 7,
      breakFx: "leaf",
    },
  }),
  def("palm_tree", {
    name: "Beach Palm",
    description: "Tropical palm — Kenney pirate-kit palm-straight (SI ~4.2 m).",
    kind: "tree",
    modelKey: "kenney_palm",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 2,
    maxHealth: 90,
    respawnSec: 320,
    regrowStages: [0.3, 0.6, 1],
    experience: 16,
    drops: [
      { itemId: "oak_log", name: "Palm Log", emoji: "🪵", minQty: 2, maxQty: 6, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 2, maxQty: 5, chance: 0.55 },
    ],
    zones: ["beach", "island", "tropical", "home"],
    collider: {
      ...TREE_COLLIDER,
      halfExtents: { x: 0.45, y: 2.2, z: 0.45 },
      offset: { x: 0, y: 2.2, z: 0 },
    },
    anim: {
      playerSwing: ["Axe", "Attack", "SwordAttack"],
      idle: ["Sway"],
      destroy: ["Fall"],
      chunkCount: 6,
      breakFx: "leaf",
    },
  }),
  def("rock_chunk", {
    name: "Rock Chunk",
    description: "Harvestable stone — Kenney cliff block (1 m SI) with pickaxe swings.",
    kind: "ore",
    modelKey: "kenney_cliff_rock",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 1,
    maxHealth: 55,
    respawnSec: 200,
    experience: 8,
    drops: [
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 3, maxQty: 8, chance: 1 },
      { itemId: "flint", name: "Flint", emoji: "🔺", minQty: 1, maxQty: 3, chance: 0.35 },
    ],
    zones: ["beach", "island", "plains", "mountains", "home", "sector", "event"],
    collider: {
      ...ORE_COLLIDER,
      halfExtents: { x: 0.65, y: 0.5, z: 0.65 },
      offset: { x: 0, y: 0.45, z: 0 },
    },
    anim: {
      playerSwing: ["Pickaxe", "Mine", "Harvest", "Attack"],
      hit: ["Hit"],
      destroy: ["Break"],
      chunkCount: 5,
      breakFx: "dust",
    },
    remainderSlug: "harvested_rock",
    remainderScale: 0.42,
  }),
  def("mossy_rock_chunk", {
    name: "Mossy Rock",
    description: "Moss-covered boulder — stone + fiber flecks (stylised Mossy_Rock*).",
    kind: "ore",
    modelKey: "mossy_rock",
    packKey: "stylised_rocks",
    meshName: "Mossy_Rock3",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 1,
    maxHealth: 60,
    respawnSec: 220,
    experience: 9,
    drops: [
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 2, maxQty: 7, chance: 1 },
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 1, maxQty: 2, chance: 0.4 },
    ],
    zones: ["forest", "island", "home", "sector", "event"],
    collider: {
      ...ORE_COLLIDER,
      halfExtents: { x: 0.7, y: 0.55, z: 0.7 },
      offset: { x: 0, y: 0.5, z: 0 },
    },
    anim: {
      playerSwing: ["Pickaxe", "Mine", "Harvest", "Attack"],
      hit: ["Hit"],
      destroy: ["Break"],
      chunkCount: 5,
      breakFx: "dust",
    },
    remainderSlug: "harvested_rock",
    remainderScale: 0.4,
  }),
  def("harvested_rock", {
    name: "Harvested Rock",
    description: "Leftover core after a chunk break — smaller pick target, more stone chips.",
    kind: "ore",
    modelKey: "kenney_cliff_rock",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 1,
    maxHealth: 22,
    respawnSec: 90,
    experience: 3,
    drops: [
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 1, maxQty: 3, chance: 1 },
    ],
    zones: ["beach", "island", "plains", "mountains", "home", "sector", "event"],
    collider: {
      ...ORE_COLLIDER,
      halfExtents: { x: 0.32, y: 0.22, z: 0.32 },
      offset: { x: 0, y: 0.2, z: 0 },
    },
    anim: {
      playerSwing: ["Pickaxe", "Mine", "Harvest", "Attack"],
      destroy: ["Break"],
      chunkCount: 4,
      breakFx: "dust",
    },
  }),
  def("wheat_crop", {
    name: "Wheat",
    description: "Farming pack crop — hoe/harvest swing, grain debris on chop.",
    kind: "crop",
    modelKey: "kenney_flower",
    requiredTool: "hoe",
    profession: "farming",
    skillLevel: 1,
    maxHealth: 16,
    respawnSec: 75,
    regrowStages: [0.35, 0.7, 1],
    experience: 5,
    drops: [
      { itemId: "wheat", name: "Wheat", emoji: "🌾", minQty: 1, maxQty: 4, chance: 1 },
      { itemId: "fiber", name: "Straw", emoji: "🌿", minQty: 0, maxQty: 2, chance: 0.4 },
    ],
    zones: ["plains", "home", "farm", "sector"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Hoe", "Harvest", "Gather", "Attack"],
      idle: ["Sway"],
      destroy: ["Picked", "Break"],
      chunkCount: 5,
      breakFx: "leaf",
    },
  }),
  def("woods_boulder", {
    name: "Woods Boulder",
    description: "House-in-the-woods icosphere rock — dense stone for home/sector seeds.",
    kind: "ore",
    modelKey: "woods_boulder",
    packKey: "rocks_and_foliage_woods",
    meshName: "Icosphere.002",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 1,
    maxHealth: 70,
    respawnSec: 240,
    experience: 10,
    drops: [
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 4, maxQty: 9, chance: 1 },
      { itemId: "flint", name: "Flint", emoji: "🔺", minQty: 1, maxQty: 2, chance: 0.3 },
    ],
    zones: ["forest", "home", "sector", "event"],
    collider: {
      ...ORE_COLLIDER,
      halfExtents: { x: 0.75, y: 0.6, z: 0.75 },
      offset: { x: 0, y: 0.55, z: 0 },
    },
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      destroy: ["Break"],
      chunkCount: 6,
      breakFx: "dust",
    },
  }),
  def("woods_grass_bush", {
    name: "Woods Grass Bush",
    description: "Foliage bush from rocks_and_foliage_woods pack — fiber + herbs.",
    kind: "herb",
    modelKey: "woods_grass_bush",
    packKey: "rocks_and_foliage_woods",
    meshName: "grass bush",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 1,
    maxHealth: 25,
    respawnSec: 120,
    experience: 5,
    drops: [
      { itemId: "fiber", name: "Fiber", emoji: "🌿", minQty: 2, maxQty: 5, chance: 1 },
      { itemId: "herb", name: "Herb", emoji: "☘️", minQty: 1, maxQty: 2, chance: 0.45 },
    ],
    zones: ["forest", "home", "sector", "event", "plains"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Attack", "Gather"],
      destroy: ["Break"],
      chunkCount: 3,
      breakFx: "leaf",
    },
  }),
  def("iron_ore_node", {
    name: "Iron Ore Deposit",
    description: "Mineable iron vein.",
    kind: "ore",
    modelKey: "plain_rock",
    packKey: "stylised_rocks",
    meshName: "Plain_Rock12",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 5,
    maxHealth: 150,
    respawnSec: 600,
    experience: 25,
    drops: [
      { itemId: "iron_ingot", name: "Iron Ore", emoji: "⚙️", minQty: 2, maxQty: 5, chance: 1 },
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 1, maxQty: 3, chance: 0.5 },
    ],
    zones: ["mountains", "cave"],
    collider: ORE_COLLIDER,
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      hit: ["Hit"],
      destroy: ["Break", "Death"],
      chunkCount: 8,
      breakFx: "spark",
    },
  }),
  def("gold_ore_node", {
    name: "Gold Ore Deposit",
    description: "Rare gold vein.",
    kind: "ore",
    modelKey: "rock4",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 15,
    maxHealth: 200,
    respawnSec: 1800,
    experience: 75,
    drops: [
      { itemId: "gold_ingot", name: "Gold Ore", emoji: "🥇", minQty: 1, maxQty: 3, chance: 1 },
      { itemId: "diamond", name: "Raw Gem", emoji: "💎", minQty: 1, maxQty: 1, chance: 0.12 },
    ],
    zones: ["deep_cave", "mountains", "event", "turtle"],
    collider: ORE_COLLIDER,
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      destroy: ["Break"],
      chunkCount: 10,
      breakFx: "spark",
    },
  }),
  def("crystal_node", {
    name: "Crystal Node",
    description: "Bonus crystal cluster — turtle disc / event reward harvest.",
    kind: "crystal",
    modelKey: "plain_rock",
    packKey: "stylised_rocks",
    meshName: "Plain_Rock16",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 8,
    maxHealth: 120,
    respawnSec: 900,
    experience: 40,
    drops: [
      { itemId: "crystal", name: "Crystal Shard", emoji: "💎", minQty: 2, maxQty: 5, chance: 1 },
      { itemId: "diamond", name: "Raw Gem", emoji: "💠", minQty: 1, maxQty: 1, chance: 0.18 },
    ],
    zones: ["event", "turtle", "mountains", "deep_cave"],
    collider: ORE_COLLIDER,
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      destroy: ["Break"],
      chunkCount: 8,
      breakFx: "spark",
    },
  }),
  def("rare_ore_node", {
    name: "Rare Material Vein",
    description: "Rare materials for craft — high-tier event / turtle island node.",
    kind: "ore",
    modelKey: "plain_rock",
    packKey: "stylised_rocks",
    meshName: "Plain_Rock20",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 12,
    maxHealth: 180,
    respawnSec: 1200,
    experience: 55,
    drops: [
      { itemId: "rare_ore", name: "Rare Ore", emoji: "✨", minQty: 1, maxQty: 3, chance: 1 },
      { itemId: "crystal", name: "Crystal Shard", emoji: "💎", minQty: 1, maxQty: 2, chance: 0.35 },
      { itemId: "gold_ingot", name: "Gold Dust", emoji: "🥇", minQty: 1, maxQty: 1, chance: 0.25 },
    ],
    zones: ["event", "turtle", "deep_cave"],
    collider: ORE_COLLIDER,
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      destroy: ["Break"],
      chunkCount: 10,
      breakFx: "spark",
    },
  }),
  def("stone_node", {
    name: "Loose Stone",
    description: "Surface stone for building.",
    kind: "ore",
    modelKey: "rock4",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 1,
    maxHealth: 40,
    respawnSec: 180,
    experience: 6,
    drops: [
      { itemId: "stone", name: "Stone", emoji: "🪨", minQty: 2, maxQty: 6, chance: 1 },
      { itemId: "flint", name: "Flint", emoji: "🔺", minQty: 1, maxQty: 2, chance: 0.25 },
    ],
    zones: ["plains", "mountains", "beach"],
    collider: { ...ORE_COLLIDER, halfExtents: { x: 0.45, y: 0.35, z: 0.45 } },
    anim: {
      playerSwing: ["Pickaxe", "Mine", "Harvest", "Attack"],
      destroy: ["Break"],
      chunkCount: 4,
      breakFx: "dust",
    },
    remainderSlug: "harvested_rock",
    remainderScale: 0.38,
  }),
  def("herb_moonpetal", {
    name: "Moonpetal Flower",
    description: "Blooms at night.",
    kind: "herb",
    requiredTool: "hand",
    profession: "herbalism",
    skillLevel: 10,
    maxHealth: 1,
    respawnSec: 900,
    experience: 30,
    drops: [
      { itemId: "health_potion", name: "Moonpetal", emoji: "🌸", minQty: 1, maxQty: 3, chance: 1 },
    ],
    zones: ["forest", "fabled_grove"],
    timeRestriction: { start: 20, end: 6 },
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Attack"],
      destroy: ["Picked"],
      chunkCount: 2,
      breakFx: "leaf",
    },
  }),
  def("berry_bush", {
    name: "Berry Bush",
    description: "Edible berries; regrows quickly.",
    kind: "herb",
    requiredTool: "hand",
    profession: "farming",
    skillLevel: 1,
    maxHealth: 20,
    respawnSec: 120,
    regrowStages: [0.5, 1],
    experience: 8,
    drops: [
      { itemId: "apple", name: "Berries", emoji: "🫐", minQty: 1, maxQty: 4, chance: 1 },
    ],
    zones: ["forest", "plains"],
    collider: HERB_COLLIDER,
    anim: {
      playerSwing: ["Gather", "Harvest", "Hoe"],
      destroy: ["Picked"],
      chunkCount: 3,
      breakFx: "leaf",
    },
  }),
  def("fishing_spot", {
    name: "Fishing Spot",
    description: "Calm water — cast a line.",
    kind: "fishing",
    requiredTool: "rod",
    profession: "fishing",
    skillLevel: 1,
    maxHealth: 30,
    respawnSec: 60,
    experience: 10,
    persistent: true,
    drops: [
      { itemId: "bread", name: "Common Fish", emoji: "🐟", minQty: 1, maxQty: 1, chance: 0.65 },
      { itemId: "gold", name: "Shiny Scale", emoji: "✨", minQty: 1, maxQty: 2, chance: 0.15 },
    ],
    zones: ["beach", "river", "lake"],
    collider: {
      halfExtents: { x: 1.2, y: 0.4, z: 1.2 },
      offset: { x: 0, y: 0.1, z: 0 },
      layer: HarvestLayer.TRIGGER,
    },
    anim: {
      playerSwing: ["Cast", "Attack"],
      idle: ["Ripple"],
      destroy: ["Splash"],
      chunkCount: 0,
      breakFx: "splash",
    },
  }),
  def("beach_scrap", {
    name: "Washed-Up Scrap",
    description: "Debris the tide left behind.",
    kind: "scrap",
    requiredTool: "hand",
    profession: "scavenging",
    skillLevel: 1,
    maxHealth: 15,
    respawnSec: 240,
    experience: 5,
    drops: [
      { itemId: "stick", name: "Driftwood", emoji: "🪵", minQty: 1, maxQty: 3, chance: 0.7 },
      { itemId: "string", name: "Tangled Cord", emoji: "🧵", minQty: 1, maxQty: 2, chance: 0.35 },
      { itemId: "iron_ingot", name: "Rusty Nail", emoji: "⚙️", minQty: 1, maxQty: 1, chance: 0.12 },
      { itemId: "gold", name: "Coin", emoji: "🪙", minQty: 1, maxQty: 3, chance: 0.08 },
    ],
    zones: ["beach"],
    collider: {
      halfExtents: { x: 0.5, y: 0.25, z: 0.5 },
      offset: { x: 0, y: 0.2, z: 0 },
      layer: HarvestLayer.SCRAP,
    },
    anim: {
      playerSwing: ["Gather"],
      destroy: ["Pickup"],
      chunkCount: 2,
      breakFx: "dust",
    },
  }),
  def("wild_boar", {
    name: "Wild Boar",
    description: "Skittish game animal.",
    kind: "animal",
    modelKey: "pig",
    requiredTool: "knife",
    profession: "hunting",
    skillLevel: 4,
    maxHealth: 80,
    respawnSec: 480,
    experience: 22,
    drops: [
      { itemId: "leather", name: "Hide", emoji: "🟤", minQty: 1, maxQty: 2, chance: 1 },
      { itemId: "bread", name: "Raw Meat", emoji: "🥩", minQty: 1, maxQty: 3, chance: 0.9 },
    ],
    zones: ["forest", "plains"],
    collider: {
      halfExtents: { x: 0.55, y: 0.55, z: 0.9 },
      offset: { x: 0, y: 0.55, z: 0 },
      layer: HarvestLayer.ANIMAL,
      preferMesh: true,
    },
    anim: {
      playerSwing: ["Attack", "SwordAttack"],
      idle: ["Idle"],
      hit: ["Hit"],
      destroy: ["Death"],
      chunkCount: 0,
      breakFx: "bone",
    },
  }),
  def("crystal_formation", {
    name: "Crystal Formation",
    description: "Magical crystal cluster.",
    kind: "crystal",
    requiredTool: "pickaxe",
    profession: "mining",
    skillLevel: 20,
    maxHealth: 250,
    respawnSec: 3600,
    experience: 100,
    drops: [
      { itemId: "diamond", name: "Magic Crystal", emoji: "💎", minQty: 1, maxQty: 2, chance: 1 },
      { itemId: "mana_potion", name: "Enchanted Dust", emoji: "✨", minQty: 1, maxQty: 3, chance: 0.5 },
    ],
    zones: ["crystal_cave", "cave"],
    collider: ORE_COLLIDER,
    anim: {
      playerSwing: ["Pickaxe", "Attack"],
      idle: ["Sparkle"],
      destroy: ["Shatter"],
      chunkCount: 12,
      breakFx: "spark",
    },
  }),
];

const BY_ID = new Map(HARVEST_DEFS.map((d) => [d.id, d]));
const BY_SLUG = new Map(HARVEST_DEFS.map((d) => [d.slug, d]));

export function getHarvestDef(idOrSlug: string): HarvestDef | undefined {
  return BY_ID.get(idOrSlug) ?? BY_SLUG.get(idOrSlug) ?? BY_ID.get(definitionId(idOrSlug));
}

export function allHarvestDefs(): HarvestDef[] {
  return HARVEST_DEFS.slice();
}

export function defsForZone(zone: string): HarvestDef[] {
  return HARVEST_DEFS.filter((d) => d.zones.includes(zone));
}

/** Map terrain block types → harvest def (when mining voxels). */
export const BLOCK_TO_HARVEST: Record<string, string> = {
  log: "oak_tree",
  pinelog: "pine_tree",
  stone: "rock_chunk",
  deep: "iron_ore_node",
  grass: "berry_bush",
  sand: "beach_scrap",
};
