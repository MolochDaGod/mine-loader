import type { InventoryItem } from "./gameTypes";

export const STARTING_INVENTORY: InventoryItem[] = [
  { id: "grass_block", name: "Grass Block", emoji: "🟩", count: 64 },
  { id: "dirt", name: "Dirt", emoji: "🟫", count: 64 },
  { id: "oak_log", name: "Oak Log", emoji: "🪵", count: 32 },
  { id: "stone", name: "Stone", emoji: "🪨", count: 48 },
  { id: "torch", name: "Torch", emoji: "🔦", count: 16 },
  { id: "iron_pickaxe", name: "Iron Pickaxe", emoji: "⛏️", count: 1 },
  { id: "iron_sword", name: "Iron Sword", emoji: "🗡️", count: 1 },
  { id: "bread", name: "Bread", emoji: "🍞", count: 8 },
  { id: "apple", name: "Apple", emoji: "🍎", count: 5 },
  { id: "water_bucket", name: "Water Bucket", emoji: "🪣", count: 1 },
];

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 27;
