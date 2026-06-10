/* =====================================================
   UI ICON CATALOG
   The four ornate gold-framed RPG icon sheets are sliced (build_ui_icons.mjs)
   into per-icon PNGs under public/assets/ui-icons/. This module lists the
   available icon keys and resolves their image URLs the same way crosshairs.ts
   does — through ASSET_BASE — so they follow VITE_ASSET_BASE_URL (CDN/R2) too,
   instead of a static bundle import.
===================================================== */

import { ASSET_BASE } from "./modelLibrary";

// route through the shared asset base so icons follow VITE_ASSET_BASE_URL (CDN/R2)
const UI_ICON_BASE = `${ASSET_BASE}ui-icons/`;

/** Every sliced icon key (filename stem). Kept in sync with build_ui_icons.mjs. */
export const UI_ICON_KEYS = [
  // Sheet 1 — combat / RPG actions
  "attack", "move", "stop", "patrol", "hold",
  "build", "inventory", "defend", "retreat", "charge",
  "guard", "explore", "harvest", "trade", "repair",
  "scout", "ambush", "siege", "rally", "disband",
  "loot", "equip", "unequip", "rest", "pray",
  // Sheet 2 — editor / creator tools
  "animator", "skill-vfx-lab", "parkour", "physics", "foot-planting",
  "anim-test", "gear-trial", "camera", "ai-worker", "movement-pad",
  "action-bar", "hud-settings", "building-kit", "weapon-mesh", "animation-editor",
  "vfx-editor", "draggable-dock", "resizable-panel", "skill-slot", "combat-pad",
  "loadout-card", "world-editor", "clip-library", "asset-manager", "scriptable-skills",
  // Sheet 3 — mining / multiplayer
  "mine-shaft", "load-cart", "drill-head", "dynamite", "support-beam",
  "ore-vein", "boss-fight", "co-op-party", "pvp-toggle", "mission-log",
  "projectile-launcher", "aoe-blast", "custom-hotkey", "item-creator", "movement-pad-2",
  "boss-editor", "world-sync", "damage-log", "resource-truck", "safety-gear",
  "explosive-charge", "elevator-winch", "survey-map", "cave-in", "victory-haul",
  // Sheet 4 — blocks / mining / items
  "stone-block", "dirt-block", "iron-ore", "gold-ore", "coal-vein",
  "diamond-chunk", "wooden-pickaxe", "iron-shovel", "dynamite-stick", "support-beam-2",
  "lantern", "rail-track", "minecart", "elevator-winch-2", "drill-head-2",
  "explosive-barrel", "ore-crate", "safety-helmet", "survey-map-2", "boss-core",
  "treasure-chest", "health-pack", "ammo-crate", "victory-trophy", "cave-mushroom",
] as const;

export type UiIconKey = (typeof UI_ICON_KEYS)[number];

const UI_ICON_SET = new Set<string>(UI_ICON_KEYS);

/** Whether a key maps to a real sliced icon. */
export function isUiIcon(key: string): key is UiIconKey {
  return UI_ICON_SET.has(key);
}

/** Resolve the image URL for an icon key (through the shared asset base). */
export function gameIconUrl(key: UiIconKey): string {
  return `${UI_ICON_BASE}${key}.png`;
}
