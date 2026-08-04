import type { AmmoKind, CosmeticSlot, InventoryItem, ItemKind } from "./gameTypes";
import { blockMeta } from "./blockCatalogMeta";
import {
  FALLEN_KINGS_HORN_ID,
  FALLEN_KINGS_HORN_ITEM,
  hornChestChance,
  loadProgress,
} from "./fallenKingsHorn";

/** Fixed hotbar length (keys 1–9). Declared early so inventory helpers can use it. */
export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 27;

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
  { id: "crossbow", name: "Crossbow", emoji: "🏹", count: 1, model: "crossbow", ranged: true, ammo: "bolt" },
  // Seeker bomb gun — projectilebomb.glb from the barrel (seeker + charged beam).
  {
    id: "seeker_gun",
    name: "Seeker Bomb Gun",
    emoji: "🔫",
    count: 1,
    model: "crossbow",
    ranged: true,
    gun: true,
    ammo: "bolt",
    damage: 4,
    kind: "weapon",
  },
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

/** Inventory id of the consumable bow ammo. */
export const ARROW_ITEM_ID = "arrow";

/** The stackable arrow item bows consume when firing. Restocked by recovering
 *  spent arrows off the ground in Play mode, from chests, or by fletching. */
export const ARROW_ITEM: InventoryItem = {
  id: ARROW_ITEM_ID,
  name: "Arrow",
  emoji: "🏹",
  count: 0,
};

/** The consumable item a given ammo kind draws from. */
export const AMMO_ITEMS: Record<AmmoKind, InventoryItem> = {
  bolt: BOLT_ITEM,
  arrow: ARROW_ITEM,
};

/** The ammo kind a ranged weapon fires (legacy ranged items default to bolt). */
export function ammoKindOf(item?: InventoryItem | null): AmmoKind {
  return item?.ammo === "arrow" ? "arrow" : "bolt";
}

/** Total bolts the player is carrying across inventory slots. */
export function countBolts(inv: InventoryItem[]): number {
  return inv.reduce((n, it) => (it.id === BOLT_ITEM_ID ? n + it.count : n), 0);
}

/** Total arrows the player is carrying across inventory slots. */
export function countArrows(inv: InventoryItem[]): number {
  return inv.reduce((n, it) => (it.id === ARROW_ITEM_ID ? n + it.count : n), 0);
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
  return withAmmoCount(inv, "bolt", count);
}

/** Return a new inventory with the player's arrow count set to `count` (same
 *  slot-folding semantics as withBoltCount). */
export function withArrowCount(
  inv: InventoryItem[],
  count: number,
): InventoryItem[] {
  return withAmmoCount(inv, "arrow", count);
}

/** Set the carried count of one ammo kind, folding duplicate slots into the
 *  first and appending a slot when none exists (kept even at zero so the
 *  HUD/inventory still shows the player can carry that ammo). */
export function withAmmoCount(
  inv: InventoryItem[],
  kind: AmmoKind,
  count: number,
): InventoryItem[] {
  const proto = AMMO_ITEMS[kind];
  const c = Math.max(0, Math.floor(count));
  let assigned = false;
  const next: InventoryItem[] = [];
  for (const it of inv) {
    if (it.id === proto.id) {
      if (assigned) continue; // collapse duplicate ammo slots
      assigned = true;
      next.push({ ...it, count: c });
    } else {
      next.push(it);
    }
  }
  if (!assigned) next.push({ ...proto, count: c });
  return next;
}

/* =====================================================
   GENERIC INVENTORY HELPERS (pure)
   Used by the crafting bench to add/consume arbitrary items, and by the
   armor/defense system. Kept pure + side-effect-free for unit testing.
===================================================== */

/** Sentinel for an empty fixed hotbar/backpack cell (keeps slot indices stable). */
export const EMPTY_SLOT_ID = "__empty__";

export function emptySlot(): InventoryItem {
  return { id: EMPTY_SLOT_ID, name: "", emoji: "", count: 0 };
}

