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
