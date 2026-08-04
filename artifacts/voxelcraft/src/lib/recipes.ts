import type { ArmorSlot, InventoryItem, TrapSpec } from "./gameTypes";
import { MATERIALS, addItem, countItem, removeItem } from "./items";
import { resolveModelKey } from "./content/modelMap";

/* =====================================================
   CRAFTING RECIPES (pure, data-driven, unit-testable)

   A Recipe is a list of ingredient stacks plus a single output stack. The
   bench groups recipes by category. `canCraft` checks the inventory; `applyCraft`
   returns a NEW inventory with the ingredients consumed and the output added.
   Nothing here touches React, the engine, or storage — it's all pure data so it
   can be exercised directly in tests.
===================================================== */

export type RecipeCategory = "weapon" | "forged" | "armor" | "trap" | "tool";

export interface Ingredient {
  id: string;
  name: string;
  emoji: string;
  count: number;
}

export interface Recipe {
  id: string;
  category: RecipeCategory;
  /** the item produced (a fully-formed InventoryItem template, count = yield) */
  output: InventoryItem;
  ingredients: Ingredient[];
  /** short flavor line shown under the recipe in the bench */
  blurb: string;
}

/** Build an ingredient from a material id (pulls name/emoji from the registry). */
function ing(id: string, count: number): Ingredient {
  const m = MATERIALS[id] ?? { name: id, emoji: "📦" };
  return { id, name: m.name, emoji: m.emoji, count };
}

/* ---------- WEAPONS ---------- */

interface WeaponType {
  id: string;
  name: string;
  emoji: string;
  /** base damage at a x1.0 tier */
  base: number;
  /** whether a 3D held model exists for this weapon family */
  hasModel: boolean;
  blurb: string;
}

interface WeaponTier {
  id: string;
  name: string;
  /** the primary material consumed (×N per weapon) */
  mat: string;
  /** how many of the primary material a weapon costs */
  matCount: number;
  /** damage multiplier vs. the weapon's base */
  mult: number;
}

const WEAPON_TYPES: WeaponType[] = [
  { id: "sword", name: "Sword", emoji: "🗡️", base: 18, hasModel: true, blurb: "Balanced cleaving blade." },
  { id: "axe", name: "Axe", emoji: "🪓", base: 16, hasModel: true, blurb: "Heavy chops, slow swing." },
  { id: "mace", name: "Mace", emoji: "🔨", base: 21, hasModel: false, blurb: "Crushing blunt force." },
  { id: "spear", name: "Spear", emoji: "🔱", base: 14, hasModel: false, blurb: "Long reach, light hits." },
  { id: "dagger", name: "Dagger", emoji: "🔪", base: 11, hasModel: false, blurb: "Fast, low-cost jabs." },
];

const WEAPON_TIERS: WeaponTier[] = [
  { id: "wood", name: "Wooden", mat: "oak_log", matCount: 2, mult: 0.7 },
  { id: "stone", name: "Stone", mat: "stone", matCount: 2, mult: 0.9 },
  { id: "iron", name: "Iron", mat: "iron_ingot", matCount: 2, mult: 1.15 },
  // gold is flashy but soft (Minecraft-style) — fast to swing, weaker bite
  { id: "gold", name: "Golden", mat: "gold_ingot", matCount: 2, mult: 1.0 },
  { id: "diamond", name: "Diamond", mat: "diamond", matCount: 2, mult: 1.5 },
];

/** The crossbow is the lone ranged weapon: it has a baked held view-model
 *  (model key "crossbow") and fires bolts in Play mode. Crafted from sticks,
 *  iron, and string. */
function crossbowRecipe(): Recipe {
  return {
    id: "craft_crossbow",
    category: "weapon",
    output: {
      id: "crossbow",
      name: "Crossbow",
      emoji: "🏹",
      count: 1,
      kind: "weapon",
      damage: 14,
      model: "crossbow",
      ranged: true,
    },
    ingredients: [ing("stick", 3), ing("iron_ingot", 1), ing("string", 2)],
    blurb: "Ranged · fires bolts · 14 dmg",
  };
}

