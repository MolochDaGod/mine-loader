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
    description: "Sturdy oak — yields logs for crafting.",
    kind: "tree",
    modelKey: "tree",
    requiredTool: "axe",
    profession: "woodcutting",
    skillLevel: 1,
    maxHealth: 100,
    respawnSec: 300,
    regrowStages: [0.25, 0.55, 1],
    experience: 15,
    drops: [
      { itemId: "oak_log", name: "Oak Log", emoji: "🪵", minQty: 3, maxQty: 8, chance: 1 },
      { itemId: "stick", name: "Stick", emoji: "🥢", minQty: 1, maxQty: 4, chance: 0.45 },
    ],
    zones: ["forest", "plains"],
    collider: TREE_COLLIDER,
    anim: {
      playerSwing: ["Axe", "Attack", "SwordAttack"],
      idle: ["Idle", "Sway"],
      hit: ["Hit"],
      destroy: ["Fall", "Death"],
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
  def("iron_ore_node", {
    name: "Iron Ore Deposit",
    description: "Mineable iron vein.",
    kind: "ore",
    modelKey: "rock4",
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
    zones: ["deep_cave", "mountains"],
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
      playerSwing: ["Pickaxe", "Attack"],
      destroy: ["Break"],
      chunkCount: 4,
      breakFx: "dust",
    },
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
      playerSwing: ["Gather"],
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
  stone: "stone_node",
  deep: "iron_ore_node",
  grass: "berry_bush",
  sand: "beach_scrap",
};
