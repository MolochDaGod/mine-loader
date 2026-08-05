/**
 * Harvest / build loadout — maps inventory to part_3 HUD slots.
 *
 * Left MOBA rack: 6 harvesting tools (pick/axe/shovel/hoe families).
 * Bottom harvest cluster:
 *   1 = equipped tool
 *   2–5 = abilities / passives / auto-harvest
 *   3 small = consumables
 * Combat bar: 12 slots = hotbar + overflow + class skills strip.
 */

import type { InventoryItem } from "./gameTypes";
import { HOTBAR_SIZE, isEmptySlot, countItem } from "./items";

const TOOL_RE =
  /pickaxe|shovel|axe|hoe|spade|sickle|scythe|saw|drill|hammer|farm_/i;

export function isHarvestTool(it: InventoryItem | undefined | null): boolean {
  if (!it || isEmptySlot(it)) return false;
  if (it.kind === "tool") return true;
  if (it.model && TOOL_RE.test(it.model)) return true;
  return TOOL_RE.test(it.id) || TOOL_RE.test(it.name);
}

export function isConsumable(it: InventoryItem | undefined | null): boolean {
  if (!it || isEmptySlot(it)) return false;
  if (it.kind === "food") return true;
  return /potion|apple|bread|food|heal|mana|bomb|torch/i.test(it.id + it.name);
}

/** Up to 6 harvest tools for the side rack (unique by id). */
export function harvestToolRack(inv: InventoryItem[]): InventoryItem[] {
  const out: InventoryItem[] = [];
  const seen = new Set<string>();
  for (const it of inv) {
    if (!isHarvestTool(it) || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
    if (out.length >= 6) break;
  }
  while (out.length < 6) out.push(emptySlot(`tool_${out.length}`));
  return out;
}

function emptySlot(id: string): InventoryItem {
  return { id: `__empty_${id}`, name: "", emoji: "", count: 0 };
}

export function isRealItem(it: InventoryItem | undefined): boolean {
  return !!it && !isEmptySlot(it) && !it.id.startsWith("__empty");
}

/** Gold: prefer `gold` currency, else gold_ingot count. */
export function goldAmount(inv: InventoryItem[]): number {
  const g = countItem(inv, "gold");
  if (g > 0) return g;
  return countItem(inv, "gold_ingot");
}

export function consumableSlots(inv: InventoryItem[], n = 3): InventoryItem[] {
  const out: InventoryItem[] = [];
  for (const it of inv) {
    if (!isConsumable(it)) continue;
    out.push(it);
    if (out.length >= n) break;
  }
  while (out.length < n) out.push(emptySlot(`c_${out.length}`));
  return out;
}

/**
 * Harvest ability strip labels (slots 2–5) — pure presentation until skills
 * are scripted; auto-harvest is a toggle stored in session by the HUD.
 */
export const HARVEST_ABILITY_META = [
  {
    id: "ability_strike",
    name: "Power Strike",
    emoji: "💥",
    blurb: "Heavy swing on the target block.",
  },
  {
    id: "ability_vein",
    name: "Vein Sense",
    emoji: "📡",
    blurb: "Highlight nearby ore veins briefly.",
  },
  {
    id: "ability_passive",
    name: "Steady Hands",
    emoji: "✋",
    blurb: "Passive: slight harvest speed bonus.",
  },
  {
    id: "ability_auto",
    name: "Auto Harvest",
    emoji: "⚙️",
    blurb: "Hold to auto-mine the looked-at block.",
  },
] as const;

/** Profession levels for HUD — prefers save bag, falls back to player level. */
export function professionLevels(
  level: number,
  bag?: import("./harvest/professions").ProfessionBag,
): {
  mining: number;
  woodcutting: number;
  farming: number;
  building: number;
  herbalism: number;
  fishing: number;
  hunting: number;
  scavenging: number;
} {
  const base = Math.max(1, Math.floor(level));
  const g = (id: import("./harvest/professions").ProfessionId) =>
    bag?.[id]?.level ?? base;
  return {
    mining: g("mining"),
    woodcutting: bag?.woodcutting?.level ?? Math.max(1, base - 1),
    farming: bag?.farming?.level ?? Math.max(1, Math.floor(base * 0.7)),
    building: bag?.building?.level ?? Math.max(1, Math.floor(base * 0.85)),
    herbalism: g("herbalism"),
    fishing: g("fishing"),
    hunting: g("hunting"),
    scavenging: g("scavenging"),
  };
}

/** 12 combat bar slots: hotbar first, then backpack tools/weapons. */
export function combatBarSlots(inv: InventoryItem[]): InventoryItem[] {
  const slots: InventoryItem[] = [];
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    slots.push(inv[i] ?? emptySlot(`hb_${i}`));
  }
  // Fill remaining combat bar from backpack weapons/tools (real items only)
  for (let i = HOTBAR_SIZE; i < inv.length && slots.length < 12; i++) {
    const it = inv[i];
    if (!it || isEmptySlot(it)) continue;
    if (
      it.kind === "weapon" ||
      it.kind === "tool" ||
      it.magic ||
      it.ranged
    ) {
      slots.push(it);
    }
  }
  while (slots.length < 12) {
    slots.push(emptySlot(`pad_${slots.length}`));
  }
  return slots.slice(0, 12);
}

/** Class skill strip (top-left in combat mode) — first 4 weapons/magic. */
export function classSkillSlots(inv: InventoryItem[]): InventoryItem[] {
  const out: InventoryItem[] = [];
  for (const it of inv) {
    if (isEmptySlot(it)) continue;
    if (it.kind === "weapon" || it.magic || it.ranged || /sword|staff|bow|mace|spear|dagger/i.test(it.id)) {
      out.push(it);
      if (out.length >= 4) break;
    }
  }
  while (out.length < 4) out.push(emptySlot(`cls_${out.length}`));
  return out;
}
