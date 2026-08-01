import type { GameUiOp } from "./operations";

// ---------------------------------------------------------------------------
// Harvestable materials — the inventory items that mined voxels drop into.
// ---------------------------------------------------------------------------
// The engine (BlockRegistry) decides WHICH item id a block yields when mined and
// emits a "pickup" event; React grants it via `giveItem`. But `giveItem` only
// lands for items that already exist in the shared game-ui state, so these defs
// must be applied before (or alongside) any harvesting — and re-applied whenever
// the genre preset replaces state. The ids here MUST match `MATERIAL_DROPS` in
// engine/blocks/BlockRegistry.ts.
// ---------------------------------------------------------------------------

interface MaterialItem {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export const MATERIAL_ITEMS: MaterialItem[] = [
  { id: "stone", name: "Stone", icon: "stone", color: "#737d8c" },
  { id: "dirt", name: "Dirt", icon: "box", color: "#7a5230" },
  { id: "sand", name: "Sand", icon: "box", color: "#d9b676" },
  { id: "wood", name: "Wood", icon: "wood", color: "#274d3d" },
  { id: "moss", name: "Moss", icon: "leaf", color: "#3c6b3a" },
  { id: "snow", name: "Snow", icon: "snowflake", color: "#f4f7fb" },
  { id: "gold", name: "Gold", icon: "coin", color: "#f2c14e" },
  { id: "iron", name: "Iron", icon: "ingot", color: "#9aa3ad" },
  { id: "coal", name: "Coal", icon: "coal", color: "#1c1f26" },
  { id: "bone", name: "Bone", icon: "bone", color: "#e8e2d0" },
  // Mined from the sci-fi/industrial block catalog (engine/blocks/catalog.ts).
  { id: "copper", name: "Copper", icon: "ingot", color: "#c47a3d" },
  { id: "silver", name: "Silver", icon: "ingot", color: "#cfd3d8" },
  { id: "platinum", name: "Platinum", icon: "ingot", color: "#c2c2c8" },
  { id: "titanium", name: "Titanium", icon: "ingot", color: "#9fb0bd" },
  { id: "uranium", name: "Uranium", icon: "gem", color: "#7be23a" },
  { id: "lapis", name: "Lapis", icon: "gem", color: "#2b5bc9" },
  { id: "redstone", name: "Redstone", icon: "gem", color: "#b3271e" },
  { id: "diamond", name: "Diamond", icon: "diamond", color: "#7fd6e8" },
  { id: "crystal", name: "Crystal", icon: "crystal", color: "#6a4fd0" },
  { id: "quartz", name: "Quartz", icon: "gem", color: "#dfe4ea" },
  { id: "mithril", name: "Mithril", icon: "ingot", color: "#4a6fa0" },
];

/** `defineItem` ops that register every harvestable material as a stackable item. */
export const MATERIAL_DEFINE_OPS: GameUiOp[] = MATERIAL_ITEMS.map((m) => ({
  op: "defineItem",
  id: m.id,
  name: m.name,
  icon: m.icon,
  color: m.color,
  stackable: true,
  maxStack: 99,
  description: `Harvested ${m.name.toLowerCase()}.`,
}));