/** minecraft-threejs-clone ore loop → book recipes (smelt / fuel lore). */
function resourceLoopRecipes(): Recipe[] {
  return [
    {
      id: "craft_smelt_raw_iron",
      category: "tool",
      output: {
        id: "iron_ingot",
        name: "Iron Ingot",
        emoji: "⚙️",
        count: 1,
        kind: "material",
      },
      ingredients: [ing("raw_iron", 1), ing("coal", 1)],
      blurb: "Smelt raw iron with coal (clone ore → metal).",
    },
    {
      id: "craft_torch_coal",
      category: "tool",
      output: {
        id: "torch",
        name: "Torch",
        emoji: "🔦",
        count: 4,
        kind: "material",
      },
      ingredients: [ing("coal", 1), ing("stick", 1)],
      blurb: "Coal + stick · 4 torches",
    },
    {
      id: "craft_planks_from_log",
      category: "tool",
      output: {
        id: "planks",
        name: "Planks",
        emoji: "🪵",
        count: 4,
        kind: "material",
      },
      ingredients: [ing("oak_log", 1)],
      blurb: "One log → four planks",
    },
  ];
}

function weaponRecipes(): Recipe[] {
  const out: Recipe[] = [crossbowRecipe()];
  for (const type of WEAPON_TYPES) {
    for (const tier of WEAPON_TIERS) {
      const id = `${type.id}_${tier.id}`;
      const damage = Math.round(type.base * tier.mult);
      // Content modelMap covers iron/mace/spear/dagger stand-ins + pixel tools.
      const model = resolveModelKey(id) ?? (type.hasModel ? id : null);
      const output: InventoryItem = {
        id,
        name: `${tier.name} ${type.name}`,
        emoji: type.emoji,
        count: 1,
        kind: "weapon",
        tier: tier.id,
        damage,
        ...(model ? { model } : {}),
      };
      out.push({
        id: `craft_${id}`,
        category: "weapon",
        output,
        ingredients: [ing("stick", 1), ing(tier.mat, tier.matCount)],
        blurb: `${type.blurb} · ${damage} dmg`,
      });
    }
  }
  return out;
}

/* ---------- FORGED (premium RPG weapons) ----------
   Hand-authored, high-end weapons crafted at the blacksmith's forge. Each maps
   to a baked OBJ held model (modelLibrary WEAPONS) sharing one voxel palette.
   The longbow is ranged (fires arrows).

   SSOT migration: @workspace/arsenal warlordsVoxelMigration.ts
   HARD LOCK: never add WAND / GRIMOIRE / RANGER_LOG / BATTLE_DUAL here —
   those are Warlords-era class kits only (client.grudge-studio.com/arsenal). */

interface ForgedDef {
  /** matches the modelLibrary WEAPONS key + the inventory item id/model */
  id: string;
  name: string;
  emoji: string;
  damage: number;
  ranged?: boolean;
  /** ranged: which consumable it fires (bows use arrows, crossbows bolts) */
  ammo?: "bolt" | "arrow";
  /** magic weapon: holding it enables the mana-powered spell bar */
  magic?: boolean;
  ingredients: Ingredient[];
  blurb: string;
}

