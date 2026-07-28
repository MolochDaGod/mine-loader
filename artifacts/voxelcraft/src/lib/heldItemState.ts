/* =====================================================
   HELD-ITEM STATE MANAGER
   The single source of truth for "what is in the player's hand and what does
   it do". Game.tsx resolves the selected hotbar item through resolveHeldItem()
   and hands the result to the engine — no ad-hoc per-field plumbing, and every
   usable item (tool, weapon, throwable, consumable, block, trap) gets the
   right hand mesh in first person AND on the third-person rig.

   Pure data + pure functions: no engine, no React, fully unit-testable.
===================================================== */

import type { AmmoKind, InventoryItem, TrapSpec } from "./gameTypes";
import { resolveModelKey } from "./content/modelMap";

/** What the primary action does while this item is held. */
export type HeldBehavior =
  | "none" // bare hand / inert material — melee punch
  | "melee" // swing the held weapon/tool
  | "ranged" // fire a projectile (crossbow/bow)
  | "magic" // melee + unlocks the spell bar
  | "trap" // place a trap charge on the ground
  | "throw" // hurl the held item as an arcing projectile
  | "consume" // eat/drink the held item
  | "place"; // place a terrain / catalog block from inventory

/** Thrown-item flight/impact behavior (pure data, engine reads it). */
export interface ThrowSpec {
  /** impact damage (direct hit, or AOE center for explosives) */
  damage: number;
  /** AOE radius for explosives (world units); 0 = direct-hit only */
  radius: number;
  /** detonate on impact with an AOE blast + FX */
  explode?: boolean;
}

/** Consuming restores health and/or mana (both clamped by the engine). */
export interface ConsumeSpec {
  heal: number;
  mana: number;
  /**
   * Special relic use (e.g. Fallen Kings Horn). Engine still fires onItemUsed;
   * React intercepts by item id / this flag — no heal applied when portal is set.
   */
  portal?: "fallen_kings_horn";
}

/** The fully-resolved held-item state the engine consumes. */
export interface HeldItemState {
  /** modelLibrary key for the hand mesh (null = bare fist) */
  modelKey: string | null;
  behavior: HeldBehavior;
  /** the inventory item id backing this state (for use/decrement callbacks) */
  itemId: string | null;
  /** stack count (throw/consume/trap gate on it) */
  count: number;
  damage: number | null;
  ranged: boolean;
  /** Seeker-bomb gun (projectilebomb) — barrel seekers + charged beams. */
  gun: boolean;
  ammo: AmmoKind;
  magic: boolean;
  trap: TrapSpec | null;
  consume: ConsumeSpec | null;
  throwSpec: ThrowSpec | null;
  /**
   * Engine terrain / catalog block type to place (e.g. `stone`, `dirt`,
   * `cat:iron-vein`). Null when the item is not placeable.
   */
  placeType: string | null;
}

export const EMPTY_HELD: HeldItemState = {
  modelKey: null,
  behavior: "none",
  itemId: null,
  count: 0,
  damage: null,
  ranged: false,
  gun: false,
  ammo: "bolt",
  magic: false,
  trap: null,
  consume: null,
  throwSpec: null,
  placeType: null,
};

/**
 * Map inventory item ids → engine cell types for Play-mode place.
 * Catalog loot uses `cat:<slug>` and places as itself.
 */
export const PLACEABLE_BLOCK_TYPES: Record<string, string> = {
  grass_block: "grass",
  grass: "grass",
  dirt: "dirt",
  stone: "stone",
  cobblestone: "stone",
  sand: "sand",
  oak_log: "log",
  log: "log",
  pinelog: "pinelog",
  snow: "snow",
  deep: "deep",
  cactus: "cactus",
  water_bucket: "water",
  lava_bucket: "lava",
  torch: "torch",
  brick: "brick",
  planks: "planks",
  glass: "glass",
  // Codex ore nodes (place cat: when available; inventory material is for craft)
  coal: "stone",
  raw_iron: "stone",
};