export function isEmptySlot(it?: InventoryItem | null): boolean {
  return !it || it.count < 1 || it.id === EMPTY_SLOT_ID || it.id === "";
}

/** Add a stack to the inventory, folding into an existing slot of the same id
 *  (preserving that slot's metadata) or filling an empty hotbar cell first, else
 *  appending. Returns a new array; never mutates the input. */
export function addItem(inv: InventoryItem[], stack: InventoryItem): InventoryItem[] {
  if (stack.count <= 0 || stack.id === EMPTY_SLOT_ID)
    return inv.map((it) => ({ ...it }));
  const next = inv.map((it) => ({ ...it }));
  // Prefer merging into an existing non-empty stack of the same id.
  const slot = next.find((it) => it.id === stack.id && !isEmptySlot(it));
  if (slot) {
    const total = slot.count + stack.count;
    // Refresh gameplay metadata from the incoming stack so a crafted item
    // (which carries kind/tier/damage/armorSlot/defense/trap/model/ranged)
    // upgrades a pre-existing metadata-less slot of the same id — otherwise the
    // crafted stats would be silently dropped on merge.
    Object.assign(slot, stack);
    slot.count = total;
    return next;
  }
  // Prefer a free hotbar cell (0..HOTBAR_SIZE-1) so pickups land on the bar.
  const emptyHb = next.findIndex(
    (it, i) => i < HOTBAR_SIZE && isEmptySlot(it),
  );
  if (emptyHb >= 0) {
    next[emptyHb] = { ...stack };
    return next;
  }
  // Any other empty sentinel further in the bag.
  const emptyAny = next.findIndex((it) => isEmptySlot(it));
  if (emptyAny >= 0) {
    next[emptyAny] = { ...stack };
    return next;
  }
  next.push({ ...stack });
  return next;
}

/** Remove up to `count` of an item id from the inventory. Hotbar cells that hit
 *  zero keep a fixed empty sentinel so keys 1–9 do not shift. Backpack cells
 *  that hit zero are dropped. Returns a new array; never mutates the input. */
export function removeItem(
  inv: InventoryItem[],
  id: string,
  count: number,
): InventoryItem[] {
  if (id === EMPTY_SLOT_ID) return inv.map((it) => ({ ...it }));
  let remaining = Math.max(0, Math.floor(count));
  const next: InventoryItem[] = [];
  inv.forEach((it, index) => {
    if (it.id === id && remaining > 0 && !isEmptySlot(it)) {
      const take = Math.min(remaining, it.count);
      remaining -= take;
      const left = it.count - take;
      if (left > 0) next.push({ ...it, count: left });
      else if (index < HOTBAR_SIZE) next.push(emptySlot());
      // backpack: drop emptied stacks so the bag stays dense
    } else {
      next.push({ ...it });
    }
  });
  return next;
}

/** Count only real stacks (ignores empty hotbar sentinels). */
export function countItem(inv: InventoryItem[], id: string): number {
  if (id === EMPTY_SLOT_ID) return 0;
  return inv.reduce(
    (n, it) => (it.id === id && !isEmptySlot(it) ? n + it.count : n),
    0,
  );
}

/** Sum the defense of the equipped armor pieces. */
export function totalDefense(
  equipment: Partial<Record<string, InventoryItem>> | undefined | null,
): number {
  if (!equipment) return 0;
  let d = 0;
  for (const slot of Object.keys(equipment)) {
    const piece = equipment[slot];
    if (piece?.defense) d += piece.defense;
  }
  return d;
}

/** Damage mitigation curve: each defense point cuts 4% of incoming damage, up
 *  to an 80% cap, and a hit always lands for at least 1. Pure so the engine and
 *  tests agree on the exact numbers. */
export function reduceDamageByDefense(amount: number, defense: number): number {
  if (!(amount > 0)) return Math.max(0, Math.round(amount));
  const def = Math.max(0, defense);
  if (def <= 0) return Math.round(amount);
  const mitig = Math.min(0.8, def * 0.04);
  return Math.max(1, Math.round(amount * (1 - mitig)));
}

