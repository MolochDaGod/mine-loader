// Data-driven crafting: recipes combine input items into an output item. The
// recipe table and all combine logic live here as pure functions over the
// serializable GameUiState, so crafting is headless-testable and the React hook
// (useCrafting) only has to wire these to the bounded op pipeline. Recipes are
// surfaced to the player only when every item they reference exists in the
// current genre preset, so a recipe never dangles on an undefined item.

import type { GameUiState } from "./types";
import type { GameUiOp } from "./operations";

export interface RecipeStack {
  itemId: string;
  qty: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  /** Items consumed (all required, full quantity) to perform the craft. */
  inputs: RecipeStack[];
  /** The single stack produced on a successful craft. */
  output: RecipeStack;
}

// The recipe book. Each recipe references item ids defined by the genre presets;
// `availableRecipes` filters this to the ones whose inputs + output all exist in
// the active state, so unrelated genres simply show no recipes.
export const RECIPES: RecipeDef[] = [
  // --- Voxel Forge (crafting genre) ---
  {
    id: "smelt_ingot",
    name: "Smelt Iron Ingot",
    inputs: [{ itemId: "iron_ore", qty: 2 }],
    output: { itemId: "iron_ingot", qty: 1 },
  },
  {
    id: "cast_gear",
    name: "Cast Gear",
    inputs: [{ itemId: "iron_ingot", qty: 2 }],
    output: { itemId: "gear", qty: 1 },
  },
  {
    id: "forge_hammer",
    name: "Forge Smithing Hammer",
    inputs: [
      { itemId: "iron_ingot", qty: 3 },
      { itemId: "plank", qty: 2 },
    ],
    output: { itemId: "smith_hammer", qty: 1 },
  },
  {
    id: "stitch_gloves",
    name: "Assemble Work Gloves",
    inputs: [
      { itemId: "plank", qty: 2 },
      { itemId: "gear", qty: 1 },
    ],
    output: { itemId: "work_gloves", qty: 1 },
  },
  // --- Voxel Wilds (survival genre) ---
  {
    id: "knap_stone_axe",
    name: "Knap Stone Axe",
    inputs: [
      { itemId: "wood", qty: 3 },
      { itemId: "stone", qty: 2 },
    ],
    output: { itemId: "stone_axe", qty: 1 },
  },
  // --- Voxel Quest (rpg genre) — taught by the crafting tutorial quests ---
  {
    id: "brew_health_potion",
    name: "Brew Health Potion",
    inputs: [{ itemId: "herb", qty: 3 }],
    output: { itemId: "health_potion", qty: 1 },
  },
  {
    id: "forge_iron_sword",
    name: "Forge Iron Sword",
    inputs: [{ itemId: "iron_shard", qty: 4 }],
    output: { itemId: "iron_sword", qty: 1 },
  },
];

/** Total quantity of an item currently held across the whole inventory. */
export function inventoryCount(state: GameUiState, itemId: string): number {
  let n = 0;
  for (const s of state.inventory) if (s.itemId === itemId) n += s.qty;
  return n;
}

/** Does the current state define every item a recipe references? */
export function recipeResolves(state: GameUiState, recipe: RecipeDef): boolean {
  const has = (id: string) => state.items.some((i) => i.id === id);
  return has(recipe.output.itemId) && recipe.inputs.every((i) => has(i.itemId));
}

/** Can the player craft this right now (all input quantities present)? Only
 *  meaningful for recipes that resolve. */
export function canCraft(state: GameUiState, recipe: RecipeDef): boolean {
  if (!recipeResolves(state, recipe)) return false;
  return recipe.inputs.every((i) => inventoryCount(state, i.itemId) >= i.qty);
}

/** The bounded op list that performs a craft: consume each input, then grant the
 *  output. Apply only after `canCraft` passes (consumeItem is per-op atomic, so
 *  a partial inventory would otherwise consume some inputs without producing). */
export function craftOps(recipe: RecipeDef): GameUiOp[] {
  const ops: GameUiOp[] = recipe.inputs.map((i) => ({
    op: "consumeItem",
    id: i.itemId,
    qty: i.qty,
  }));
  ops.push({ op: "giveItem", id: recipe.output.itemId, qty: recipe.output.qty });
  return ops;
}

/** Recipes whose referenced items all exist in the active state — what the
 *  crafting panel should list. */
export function availableRecipes(state: GameUiState): RecipeDef[] {
  return RECIPES.filter((r) => recipeResolves(state, r));
}