/** True when this inventory id can be placed as a world block. */
export function isPlaceableItem(item: InventoryItem | undefined | null): boolean {
  if (!item || item.count < 1) return false;
  if (item.kind === "tool" || item.kind === "weapon" || item.kind === "armor")
    return false;
  if (item.kind === "cosmetic" || item.trap || item.ranged || item.magic)
    return false;
  if (item.id.startsWith("cat:")) return true;
  if (item.id.startsWith("blueprint:")) return false;
  if (PLACEABLE_BLOCK_TYPES[item.id]) return true;
  // materials that are also blocks (stone, sand, oak_log, …)
  if (item.kind === "material" && PLACEABLE_BLOCK_TYPES[item.id]) return true;
  // starting hotbar uses bare ids without kind: grass_block, dirt, stone, torch
  return item.id in PLACEABLE_BLOCK_TYPES;
}

/** Resolve the engine cell type for a placeable inventory item. */
export function placeTypeForItem(
  item: InventoryItem | undefined | null,
): string | null {
  if (!item || !isPlaceableItem(item)) return null;
  if (item.id.startsWith("cat:")) return item.id;
  return PLACEABLE_BLOCK_TYPES[item.id] ?? null;
}

/* ---------- smart-mesh tables (id → hand model) ----------
   Items with no explicit `model` field still get the right mesh in hand.
   Every key here MUST exist in the asset catalog (unit-tested). */

/** Plain items that gain a hand mesh by id. The bomb maps to the onboarded
 *  TNT crate model (held + thrown visuals); if that template ever failed to
 *  load the engine still falls back to its procedural round-bomb view-model. */
export const SMART_HELD_MODEL: Record<string, string> = {
  bomb: "tnt",
  apple: "food_apple",
  bread: "food_bread_loaf",
  health_potion: "potion_red",
  mana_potion: "potion_blue",
  fallen_kings_horn: "the_fallen_kings_horn",
};

/** Consumables by id: heal/mana restored on use. Food heals a little;
 *  potions restore a lot. Kept here (not on the item) so chest loot and
 *  legacy saves become usable without data migration. */
export const SMART_CONSUME: Record<string, ConsumeSpec> = {
  apple: { heal: 15, mana: 0 },
  bread: { heal: 25, mana: 0 },
  health_potion: { heal: 60, mana: 0 },
  mana_potion: { heal: 0, mana: 60 },
  /** One-time portal opener — no heal; Game.tsx runs the realm loop. */
  fallen_kings_horn: { heal: 0, mana: 0, portal: "fallen_kings_horn" },
};

/** Throwables by id. The thrown projectile reuses the held hand mesh. */
export const SMART_THROW: Record<string, ThrowSpec> = {
  bomb: { damage: 45, radius: 3.2, explode: true },
};

/**
 * Resolve an inventory item (the selected hotbar slot) into the full held
 * state. Undefined/empty slots resolve to the bare fist.
 *
 * Model fallback: item.model → SMART_HELD_MODEL → content modelMap (iron /
 * mace / spear stand-ins). Full ContentDef combat scripting is in
 * `resolveHeldFromContent` (content/registry) — Game prefers that path.
 * This stays cycle-free (no registry import).
 */
export function resolveHeldItem(
  item: InventoryItem | undefined | null,
): HeldItemState {
  if (!item || item.count < 1 || item.id === "__empty__" || item.id === "")
    return EMPTY_HELD;

  const modelKey =
    item.model ??
    SMART_HELD_MODEL[item.id] ??
    resolveModelKey(item.id) ??
    null;
  const consume = SMART_CONSUME[item.id] ?? null;
  const throwSpec = SMART_THROW[item.id] ?? null;
  const trap = item.trap ?? null;
  const placeType = placeTypeForItem(item);

  const behavior: HeldBehavior = trap
    ? "trap"
    : throwSpec
      ? "throw"
      : consume
        ? "consume"
        : placeType
          ? "place"
          : item.magic
            ? "magic"
            : item.ranged ||
                item.id === "crossbow" ||
                item.id === "seeker_gun" ||
                !!item.gun
              ? "ranged"
              : typeof item.damage === "number" || modelKey
                ? "melee"
                : "none";

  const gun =
    (!!item.gun || item.id === "seeker_gun") && behavior === "ranged";

  return {
    modelKey,
    behavior,
    itemId: item.id,
    count: item.count,
    damage: typeof item.damage === "number" ? item.damage : null,
    ranged: behavior === "ranged",
    gun,
    ammo: item.ammo === "arrow" ? "arrow" : "bolt",
    magic: item.magic ?? false,
    trap,
    consume,
    throwSpec,
    placeType,
  };
}
