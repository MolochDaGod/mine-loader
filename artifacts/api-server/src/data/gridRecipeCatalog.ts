/**
 * Voxel grid recipe ids (keep in sync with voxelcraft gridCraft.ts).
 * Used for craft-check / recipe-book — not a second catalog.
 */
export const GRID_RECIPE_CATALOG: { id: string; blueprint?: boolean }[] = [
  { id: "sticks" },
  { id: "planks" },
  { id: "torches" },
  { id: "torches_coal" },
  { id: "smelt_iron_grid" },
  { id: "furnace_stone" },
  { id: "bolts" },
  { id: "axe_wood" },
  { id: "pickaxe_wood" },
  { id: "shovel_wood" },
  { id: "sword_wood" },
  { id: "axe_stone" },
  { id: "pickaxe_stone" },
  { id: "sword_stone" },
  { id: "sword_gold", blueprint: true },
  { id: "sword_diamond", blueprint: true },
  { id: "pickaxe_diamond", blueprint: true },
  { id: "crossbow", blueprint: true },
  { id: "iron_chestplate", blueprint: true },
  { id: "workbench_advanced" },
  { id: "raft_upgrade_sails" },
  { id: "raft_upgrade_chest" },
  { id: "raft_upgrade_cannon" },
  { id: "raft_upgrade_full" },
];

export const GRID_RECIPE_IDS = new Set(GRID_RECIPE_CATALOG.map((r) => r.id));

export function isKnownGridRecipe(id: string): boolean {
  return GRID_RECIPE_IDS.has(id);
}

export function isBlueprintRecipe(id: string): boolean {
  return !!GRID_RECIPE_CATALOG.find((r) => r.id === id)?.blueprint;
}
