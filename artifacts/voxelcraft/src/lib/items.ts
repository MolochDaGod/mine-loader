import type { InventoryItem } from "./gameTypes";

/** Tool/weapon items backed by 3D models (modelLibrary TOOLS keys). The emoji
 *  is the fallback icon when WebGL can't render the model thumbnail. */
export const TOOL_ITEMS: InventoryItem[] = [
  { id: "axe_wood", name: "Wooden Axe", emoji: "🪓", count: 1, model: "axe_wood" },
  { id: "axe_stone", name: "Stone Axe", emoji: "🪓", count: 1, model: "axe_stone" },
  { id: "axe_gold", name: "Golden Axe", emoji: "🪓", count: 1, model: "axe_gold" },
  { id: "axe_diamond", name: "Diamond Axe", emoji: "🪓", count: 1, model: "axe_diamond" },
  { id: "pickaxe_wood", name: "Wooden Pickaxe", emoji: "⛏️", count: 1, model: "pickaxe_wood" },
  { id: "pickaxe_stone", name: "Stone Pickaxe", emoji: "⛏️", count: 1, model: "pickaxe_stone" },
  { id: "pickaxe_gold", name: "Golden Pickaxe", emoji: "⛏️", count: 1, model: "pickaxe_gold" },
  { id: "pickaxe_diamond", name: "Diamond Pickaxe", emoji: "⛏️", count: 1, model: "pickaxe_diamond" },
  { id: "shovel_wood", name: "Wooden Shovel", emoji: "🥄", count: 1, model: "shovel_wood" },
  { id: "shovel_stone", name: "Stone Shovel", emoji: "🥄", count: 1, model: "shovel_stone" },
  { id: "shovel_gold", name: "Golden Shovel", emoji: "🥄", count: 1, model: "shovel_gold" },
  { id: "shovel_diamond", name: "Diamond Shovel", emoji: "🥄", count: 1, model: "shovel_diamond" },
  { id: "sword_wood", name: "Wooden Sword", emoji: "🗡️", count: 1, model: "sword_wood" },
  { id: "sword_stone", name: "Stone Sword", emoji: "🗡️", count: 1, model: "sword_stone" },
  { id: "sword_gold", name: "Golden Sword", emoji: "🗡️", count: 1, model: "sword_gold" },
  { id: "sword_diamond", name: "Diamond Sword", emoji: "🗡️", count: 1, model: "sword_diamond" },
  // Ranged weapon: a crossbow whose held view-model is built procedurally in
  // the engine (model key "crossbow", no asset file — the 🏹 emoji is the
  // inventory icon). Equipping it shows the precise reticle and fires bolts.
  { id: "crossbow", name: "Crossbow", emoji: "🏹", count: 1, model: "crossbow", ranged: true },
];

const tool = (id: string) => TOOL_ITEMS.find((t) => t.id === id)!;

/** True when the held item is a ranged weapon (drives the precise crosshair,
 *  left-click projectile fire, and the ammo HUD). */
export function isRangedItem(item?: InventoryItem | null): boolean {
  return !!item?.ranged;
}

/** Inventory id of the consumable crossbow ammo. */
export const BOLT_ITEM_ID = "bolt";

/** The stackable bolt/ammo item the crossbow consumes when firing. Restocked
 *  by recovering spent bolts off the ground in Play mode. */
export const BOLT_ITEM: InventoryItem = {
  id: BOLT_ITEM_ID,
  name: "Crossbow Bolt",
  emoji: "➳",
  count: 0,
};

/** Total bolts the player is carrying across inventory slots. */
export function countBolts(inv: InventoryItem[]): number {
  return inv.reduce((n, it) => (it.id === BOLT_ITEM_ID ? n + it.count : n), 0);
}

/** Total count of a given item id across all inventory slots. */
export function countItem(inv: InventoryItem[], id: string): number {
  return inv.reduce((n, it) => (it.id === id ? n + it.count : n), 0);
}

/** Bolt crafting recipe: a wooden shaft (oak log) + a hard tip (stone) yield a
 *  stack of bolts. Inputs are validated against the inventory before crafting. */
export const BOLT_RECIPE: { id: string; name: string; emoji: string; count: number }[] = [
  { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 1 },
  { id: "stone", name: "Stone", emoji: "🪨", count: 1 },
];

/** Number of bolts produced by one craft of BOLT_RECIPE. */
export const BOLT_CRAFT_YIELD = 6;

/** True when the inventory holds every input the bolt recipe requires. */
export function canCraftBolts(inv: InventoryItem[]): boolean {
  return BOLT_RECIPE.every((r) => countItem(inv, r.id) >= r.count);
}

/** Consume the bolt recipe inputs and add BOLT_CRAFT_YIELD bolts. Returns the
 *  inventory unchanged when the inputs are missing. Input stacks that hit zero
 *  are dropped; the crafted bolts fold into the existing quiver slot via
 *  withBoltCount (which also collapses duplicate bolt slots). */
export function craftBolts(inv: InventoryItem[]): InventoryItem[] {
  if (!canCraftBolts(inv)) return inv;
  const need = new Map(BOLT_RECIPE.map((r) => [r.id, r.count] as const));
  const next: InventoryItem[] = [];
  for (const it of inv) {
    const remaining = need.get(it.id) ?? 0;
    if (remaining > 0) {
      const take = Math.min(remaining, it.count);
      need.set(it.id, remaining - take);
      const left = it.count - take;
      if (left > 0) next.push({ ...it, count: left });
    } else {
      next.push(it);
    }
  }
  return withBoltCount(next, countBolts(next) + BOLT_CRAFT_YIELD);
}