const FORGED_DEFS: ForgedDef[] = [
  {
    id: "knight_sword",
    name: "Knight's Longsword",
    emoji: "🗡️",
    damage: 26,
    ingredients: [ing("iron_ingot", 4), ing("stick", 1), ing("leather", 1)],
    blurb: "Knightly steel · clean cleave",
  },
  {
    id: "saber",
    name: "Gilded Saber",
    emoji: "⚔️",
    damage: 24,
    ingredients: [ing("gold_ingot", 4), ing("stick", 1)],
    blurb: "Swift curved blade",
  },
  {
    id: "scimitar",
    name: "Desert Scimitar",
    emoji: "🗡️",
    damage: 25,
    ingredients: [ing("iron_ingot", 3), ing("gold_ingot", 1), ing("stick", 1)],
    blurb: "Wide arcing slashes",
  },
  {
    id: "falchion",
    name: "Heavy Falchion",
    emoji: "🗡️",
    damage: 29,
    ingredients: [ing("iron_ingot", 5), ing("stick", 1)],
    blurb: "Brutal chopping edge",
  },
  {
    id: "flail",
    name: "Spiked Flail",
    emoji: "🔨",
    damage: 30,
    ingredients: [ing("iron_ingot", 4), ing("string", 2), ing("stick", 1)],
    blurb: "Chained crushing head",
  },
  {
    id: "war_maul",
    name: "War Maul",
    emoji: "🔨",
    damage: 34,
    ingredients: [ing("iron_ingot", 6), ing("stick", 2)],
    blurb: "Bone-shattering blunt force",
  },
  {
    id: "battle_axe",
    name: "Twin-Bit Axe",
    emoji: "🪓",
    damage: 28,
    ingredients: [ing("iron_ingot", 4), ing("stick", 2)],
    blurb: "Double-headed cleaver",
  },
  {
    id: "rondel_dagger",
    name: "Rondel Dagger",
    emoji: "🔪",
    damage: 16,
    ingredients: [ing("iron_ingot", 2), ing("stick", 1)],
    blurb: "Fast armor-piercing jabs",
  },
  {
    id: "longbow",
    name: "Hunter's Longbow",
    emoji: "🏹",
    damage: 18,
    ranged: true,
    ammo: "arrow",
    ingredients: [ing("stick", 3), ing("string", 3), ing("feather", 2)],
    blurb: "Ranged · fires arcing arrows · 18 dmg",
  },
  {
    id: "runed_staff",
    name: "Runed Staff",
    emoji: "🪄",
    damage: 22,
    magic: true,
    ingredients: [ing("stick", 2), ing("gold_ingot", 2), ing("diamond", 1)],
    blurb: "Arcane melee · unlocks the spell bar",
  },
  {
    id: "wizard_staff",
    name: "Wizard's Staff",
    emoji: "🔮",
    damage: 18,
    magic: true,
    ingredients: [ing("stick", 3), ing("diamond", 2), ing("string", 1)],
    blurb: "Master conduit · unlocks the spell bar",
  },
];

function forgedRecipes(): Recipe[] {
  // Icon images live under public/assets/item-icons (asset-derived / pack art).
  const iconFor = (id: string): string | undefined => {
    const map: Record<string, string> = {
      knight_sword: "/assets/item-icons/fantasy-common/sword.png",
      saber: "/assets/item-icons/fantasy-common/sword.png",
      scimitar: "/assets/item-icons/fantasy-rare/stoneblade-sword.png",
      falchion: "/assets/item-icons/fantasy-common/sword.png",
      battle_axe: "/assets/item-icons/fantasy-common/sword.png",
      flail: "/assets/item-icons/fantasy-common/sword.png",
      war_maul: "/assets/item-icons/fantasy-common/sword.png",
      rondel_dagger: "/assets/item-icons/fantasy-common/sword.png",
      longbow: "/assets/item-icons/projectiles-fx/arrow.png",
      runed_staff: "/assets/item-icons/fantasy-common/sword.png",
      wizard_staff: "/assets/item-icons/fantasy-common/sword.png",
    };
    return map[id];
  };
  return FORGED_DEFS.map((d) => ({
    id: `forge_${d.id}`,
    category: "forged" as const,
    output: {
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      count: 1,
      kind: "weapon" as const,
      damage: d.damage,
      model: d.id,
      ...(iconFor(d.id) ? { iconUrl: iconFor(d.id) } : {}),
      ...(d.ranged ? { ranged: true } : {}),
      ...(d.ammo ? { ammo: d.ammo } : {}),
      ...(d.magic ? { magic: true } : {}),
    },
    ingredients: d.ingredients,
    blurb: d.blurb,
  }));
}

/* ---------- ARMOR ---------- */

interface ArmorPiece {
  slot: ArmorSlot;
  name: string;
  emoji: string;
  /** material units this piece costs */
  matCount: number;
  /** fraction of the tier's base defense this piece grants */
  mult: number;
}

interface ArmorTier {
  id: string;
  name: string;
  mat: string;
  /** base defense points for the chest piece at this tier */
  base: number;
}