/* =====================================================
   CRAFTING MATERIALS
   The raw ingredients the bench consumes. Players start with a stock and
   replenish them from chests so the bench is usable immediately.
===================================================== */

/** Material registry: id → display metadata. Crafting recipes reference these
 *  ids for ingredient display so the bench never needs a separate lookup. */
export const MATERIALS: Record<string, { name: string; emoji: string }> = {
  oak_log: { name: "Oak Log", emoji: "🪵" },
  stone: { name: "Stone", emoji: "🪨" },
  dirt: { name: "Dirt", emoji: "🟫" },
  grass_block: { name: "Grass Block", emoji: "🟩" },
  stick: { name: "Stick", emoji: "🥢" },
  iron_ingot: { name: "Iron Ingot", emoji: "⚙️" },
  gold_ingot: { name: "Gold Ingot", emoji: "🥇" },
  diamond: { name: "Diamond", emoji: "💎" },
  leather: { name: "Leather", emoji: "🟤" },
  string: { name: "String", emoji: "🧵" },
  flint: { name: "Flint", emoji: "🔺" },
  gunpowder: { name: "Gunpowder", emoji: "💥" },
  sand: { name: "Sand", emoji: "🟨" },
  feather: { name: "Feather", emoji: "🪶" },
  torch: { name: "Torch", emoji: "🔦" },
  planks: { name: "Planks", emoji: "🪵" },
  glass: { name: "Glass", emoji: "⬜" },
  // minecraft-threejs-clone resource loop → Codex materials
  coal: { name: "Coal", emoji: "⬛" },
  raw_iron: { name: "Raw Iron", emoji: "🟧" },
  cactus: { name: "Cactus", emoji: "🌵" },
  snow: { name: "Snow", emoji: "❄️" },
  cobblestone: { name: "Cobblestone", emoji: "🪨" },
};

/** Build a material InventoryItem stack (kind "material"). */
export function materialItem(id: string, count: number): InventoryItem {
  const m = MATERIALS[id] ?? { name: id, emoji: "📦" };
  return { id, name: m.name, emoji: m.emoji, count, kind: "material" };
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
  /** broad category (cosmetics need it so the bench/loadout UI can group them) */
  kind?: ItemKind;
  /** cosmetic wearables: which visual slot they occupy when worn */
  cosmeticSlot?: CosmeticSlot;
  /** cosmetic wearables: drop-rarity tier (drives the weighted chest roll) */
  rarity?: CosmeticRarity;
}

/** Cosmetic drop-rarity tiers. Weights drive the chest roll: commons show up
 *  in most cosmetic drops, epics are genuine trophies. */
export type CosmeticRarity = "common" | "rare" | "epic";
export const COSMETIC_RARITY_WEIGHT: Record<CosmeticRarity, number> = {
  common: 6,
  rare: 3,
  epic: 1,
};

/** Cosmetic wearables found in dungeon chests — purely visual (the `model` is
 *  the PROPS key rendered on the avatar's rig when worn). */
export const COSMETIC_ITEMS: LootStack[] = [
  {
    id: "straw_hat",
    name: "Straw Hat",
    emoji: "👒",
    count: 1,
    model: "straw_hat",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "common",
  },
  {
    id: "chef_hat",
    name: "Chef's Hat",
    emoji: "🍳",
    count: 1,
    model: "chef_hat",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "common",
  },
  {
    id: "traffic_cone",
    name: "Traffic Cone",
    emoji: "🚧",
    count: 1,
    model: "traffic_cone",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "common",
  },
  {
    id: "pirate_hat",
    name: "Pirate Hat",
    emoji: "🏴‍☠️",
    count: 1,
    model: "pirate_hat",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "rare",
  },
  {
    id: "miner_helmet",
    name: "Miner's Helmet",
    emoji: "⛏️",
    count: 1,
    model: "miner_helmet",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "rare",
  },
  {
    id: "santa_hat",
    name: "Santa Hat",
    emoji: "🎅",
    count: 1,
    model: "santa_hat",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "rare",
  },
  {
    id: "cape",
    name: "Hero's Cape",
    emoji: "🦸",
    count: 1,
    model: "cape",
    kind: "cosmetic",
    cosmeticSlot: "back",
    rarity: "rare",
  },
  {
    id: "crown",
    name: "Royal Crown",
    emoji: "👑",
    count: 1,
    model: "crown",
    kind: "cosmetic",
    cosmeticSlot: "hat",
    rarity: "epic",
  },
];