/** Return a new inventory with the player's bolt count set to `count`. Updates
 *  the existing bolt slot (folding any extras into it) or appends one if none
 *  exists. The quiver slot is kept even at zero so the HUD/inventory still
 *  shows the player can carry bolts. */
export function withBoltCount(
  inv: InventoryItem[],
  count: number,
): InventoryItem[] {
  const c = Math.max(0, Math.floor(count));
  let assigned = false;
  const next: InventoryItem[] = [];
  for (const it of inv) {
    if (it.id === BOLT_ITEM_ID) {
      if (assigned) continue; // collapse duplicate bolt slots
      assigned = true;
      next.push({ ...it, count: c });
    } else {
      next.push(it);
    }
  }
  if (!assigned) next.push({ ...BOLT_ITEM, count: c });
  return next;
}

/** A single stack of loot granted from a chest. Mirrors the inventory item
 *  shape so it can be folded straight into the player's inventory. */
export interface LootStack {
  id: string;
  name: string;
  emoji: string;
  count: number;
  /** modelLibrary key for tool loot (so it keeps its 3D icon in the inventory) */
  model?: string;
}

/** Loot building blocks: each entry is a possible drop with its metadata and a
 *  randomized count range. The roller picks a few of these per chest. */
interface LootDef {
  id: string;
  name: string;
  emoji: string;
  min: number;
  max: number;
  model?: string;
}

const randInt = (min: number, max: number) =>
  Math.floor(min + Math.random() * (max - min + 1));

/** Pull `n` distinct entries from a weighted-ish pool (plain random sample). */
function sample<T>(pool: T[], n: number): T[] {
  const copy = pool.slice();
  const out: T[] = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  }
  return out;
}

// Common loot found in both village and dungeon chests (food + basic blocks).
const COMMON_LOOT: LootDef[] = [
  { id: "bread", name: "Bread", emoji: "🍞", min: 1, max: 3 },
  { id: "apple", name: "Apple", emoji: "🍎", min: 1, max: 3 },
  { id: "torch", name: "Torch", emoji: "🔦", min: 2, max: 6 },
  { id: "oak_log", name: "Oak Log", emoji: "🪵", min: 2, max: 6 },
  { id: "stone", name: "Stone", emoji: "🪨", min: 4, max: 10 },
];

// Rarer, higher-value loot reserved for dungeon chests.
const DUNGEON_LOOT: LootDef[] = [
  { id: "sword_gold", name: "Golden Sword", emoji: "🗡️", min: 1, max: 1, model: "sword_gold" },
  { id: "pickaxe_gold", name: "Golden Pickaxe", emoji: "⛏️", min: 1, max: 1, model: "pickaxe_gold" },
  { id: "axe_gold", name: "Golden Axe", emoji: "🪓", min: 1, max: 1, model: "axe_gold" },
];

const rollDef = (d: LootDef): LootStack => ({
  id: d.id,
  name: d.name,
  emoji: d.emoji,
  count: randInt(d.min, d.max),
  ...(d.model ? { model: d.model } : {}),
});

/** Roll the contents of a chest. Dungeon chests yield more bolts, more stacks,
 *  and a chance at a rarer tool than ordinary village chests. Always returns at
 *  least one stack so opening a chest is never empty. */
export function rollChestLoot(dungeon: boolean): LootStack[] {
  const loot: LootStack[] = [];
  // Bolts are the headline reward and the second way to restock ammo.
  const bolts = dungeon ? randInt(10, 18) : randInt(4, 9);
  loot.push({ ...BOLT_ITEM, count: bolts });
  // A couple of common stacks (food/blocks).
  for (const d of sample(COMMON_LOOT, dungeon ? 3 : 2)) loot.push(rollDef(d));
  // Dungeon chests sometimes also yield a rarer tool.
  if (dungeon && Math.random() < 0.5) {
    loot.push(rollDef(sample(DUNGEON_LOOT, 1)[0]));
  }
  return loot;
}

/** Hotbar (first 9 slots) leads with blocks + the diamond-tier tools so the
 *  held-in-hand view-model works out of the box; the remaining tiers live in
 *  the backpack. */
export const STARTING_INVENTORY: InventoryItem[] = [
  { id: "grass_block", name: "Grass Block", emoji: "🟩", count: 64 },
  { id: "dirt", name: "Dirt", emoji: "🟫", count: 64 },
  { id: "stone", name: "Stone", emoji: "🪨", count: 48 },
  { id: "torch", name: "Torch", emoji: "🔦", count: 16 },
  tool("sword_diamond"),
  tool("pickaxe_diamond"),
  tool("axe_diamond"),
  tool("crossbow"),
  // backpack
  { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 32 },
  { ...BOLT_ITEM, count: 48 },
  tool("shovel_diamond"),
  { id: "bread", name: "Bread", emoji: "🍞", count: 8 },
  { id: "apple", name: "Apple", emoji: "🍎", count: 5 },
  { id: "water_bucket", name: "Water Bucket", emoji: "🪣", count: 1 },
  tool("sword_gold"),
  tool("sword_stone"),
  tool("sword_wood"),
  tool("pickaxe_gold"),
  tool("pickaxe_stone"),
  tool("pickaxe_wood"),
  tool("axe_gold"),
  tool("axe_stone"),
  tool("axe_wood"),
  tool("shovel_gold"),
  tool("shovel_stone"),
  tool("shovel_wood"),
];

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 27;