const ARMOR_PIECES: ArmorPiece[] = [
  { slot: "helmet", name: "Helmet", emoji: "⛑️", matCount: 5, mult: 0.6 },
  { slot: "chest", name: "Chestplate", emoji: "🦺", matCount: 8, mult: 1.0 },
  { slot: "legs", name: "Leggings", emoji: "👖", matCount: 7, mult: 0.8 },
  { slot: "boots", name: "Boots", emoji: "🥾", matCount: 4, mult: 0.5 },
];

const ARMOR_TIERS: ArmorTier[] = [
  { id: "leather", name: "Leather", mat: "leather", base: 3 },
  { id: "iron", name: "Iron", mat: "iron_ingot", base: 6 },
  { id: "gold", name: "Golden", mat: "gold_ingot", base: 5 },
  { id: "diamond", name: "Diamond", mat: "diamond", base: 9 },
];

function armorRecipes(): Recipe[] {
  const out: Recipe[] = [];
  for (const tier of ARMOR_TIERS) {
    for (const piece of ARMOR_PIECES) {
      const id = `${piece.slot}_${tier.id}`;
      const defense = Math.max(1, Math.round(tier.base * piece.mult));
      const output: InventoryItem = {
        id,
        name: `${tier.name} ${piece.name}`,
        emoji: piece.emoji,
        count: 1,
        kind: "armor",
        tier: tier.id,
        armorSlot: piece.slot,
        defense,
      };
      out.push({
        id: `craft_${id}`,
        category: "armor",
        output,
        ingredients: [ing(tier.mat, piece.matCount)],
        blurb: `+${defense} defense`,
      });
    }
  }
  return out;
}

/* ---------- TRAPS ---------- */

interface TrapDef {
  id: string;
  name: string;
  emoji: string;
  spec: TrapSpec;
  /** how many traps one craft yields */
  yield: number;
  ingredients: Ingredient[];
  blurb: string;
}

const TRAP_DEFS: TrapDef[] = [
  {
    id: "trap_spike",
    name: "Spike Trap",
    emoji: "🔻",
    spec: { type: "spike", damage: 16, radius: 1.8 },
    yield: 2,
    ingredients: [ing("iron_ingot", 2), ing("stick", 3), ing("flint", 2)],
    blurb: "Re-arming spikes · 16 dmg",
  },
  {
    id: "trap_fire",
    name: "Fire Trap",
    emoji: "🔥",
    spec: { type: "fire", damage: 5, radius: 2.2, burn: 3 },
    yield: 2,
    ingredients: [ing("flint", 2), ing("gunpowder", 2), ing("stone", 3)],
    blurb: "Burning ground · 5 dmg/tick for 3s",
  },
  {
    id: "trap_snare",
    name: "Snare Trap",
    emoji: "🪤",
    spec: { type: "snare", damage: 4, radius: 1.6, snare: 3 },
    yield: 3,
    ingredients: [ing("string", 4), ing("stick", 2)],
    blurb: "Roots foes in place for 3s",
  },
  {
    id: "trap_bomb",
    name: "Bomb",
    emoji: "💣",
    spec: { type: "bomb", damage: 40, radius: 3.5, explode: true },
    yield: 1,
    ingredients: [ing("gunpowder", 4), ing("sand", 3), ing("iron_ingot", 1)],
    blurb: "One-shot blast · 40 dmg AOE",
  },
  {
    id: "cannon",
    name: "Cannon",
    emoji: "💣",
    spec: { type: "cannon", damage: 48, radius: 2.4 },
    yield: 1,
    ingredients: [ing("iron_ingot", 6), ing("gunpowder", 3), ing("oak_log", 2)],
    blurb: "Placeable deck gun · Press E to fire · mounts on boats",
  },
];

function trapRecipes(): Recipe[] {
  return TRAP_DEFS.map((d) => ({
    id: `craft_${d.id}`,
    category: "trap" as const,
    output: {
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      count: d.yield,
      kind: "trap" as const,
      trap: d.spec,
      // 3D held/icon + placeable prop key (cannon.glb)
      ...(d.id === "cannon" ? { model: "cannon" as const } : {}),
    },
    ingredients: d.ingredients,
    blurb: d.blurb,
  }));
}

/* ---------- TOOLS & AMMO ---------- */

