import { describe, expect, it } from "vitest";
import {
  SKILL_BAR_SIZE,
  defaultSkillBar,
  digitCodeToSlot,
  skillDamageType,
  skillMeta,
  slotKeyLabel,
} from "./skillBook";

describe("skillMeta", () => {
  it("returns tuned metadata for known spells", () => {
    const fb = skillMeta("fireball");
    expect(fb.label).toBe("Fireball");
    expect(fb.delivery).toBe("lob");
    expect(fb.manaCost).toBeGreaterThan(0);
    expect(fb.cooldown).toBeGreaterThan(0);
  });

  it("is case-insensitive", () => {
    expect(skillMeta("FIREBALL").spell).toBe("fireball");
  });

  it("heal is a self-cast with a heal amount", () => {
    const h = skillMeta("heal");
    expect(h.delivery).toBe("self");
    expect(h.selfHeal).toBeGreaterThan(0);
  });

  it("falls back with a readable label for unknown spells", () => {
    const m = skillMeta("meteor_storm");
    expect(m.label).toBe("Meteor Storm");
    expect(m.manaCost).toBeGreaterThan(0);
    expect(m.cooldown).toBeGreaterThan(0);
    expect(m.delivery).toBe("bolt");
  });

  it("every offensive skill deals real damage; AoE spells carry a radius", () => {
    for (const id of ["fireball", "inferno", "chain_lightning", "lightning_bolt", "frost_nova", "arcane_nova"]) {
      const m = skillMeta(id);
      expect(m.damage, id).toBeGreaterThan(0);
      expect(m.aoe, id).toBeGreaterThanOrEqual(0);
    }
    expect(skillMeta("fireball").aoe).toBeGreaterThan(0);
    expect(skillMeta("inferno").aoe).toBeGreaterThan(0);
    // The heal is pure utility — never damages.
    expect(skillMeta("heal").damage).toBe(0);
    // Fallback (unknown) spells still land as an attack.
    expect(skillMeta("meteor_storm").damage).toBeGreaterThan(0);
  });
});

describe("skillDamageType", () => {
  it("maps categories to combat damage types", () => {
    expect(skillDamageType("fire")).toBe("fire");
    expect(skillDamageType("ice")).toBe("ice");
    expect(skillDamageType("lightning")).toBe("arcane");
    expect(skillDamageType("holy")).toBe("arcane");
    expect(skillDamageType("ANYTHING")).toBe("arcane");
  });
});

describe("defaultSkillBar", () => {
  it("always returns exactly SKILL_BAR_SIZE slots", () => {
    expect(defaultSkillBar([])).toHaveLength(SKILL_BAR_SIZE);
    expect(defaultSkillBar(["fireball"])).toHaveLength(SKILL_BAR_SIZE);
    const many = Array.from({ length: 20 }, (_, i) => `spell_${i}`);
    expect(defaultSkillBar(many)).toHaveLength(SKILL_BAR_SIZE);
  });

  it("orders known spells by the preferred order, then extras, then nulls", () => {
    const bar = defaultSkillBar(["heal", "fireball", "wild_card"]);
    expect(bar[0]).toBe("fireball");
    expect(bar[1]).toBe("heal");
    expect(bar[2]).toBe("wild_card");
    expect(bar[3]).toBeNull();
  });

  it("never duplicates a spell", () => {
    const bar = defaultSkillBar(["fireball", "FIREBALL", "fireball"]);
    expect(bar.filter((s) => s === "fireball")).toHaveLength(1);
  });
});

describe("digitCodeToSlot", () => {
  it("maps the full digit row 1-9, 0, -, = to slots 0..11", () => {
    for (let d = 1; d <= 9; d++) expect(digitCodeToSlot(`Digit${d}`)).toBe(d - 1);
    expect(digitCodeToSlot("Digit0")).toBe(9);
    expect(digitCodeToSlot("Minus")).toBe(10);
    expect(digitCodeToSlot("Equal")).toBe(11);
  });

  it("ignores numpad and unrelated keys", () => {
    expect(digitCodeToSlot("Numpad1")).toBeNull();
    expect(digitCodeToSlot("KeyA")).toBeNull();
    expect(digitCodeToSlot("")).toBeNull();
  });
});

describe("slotKeyLabel", () => {
  it("labels every slot with its hotkey", () => {
    expect(slotKeyLabel(0)).toBe("1");
    expect(slotKeyLabel(8)).toBe("9");
    expect(slotKeyLabel(9)).toBe("0");
    expect(slotKeyLabel(10)).toBe("-");
    expect(slotKeyLabel(11)).toBe("=");
    expect(slotKeyLabel(12)).toBe("");
  });

  it("round-trips with digitCodeToSlot for the whole bar", () => {
    const codes = [
      "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6",
      "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal",
    ];
    for (let slot = 0; slot < SKILL_BAR_SIZE; slot++) {
      expect(digitCodeToSlot(codes[slot]!)).toBe(slot);
      expect(slotKeyLabel(slot)).not.toBe("");
    }
  });
});
