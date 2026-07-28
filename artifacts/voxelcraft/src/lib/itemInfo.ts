/**
 * Item / skill / recipe info for HUD tooltips and inspect panels.
 *
 * Best practices:
 * 1. One formatter for play slots, inventory, crafting, skills
 * 2. Prefer model icons in UI; tip always lists name · stats · bind
 * 3. Empty slots say what the slot is for (tool / skill 1 / consumable)
 * 4. Keep tip lines short (≤5) for hover readability
 */

import type { InventoryItem } from "./gameTypes";
import type { WeaponSkillDef } from "./weaponSkills";

export type TipLine = { label?: string; text: string; tone?: "muted" | "good" | "warn" | "bad" };

export type ItemInfo = {
  title: string;
  lines: TipLine[];
  /** Single-string for native `title=` fallback */
  plain: string;
};

function isLive(item?: InventoryItem | null): item is InventoryItem {
  return !!(item && item.id && !item.id.startsWith("_empty") && item.name);
}

/** Kind badge for slots (weapon / tool / armor / mat / …). */
export function itemKindLabel(item: InventoryItem): string {
  if (item.armorSlot) return `Armor · ${item.armorSlot}`;
  if (item.cosmeticSlot) return `Cosmetic · ${item.cosmeticSlot}`;
  if (item.trap) return "Trap";
  if (item.gun) return "Gun";
  if (item.magic) return "Magic";
  if (item.ranged) return item.ammo === "arrow" ? "Bow" : "Ranged";
  if (item.kind === "weapon") return "Weapon";
  if (item.kind === "tool") return "Tool";
  if (item.kind === "material") return "Material";
  if (item.kind === "consumable") return "Consumable";
  if (item.damage != null && item.damage > 0) return "Weapon";
  return item.kind ? String(item.kind) : "Item";
}

export function formatItemInfo(
  item?: InventoryItem | null,
  opts?: { slotLabel?: string; bind?: string },
): ItemInfo {
  if (!isLive(item)) {
    const title = opts?.slotLabel ?? "Empty slot";
    const lines: TipLine[] = [{ text: "Empty", tone: "muted" }];
    if (opts?.bind) lines.push({ label: "Key", text: opts.bind, tone: "muted" });
    return { title, lines, plain: [title, ...lines.map((l) => l.text)].join("\n") };
  }

  const lines: TipLine[] = [];
  lines.push({ text: itemKindLabel(item), tone: "muted" });
  if (item.tier) lines.push({ label: "Tier", text: item.tier });
  if (item.damage != null && item.damage > 0) {
    lines.push({ label: "Dmg", text: String(item.damage), tone: "good" });
  }
  if (item.defense != null && item.defense > 0) {
    lines.push({ label: "Def", text: String(item.defense), tone: "good" });
  }
  if (item.ranged && item.ammo) {
    lines.push({ label: "Ammo", text: item.ammo === "arrow" ? "Arrows" : "Bolts" });
  }
  if (item.magic) lines.push({ text: "Enables spell bar", tone: "muted" });
  if (item.gun) lines.push({ text: "Seeker charge · hold LMB", tone: "muted" });
  if (item.count > 1) lines.push({ label: "Qty", text: String(item.count) });
  if (opts?.bind) lines.push({ label: "Key", text: opts.bind });

  const plain = [
    item.name,
    ...lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text)),
  ].join("\n");

  return { title: item.name, lines, plain };
}

export function formatSkillInfo(
  skill: WeaponSkillDef,
  opts?: { bind?: string; ready?: boolean },
): ItemInfo {
  const lines: TipLine[] = [
    { text: skill.blurb, tone: "muted" },
  ];
  if (skill.stamina > 0) lines.push({ label: "STA", text: String(skill.stamina) });
  if (skill.mana > 0) lines.push({ label: "MP", text: String(skill.mana) });
  if (skill.cooldown > 0) {
    lines.push({ label: "CD", text: `${skill.cooldown.toFixed(1)}s` });
  }
  if (skill.dmgMul !== 1) {
    lines.push({ label: "Dmg", text: `×${skill.dmgMul.toFixed(2)}`, tone: "good" });
  }
  if (opts?.bind) lines.push({ label: "Key", text: opts.bind });
  if (opts?.ready === false) lines.push({ text: "On cooldown", tone: "warn" });

  const plain = [
    skill.name,
    ...lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text)),
  ].join("\n");

  return { title: skill.name, lines, plain };
}

/** Bind label for hotbar index 0–8 → "1"…"9". */
export function hotbarBind(index: number): string {
  if (index >= 0 && index < 9) return String(index + 1);
  return "";
}

/** Combat skill slot bind (1–5, F class, R ult). */
export function skillBind(slot: WeaponSkillDef["slot"]): string {
  if (slot === "class") return "F";
  if (slot === "ultimate") return "R";
  return String(slot);
}

/** Compact recipe line for craft UI. */
export function formatRecipeNeed(
  name: string,
  have: number,
  need: number,
): ItemInfo {
  const ok = have >= need;
  return {
    title: name,
    lines: [
      {
        label: "Have",
        text: `${have}/${need}`,
        tone: ok ? "good" : "bad",
      },
    ],
    plain: `${name}: ${have}/${need}${ok ? "" : " (need more)"}`,
  };
}
