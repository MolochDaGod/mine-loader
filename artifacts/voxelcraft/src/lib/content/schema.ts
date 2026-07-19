/**
 * Unified content definition — Nexus-era SSOT for inventoriable gear, blocks,
 * tools, weapons, armor, traps, consumables, and cosmetics.
 *
 * Catalog browse rows (itemCatalogData) and playable InventoryItem both map
 * through this shape so create → assign → render → script share one id space.
 */

import type {
  AmmoKind,
  ArmorSlot,
  CosmeticSlot,
  ItemKind,
  TrapSpec,
} from "../gameTypes";
import type { ConsumeSpec, ThrowSpec } from "../heldItemState";

/** High-level family used for registry filters and Codex chips. */
export type ContentFamily =
  | "block_terrain"
  | "block_catalog"
  | "material"
  | "tool"
  | "weapon"
  | "armor"
  | "ammo"
  | "trap"
  | "consumable"
  | "throwable"
  | "cosmetic"
  | "prop"
  | "ui"
  | "unknown";

export type HarvestFamily = "pick" | "shovel" | "axe" | "sword" | "hand";
export type ToolTier = "none" | "wood" | "stone" | "iron" | "gold" | "diamond" | "leather";

export interface ContentDef {
  /** Stable id used in inventory, drops, recipes, place types. */
  id: string;
  family: ContentFamily;
  name: string;
  emoji: string;
  /** Optional Codex / pack icon path under assets (item-icons/…). */
  iconPath?: string;
  /** Browse catalog pack id when promoted from ITEM_CATALOG. */
  pack?: string;
  slug?: string;
  /** Broad bag category. */
  kind?: ItemKind;
  tier?: string;
  /** Free-text use note from catalog. */
  use?: string;
  tags?: string[];

  /** modelLibrary / modelCatalog key for held or cosmetic mesh. */
  model?: string | null;
  stackSize?: number;

  equip?: {
    armorSlot?: ArmorSlot;
    cosmeticSlot?: CosmeticSlot;
    defense?: number;
    tier?: string;
  };

  combat?: {
    damage?: number;
    ranged?: boolean;
    /** Seeker bomb gun (projectilebomb) abilities. */
    gun?: boolean;
    ammo?: AmmoKind;
    magic?: boolean;
    harvestFamily?: HarvestFamily;
    toolTier?: ToolTier;
  };

  block?: {
    /** Engine cell type (stone, cat:slug, …). */
    placeType: string;
    hardness?: number;
  };

  trap?: TrapSpec;
  consume?: ConsumeSpec;
  throw?: ThrowSpec;

  /**
   * When false, appears in Codex browse only (not grantable / not inventoriable).
   * UI actions and pure decoration stay false.
   */
  inventoriable: boolean;
  /** Can be granted from Codex "Create" affordance. */
  creatable: boolean;
}
