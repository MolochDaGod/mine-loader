import { describe, expect, it } from "vitest";
import {
  formatItemInfo,
  formatSkillInfo,
  itemKindLabel,
  hotbarBind,
  skillBind,
} from "./itemInfo";
import type { InventoryItem } from "./gameTypes";
import type { WeaponSkillDef } from "./weaponSkills";

const sword: InventoryItem = {
  id: "iron_sword",
  name: "Iron Sword",
  emoji: "⚔️",
  count: 1,
  kind: "weapon",
  damage: 18,
  tier: "iron",
};

const skill: WeaponSkillDef = {
  id: "std_slash",
  name: "Slash",
  kind: "standard",
  slot: 1,
  stamina: 8,
  mana: 0,
  cooldown: 0.35,
  dmgMul: 1,
  reachBonus: 0,
  lunge: 0.35,
  clips: ["SwordAttack"],
  emoji: "⚔️",
  blurb: "Standard melee",
};

describe("itemInfo", () => {
  it("formats live items with stats", () => {
    const info = formatItemInfo(sword, { bind: "1" });
    expect(info.title).toBe("Iron Sword");
    expect(info.plain).toContain("Dmg");
    expect(info.plain).toContain("18");
    expect(info.plain).toContain("Key: 1");
    expect(itemKindLabel(sword)).toMatch(/Weapon/i);
  });

  it("empty slot uses slotLabel", () => {
    const info = formatItemInfo(undefined, { slotLabel: "Tool slot 2" });
    expect(info.title).toBe("Tool slot 2");
    expect(info.lines[0]?.text).toBe("Empty");
  });

  it("formats skills with binds", () => {
    const info = formatSkillInfo(skill, { bind: skillBind(skill.slot) });
    expect(info.title).toBe("Slash");
    expect(info.plain).toContain("STA");
    expect(info.plain).toContain("Key: 1");
  });

  it("hotbar binds 1–9", () => {
    expect(hotbarBind(0)).toBe("1");
    expect(hotbarBind(8)).toBe("9");
  });
});