/** Rarity-weighted cosmetic pick (commons ~6x more likely than epics). */
export function rollCosmetic(rand: () => number = Math.random): LootStack {
  let total = 0;
  for (const c of COSMETIC_ITEMS) {
    total += COSMETIC_RARITY_WEIGHT[c.rarity ?? "common"];
  }
  let r = rand() * total;
  for (const c of COSMETIC_ITEMS) {
    r -= COSMETIC_RARITY_WEIGHT[c.rarity ?? "common"];
    if (r < 0) return { ...c };
  }
  return { ...COSMETIC_ITEMS[0] };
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

// Common loot found in both village and dungeon chests (food + basic blocks +
// the everyday crafting materials the bench consumes).
const COMMON_LOOT: LootDef[] = [
  { id: "bread", name: "Bread", emoji: "🍞", min: 1, max: 3 },
  { id: "apple", name: "Apple", emoji: "🍎", min: 1, max: 3 },
  { id: "torch", name: "Torch", emoji: "🔦", min: 2, max: 6 },
  { id: "oak_log", name: "Oak Log", emoji: "🪵", min: 2, max: 6 },
  { id: "stone", name: "Stone", emoji: "🪨", min: 4, max: 10 },
  { id: "iron_ingot", name: "Iron Ingot", emoji: "⚙️", min: 2, max: 5 },
  { id: "leather", name: "Leather", emoji: "🟤", min: 1, max: 4 },
  { id: "flint", name: "Flint", emoji: "🔺", min: 2, max: 5 },
  { id: "string", name: "String", emoji: "🧵", min: 2, max: 5 },
];

// Rarer, higher-value loot reserved for dungeon chests (premium tools + the
// scarce materials needed for top-tier weapons, armor, and bombs).
// Warlords→voxel migrated prefabs (non-class) drop here with real model attach.
// NEVER include WAND / GRIMOIRE / RANGER_LOG / BATTLE_DUAL (Warlords class kits).
const DUNGEON_LOOT: LootDef[] = [
  { id: "sword_gold", name: "Golden Sword", emoji: "🗡️", min: 1, max: 1, model: "sword_gold" },
  { id: "pickaxe_gold", name: "Golden Pickaxe", emoji: "⛏️", min: 1, max: 1, model: "pickaxe_gold" },
  { id: "axe_gold", name: "Golden Axe", emoji: "🪓", min: 1, max: 1, model: "axe_gold" },
  // Migrated MagicaVoxel / forged arsenal (attach + craft + combat)
  { id: "knight_sword", name: "Knight's Longsword", emoji: "🗡️", min: 1, max: 1, model: "knight_sword" },
  { id: "battle_axe", name: "Twin-Bit Axe", emoji: "🪓", min: 1, max: 1, model: "battle_axe" },
  { id: "rondel_dagger", name: "Rondel Dagger", emoji: "🔪", min: 1, max: 1, model: "rondel_dagger" },
  { id: "war_maul", name: "War Maul", emoji: "🔨", min: 1, max: 1, model: "war_maul" },
  { id: "longbow", name: "Hunter's Longbow", emoji: "🏹", min: 1, max: 1, model: "longbow" },
  { id: "runed_staff", name: "Runed Staff", emoji: "🪄", min: 1, max: 1, model: "runed_staff" },
  { id: "diamond", name: "Diamond", emoji: "💎", min: 1, max: 3 },
  { id: "gold_ingot", name: "Gold Ingot", emoji: "🥇", min: 2, max: 5 },
  { id: "gunpowder", name: "Gunpowder", emoji: "💥", min: 2, max: 6 },
  // usable consumables/throwables — resolved to hand meshes + behaviors by
  // the held-item state manager (heldItemState.ts) purely by id
  { id: "health_potion", name: "Health Potion", emoji: "🧪", min: 1, max: 2 },
  { id: "mana_potion", name: "Mana Potion", emoji: "🔮", min: 1, max: 2 },
  { id: "bomb", name: "Throwing Bomb", emoji: "💣", min: 1, max: 2 },
  // Survival realm key — rare dungeon drop of the Fallen Kings Horn
  {
    id: FALLEN_KINGS_HORN_ID,
    name: FALLEN_KINGS_HORN_ITEM.name,
    emoji: FALLEN_KINGS_HORN_ITEM.emoji,
    min: 1,
    max: 1,
    model: FALLEN_KINGS_HORN_ITEM.model,
  },
];

// Blueprint drops teach a locked grid-crafting recipe instead of stacking in
// the bag. Kept here (not imported from gridCraft) to avoid a circular import;
// the recipe ids + "blueprint:" prefix MUST match gridCraft's blueprint recipes.
const BLUEPRINT_LOOT: { recipeId: string; name: string }[] = [
  { recipeId: "sword_gold", name: "Golden Sword" },
  { recipeId: "sword_diamond", name: "Diamond Sword" },
  { recipeId: "pickaxe_diamond", name: "Diamond Pickaxe" },
  { recipeId: "crossbow", name: "Crossbow" },
  { recipeId: "iron_chestplate", name: "Iron Chestplate" },
];

const rollDef = (d: LootDef): LootStack => ({
  id: d.id,
  name: d.name,
  emoji: d.emoji,
  count: randInt(d.min, d.max),
  ...(d.model ? { model: d.model } : {}),
});

/* =====================================================
   BLOCK GATHERING (mining → materials)
   Breaking a block in Play mode yields crafting materials, closing the
   crafting economy (otherwise materials only come from chests/start kit).
   The drop table is plain data + a pure roller so it's unit-testable.
===================================================== */

/** A single possible material yield from breaking a block. */
export interface BlockDrop {
  /** material id granted (a key in MATERIALS) */
  id: string;
  /** probability 0..1 that this drop rolls at all */
  chance: number;
  /** inclusive count range granted when it rolls */
  min: number;
  max: number;
}

/** Data-driven block → material drop table. Breaking one of these block types
 *  (the raw engine block ids returned by the terrain lookup) rolls each listed
 *  drop. Block types absent here yield nothing — dirt/grass/snow are just
 *  terrain. "deep" is the underground bedrock-band stone where the scarce ores
 *  (iron/gold/diamond) are found, so the underground realm is the place to mine
 *  rarer materials. Tree trunks ("log"/"pinelog") give wood (oak_log). */
export const BLOCK_DROPS: Record<string, BlockDrop[]> = {
  // Soft terrain — shovel harvest returns the block itself for re-place.
  dirt: [{ id: "dirt", chance: 1, min: 1, max: 1 }],
  grass: [
    { id: "dirt", chance: 1, min: 1, max: 1 },
    { id: "grass_block", chance: 0.12, min: 1, max: 1 },
  ],
  snow: [
    { id: "snow", chance: 0.9, min: 1, max: 1 },
    { id: "dirt", chance: 0.35, min: 1, max: 1 },
  ],
  // Surface stone + rare ores (clone WorldChunk resource noise)
  stone: [
    { id: "cobblestone", chance: 1, min: 1, max: 1 },
    { id: "coal", chance: 0.1, min: 1, max: 2 },
    { id: "raw_iron", chance: 0.05, min: 1, max: 1 },
  ],
  deep: [
    { id: "stone", chance: 1, min: 1, max: 1 },
    { id: "coal", chance: 0.28, min: 1, max: 3 },
    { id: "raw_iron", chance: 0.2, min: 1, max: 2 },
    { id: "iron_ingot", chance: 0.06, min: 1, max: 1 },
    { id: "gold_ingot", chance: 0.08, min: 1, max: 1 },
    { id: "diamond", chance: 0.03, min: 1, max: 1 },
  ],
  log: [{ id: "oak_log", chance: 1, min: 1, max: 2 }],
  pinelog: [{ id: "oak_log", chance: 1, min: 1, max: 2 }],
  sand: [{ id: "sand", chance: 1, min: 1, max: 1 }],
  cactus: [{ id: "cactus", chance: 1, min: 1, max: 2 }],
  // Decorative / player-placed
  torch: [{ id: "torch", chance: 1, min: 1, max: 1 }],
  brick: [{ id: "stone", chance: 1, min: 1, max: 1 }],
  planks: [{ id: "planks", chance: 1, min: 1, max: 1 }],
  glass: [], // breaks
};

/** Turn a slug into a human-readable Title Case label (fallback display name
 *  for catalog drops with no MATERIALS entry). */
function humanize(slug: string): string {
  return slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Resolve a drop id (a `cat:<id>` catalog block, a MATERIALS key, or an
 *  unknown flavor material) into a displayable LootStack. Catalog blocks keep
 *  their `cat:` id so they fold into inventory and place via GameIcon. */
function lootStackFor(id: string, count: number): LootStack {
  if (id.startsWith("cat:")) {
    const meta = blockMeta(id);
    return {
      id,
      name: meta?.name ?? humanize(id.slice(4)),
      emoji: "🧱",
      count,
    };
  }
  const m = MATERIALS[id] ?? { name: humanize(id), emoji: "📦" };
  return { id, name: m.name, emoji: m.emoji, count };
}

/** Roll the materials dropped by breaking `blockType`. Pure: accepts an optional
 *  rng (defaults to Math.random) so tests can pin the outcome. Returns the
 *  LootStacks to fold into the inventory — empty when the block drops nothing.
 *  Catalog blocks (`cat:<id>`) roll their authored metadata drop table (the
 *  block itself plus flavour materials); terrain blocks use BLOCK_DROPS. */
export function rollBlockDrops(
  blockType: string,
  rng: () => number = Math.random,
): LootStack[] {
  if (blockType.startsWith("cat:")) {
    const meta = blockMeta(blockType);
    if (!meta) return [];
    const out: LootStack[] = [];
    for (const d of meta.resources.drops) {
      if (rng() >= d.chance) continue;
      const span = Math.max(0, d.max - d.min);
      const count = d.min + Math.floor(rng() * (span + 1));
      if (count <= 0) continue;
      out.push(lootStackFor(d.item, count));
    }
    return out;
  }
  const table = BLOCK_DROPS[blockType];
  if (!table) return [];
  const out: LootStack[] = [];
  for (const d of table) {
    if (rng() >= d.chance) continue;
    const span = Math.max(0, d.max - d.min);
    const count = d.min + Math.floor(rng() * (span + 1));
    if (count <= 0) continue;
    out.push(lootStackFor(d.id, count));
  }
  return out;
}

/** How many mining swings a block needs before it breaks, derived from its
 *  authored hardness. Terrain and any block without metadata break in one hit;
 *  catalog blocks scale 1..4 hits with hardness so denser blocks mine slower. */
export function blockMineHits(blockType: string): number {
  const meta = blockMeta(blockType);
  if (!meta) return 1;
  return Math.min(4, Math.max(1, Math.round(meta.stats.hardness / 2)));
}

/** Roll the contents of a chest. Dungeon chests yield more bolts, more stacks,
 *  and a chance at a rarer tool than ordinary village chests. Always returns at
 *  least one stack so opening a chest is never empty. */
export function rollChestLoot(dungeon: boolean, opts?: { guaranteeHorn?: boolean }): LootStack[] {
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
  // ...and sometimes a blueprint that unlocks a premium grid recipe.
  if (dungeon && Math.random() < 0.4) {
    const bp = BLUEPRINT_LOOT[Math.floor(Math.random() * BLUEPRINT_LOOT.length)];
    loot.push({
      id: `blueprint:${bp.recipeId}`,
      name: `Blueprint: ${bp.name}`,
      emoji: "📜",
      count: 1,
    });
  }
  // Fallen Kings Horn — survival realm key (guaranteed on new realm seed chests,
  // else chance scales with realm progress).
  const realm = loadProgress().realmIndex;
  if (
    opts?.guaranteeHorn ||
    Math.random() < hornChestChance(dungeon, realm)
  ) {
    if (!loot.some((s) => s.id === FALLEN_KINGS_HORN_ID)) {
      loot.push({
        id: FALLEN_KINGS_HORN_ID,
        name: FALLEN_KINGS_HORN_ITEM.name,
        emoji: FALLEN_KINGS_HORN_ITEM.emoji,
        count: 1,
        model: FALLEN_KINGS_HORN_ITEM.model,
      });
    }
  }
  // Rare cosmetic wearable (dungeon-only) — purely visual flex. Which one
  // drops is rarity-weighted, so epics like the crown are genuine trophies.
  if (dungeon && Math.random() < 0.25) {
    loot.push(rollCosmetic());
  }
  return loot;
}

/** Hotbar (first 9 slots) leads with terrain + Codex catalog blocks + tools.
 *  Codex blocks use `cat:<slug>` so Play-mode place resolves via heldItemState. */
export const STARTING_INVENTORY: InventoryItem[] = [
  { id: "grass_block", name: "Grass Block", emoji: "🟩", count: 64, kind: "material" },
  { id: "dirt", name: "Dirt", emoji: "🟫", count: 64, kind: "material" },
  { id: "stone", name: "Stone", emoji: "🪨", count: 48, kind: "material" },
  { id: "torch", name: "Torch", emoji: "🔦", count: 16, kind: "material" },
  // Codex (API / block catalog) placeables — same atlas as Codex UI
  {
    id: "cat:acoustic-dampener-block",
    name: "Acoustic Dampener",
    emoji: "🧱",
    count: 32,
    kind: "material",
  },
  {
    id: "cat:plasma-core-block",
    name: "Plasma Core",
    emoji: "🧱",
    count: 32,
    kind: "material",
  },
  {
    id: "cat:boss-arena-floor",
    name: "Boss Arena Floor",
    emoji: "⬛",
    count: 48,
    kind: "material",
  },
  tool("sword_diamond"),
  tool("pickaxe_diamond"),
  // backpack
  tool("axe_diamond"),
  tool("crossbow"),
  { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 32, kind: "material" },
  {
    id: "cat:energy-barrier-block",
    name: "Energy Barrier",
    emoji: "🧱",
    count: 24,
    kind: "material",
  },
  {
    id: "cat:shield-projector-block",
    name: "Shield Projector",
    emoji: "🧱",
    count: 24,
    kind: "material",
  },
  {
    id: "cat:ore-scanner-block",
    name: "Ore Scanner",
    emoji: "🧱",
    count: 16,
    kind: "material",
  },
  { ...BOLT_ITEM, count: 48 },
  { ...ARROW_ITEM, count: 24 },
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
  // crafting materials — a starter stock so the bench is usable out of the box;
  // replenished from chests.
  materialItem("stick", 16),
  materialItem("iron_ingot", 12),
  materialItem("gold_ingot", 6),
  materialItem("diamond", 4),
  materialItem("leather", 10),
  materialItem("string", 10),
  materialItem("flint", 12),
  materialItem("gunpowder", 6),
  materialItem("sand", 12),
  materialItem("feather", 6),
];