const TOOL_TIERS: { id: string; name: string; mat: string }[] = [
  { id: "wood", name: "Wooden", mat: "oak_log" },
  { id: "stone", name: "Stone", mat: "stone" },
  { id: "iron", name: "Iron", mat: "iron_ingot" },
  { id: "gold", name: "Golden", mat: "gold_ingot" },
  { id: "diamond", name: "Diamond", mat: "diamond" },
];

const TOOL_FAMILIES: { id: string; name: string; emoji: string }[] = [
  { id: "pickaxe", name: "Pickaxe", emoji: "⛏️" },
  { id: "shovel", name: "Shovel", emoji: "🥄" },
];

function toolRecipes(): Recipe[] {
  const out: Recipe[] = [];
  // sticks are the universal handle — a cheap intermediate from logs
  out.push({
    id: "craft_stick",
    category: "tool",
    output: { id: "stick", name: "Stick", emoji: "🥢", count: 4, kind: "material" },
    ingredients: [ing("oak_log", 1)],
    blurb: "Carve a log into handles · ×4",
  });
  // bolts: an alternate ammo recipe straight from the bench (flint-tipped)
  out.push({
    id: "craft_bolt",
    category: "tool",
    output: { id: "bolt", name: "Crossbow Bolt", emoji: "➳", count: 6, kind: "ammo" },
    ingredients: [ing("stick", 1), ing("flint", 1), ing("feather", 1)],
    blurb: "Fletched bolts · ×6",
  });
  // arrows: bow ammo — longer shafts, more feathers per batch
  out.push({
    id: "craft_arrow",
    category: "tool",
    output: { id: "arrow", name: "Arrow", emoji: "🏹", count: 8, kind: "ammo" },
    ingredients: [ing("stick", 2), ing("flint", 1), ing("feather", 2)],
    blurb: "Fletched arrows · ×8",
  });
  for (const fam of TOOL_FAMILIES) {
    for (const tier of TOOL_TIERS) {
      const id = `${fam.id}_${tier.id}`;
      const model = resolveModelKey(id) ?? id;
      out.push({
        id: `craft_${id}`,
        category: "tool",
        output: {
          id,
          name: `${tier.name} ${fam.name}`,
          emoji: fam.emoji,
          count: 1,
          kind: "tool",
          tier: tier.id,
          model,
        },
        ingredients: [ing("stick", 2), ing(tier.mat, 3)],
        blurb: `${tier.name} ${fam.name.toLowerCase()}`,
      });
    }
  }
  return out;
}

/** The full crafting catalog, generated once at module load. */
export const RECIPES: Recipe[] = [
  ...weaponRecipes(),
  ...forgedRecipes(),
  ...armorRecipes(),
  ...trapRecipes(),
  ...toolRecipes(),
  ...resourceLoopRecipes(),
];

/** Recipes for a single bench category. */
export function recipesByCategory(category: RecipeCategory): Recipe[] {
  return RECIPES.filter((r) => r.category === category);
}

/** Look up a recipe by its id. */
export function findRecipe(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}

/** True when the inventory holds every ingredient the recipe requires. */
export function canCraft(recipe: Recipe, inv: InventoryItem[]): boolean {
  return recipe.ingredients.every((g) => countItem(inv, g.id) >= g.count);
}

/** How many times the recipe can be crafted with the current inventory. */
export function maxCrafts(recipe: Recipe, inv: InventoryItem[]): number {
  let max = Infinity;
  for (const g of recipe.ingredients) {
    if (g.count <= 0) continue;
    max = Math.min(max, Math.floor(countItem(inv, g.id) / g.count));
  }
  return Number.isFinite(max) ? max : 0;
}

/** Consume the recipe's ingredients and add its output. Returns the inventory
 *  unchanged when the ingredients are missing. Pure — never mutates the input. */
export function applyCraft(recipe: Recipe, inv: InventoryItem[]): InventoryItem[] {
  if (!canCraft(recipe, inv)) return inv;
  let next = inv;
  for (const g of recipe.ingredients) next = removeItem(next, g.id, g.count);
  next = addItem(next, { ...recipe.output });
  return next;
}
