// Data-driven model for the AI-authored in-game UI. Everything the Game UX
// Architect produces — HUD, menus, settings, inventory, items, equipment and
// custom resources — is described by these plain serializable types so the
// whole game "feel" can be generated, edited live, and persisted to
// localStorage without any code changes.

import type { EffectTrigger } from "@workspace/items";
import type { ThemeId } from "./themes";

export type Genre =
  | "sandbox"
  | "fps"
  | "rpg"
  | "survival"
  | "magic"
  | "crafting"
  | "timing";

export const GENRES: { id: Genre; label: string; blurb: string }[] = [
  { id: "sandbox", label: "Sandbox", blurb: "Minecraft-like building" },
  { id: "fps", label: "FPS", blurb: "Shooter HUD & weapons" },
  { id: "rpg", label: "RPG", blurb: "Stats, gear & quests" },
  { id: "survival", label: "Survival", blurb: "Hunger, thirst, crafting" },
  { id: "magic", label: "Magic", blurb: "Mana & spell casting" },
  { id: "crafting", label: "Crafting", blurb: "Recipes & materials" },
  { id: "timing", label: "Skill / Timing", blurb: "Combos & precision" },
];

export type EquipSlot =
  | "head"
  | "chest"
  | "back"
  | "legs"
  | "feet"
  | "mainhand"
  | "offhand"
  | "hands"
  | "accessory";

export const ALL_SLOTS: EquipSlot[] = [
  "head",
  "chest",
  "back",
  "legs",
  "feet",
  "mainhand",
  "offhand",
  "hands",
  "accessory",
];

export const SLOT_LABELS: Record<EquipSlot, string> = {
  head: "Head",
  chest: "Chest",
  back: "Back",
  legs: "Legs",
  feet: "Feet",
  mainhand: "Main Hand",
  offhand: "Off Hand",
  hands: "Hands",
  accessory: "Accessory",
};

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#9aa3ad",
  uncommon: "#5fa24b",
  rare: "#4a9eff",
  epic: "#b06bf0",
  legendary: "#f2b03d",
};

/** Default base gold value per rarity (used when an item omits an explicit
 *  value). Vendors buy at this price; sell price is a reputation-scaled
 *  fraction. */
export const RARITY_VALUE: Record<Rarity, number> = {
  common: 8,
  uncommon: 25,
  rare: 70,
  epic: 180,
  legendary: 500,
};

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  slot: EquipSlot | null;
  stackable: boolean;
  maxStack: number;
  rarity: Rarity;
  description: string;
  stats: Record<string, number>;
  /** Base gold value used by vendors (buy price; sell price is a fraction of
   *  this, modified by reputation). 0 means "not for sale". */
  value: number;
  /** Optional data-driven effect triggers (VFX hooks for use/equip/etc.).
   *  Sanitized on definition and fired through the engine's bounded ItemEffects
   *  processor. Omitted when the item declares none. */
  triggers?: EffectTrigger[];
}

export interface InvSlot {
  itemId: string | null;
  qty: number;
}

export type HudWidgetType = "bar" | "counter" | "text" | "timer" | "hotbar";

export type HudPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface HudWidget {
  id: string;
  type: HudWidgetType;
  label: string;
  bind: string | null;
  color: string;
  position: HudPosition;
  value: number;
  max: number;
}

export type SettingType = "toggle" | "slider" | "select";

export interface SettingDef {
  id: string;
  label: string;
  type: SettingType;
  value: number;
  min: number;
  max: number;
  options: string[];
}

export type MenuKind = "main" | "pause" | "settings" | "custom";

export interface MenuButton {
  id: string;
  label: string;
}

export interface MenuDef {
  id: string;
  kind: MenuKind;
  name: string;
  buttons: MenuButton[];
}

export interface ResourceDef {
  key: string;
  label: string;
  value: number;
  max: number;
  color: string;
}

export interface GameUiState {
  version: number;
  genre: Genre;
  title: string;
  accent: string;
  /** Visual theme / skin id (cosmetic chrome only — see game-ui/themes.ts). */
  theme: ThemeId;
  /** Character level (RPG progression). Defaults to 1; feeds derived stats. */
  level: number;
  items: ItemDef[];
  inventory: InvSlot[];
  hotbar: (string | null)[];
  equipment: Partial<Record<EquipSlot, string | null>>;
  equipSlots: EquipSlot[];
  hud: HudWidget[];
  menus: MenuDef[];
  settings: SettingDef[];
  resources: ResourceDef[];
}

export const INVENTORY_SIZE = 24;
export const HOTBAR_SIZE = 9;
export const STATE_VERSION = 8;

export interface EngineHudValues {
  health: number;
  score: number;
  ammo: number;
  targets: number;
  blockCount: number;
  fps: number;
}
