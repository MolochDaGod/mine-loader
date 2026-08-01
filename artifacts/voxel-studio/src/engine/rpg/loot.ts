// ---------------------------------------------------------------------------
// RPG loot tables — data-driven drops keyed by creature kind.
// ---------------------------------------------------------------------------
// Each enemy kind maps to a list of possible drops; rollLoot() rolls each
// independently against its chance. Item ids must exist in the RPG game-ui
// preset (see game-ui/presets.ts) so a pickup can be granted via giveItem.
// Adding loot is registering data here — no engine/system changes needed.
// ---------------------------------------------------------------------------

export interface LootDrop {
  /** game-ui item id granted on pickup. */
  itemId: string;
  /** Stack size granted (clamped >= 1). */
  qty: number;
  /** Hex color of the floating loot gem in the world. */
  color: string;
  /** Drop probability in [0,1]. */
  chance: number;
}

const GOLD = "#f2c14e";
const POTION = "#e5484d";

const IRON = "#9aa3ad";
const HERB = "#8fd18a";

const MEAT = "#c96f5a";
const LEATHER = "#8a5a34";
const HONEY = "#f0b429";
const MEDKIT = "#e5484d";

const LOOT_TABLE: Record<string, LootDrop[]> = {
  stalker: [
    { itemId: "gold_coin", qty: 8, color: GOLD, chance: 0.9 },
    { itemId: "health_potion", qty: 1, color: POTION, chance: 0.3 },
    { itemId: "herb", qty: 2, color: HERB, chance: 0.5 },
    { itemId: "iron_shard", qty: 1, color: IRON, chance: 0.45 },
    { itemId: "iron_sword", qty: 1, color: IRON, chance: 0.06 },
    { itemId: "ruby_ring", qty: 1, color: "#e5484d", chance: 0.03 },
  ],
  brute: [
    { itemId: "gold_coin", qty: 24, color: GOLD, chance: 1 },
    { itemId: "health_potion", qty: 2, color: POTION, chance: 0.6 },
    { itemId: "iron_shard", qty: 2, color: IRON, chance: 0.8 },
    { itemId: "iron_plate", qty: 1, color: IRON, chance: 0.2 },
    { itemId: "oak_shield", qty: 1, color: "#7a5230", chance: 0.15 },
  ],
  swarmling: [{ itemId: "gold_coin", qty: 2, color: GOLD, chance: 0.5 }],
  // --- frontier wildlife: hunting + harvest drops ---------------------------
  deer: [
    { itemId: "raw_meat", qty: 2, color: MEAT, chance: 1 },
    { itemId: "leather", qty: 1, color: LEATHER, chance: 0.7 },
  ],
  "feral-deer": [
    { itemId: "raw_meat", qty: 1, color: MEAT, chance: 0.8 },
    { itemId: "leather", qty: 1, color: LEATHER, chance: 0.5 },
  ],
  bee: [{ itemId: "honey", qty: 1, color: HONEY, chance: 1 }],
  "evil-wolf": [
    { itemId: "leather", qty: 1, color: LEATHER, chance: 0.6 },
    { itemId: "gold_coin", qty: 3, color: GOLD, chance: 0.4 },
    { itemId: "medkit", qty: 1, color: MEDKIT, chance: 0.08 },
  ],
  "forest-wolf": [
    { itemId: "leather", qty: 1, color: LEATHER, chance: 0.55 },
    { itemId: "raw_meat", qty: 1, color: MEAT, chance: 0.35 },
  ],
};

const DEFAULT_LOOT: LootDrop[] = [
  { itemId: "gold_coin", qty: 4, color: GOLD, chance: 0.7 },
  { itemId: "herb", qty: 1, color: HERB, chance: 0.4 },
  // The field medkit is the rare "random heal drop" — any enemy can carry one.
  { itemId: "medkit", qty: 1, color: MEDKIT, chance: 0.06 },
];

/** Roll the loot table for a creature kind, returning the drops that landed. */
export function rollLoot(kind: string, rng: () => number): LootDrop[] {
  const table = LOOT_TABLE[kind.toLowerCase()] ?? DEFAULT_LOOT;
  const out: LootDrop[] = [];
  for (const drop of table) {
    if (rng() <= drop.chance) {
      out.push({ ...drop, qty: Math.max(1, Math.floor(drop.qty)) });
    }
  }
  return out;
}
