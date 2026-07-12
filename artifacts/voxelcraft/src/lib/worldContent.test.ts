import { describe, expect, it } from "vitest";
import {
  AGGRESSION_LEVELS,
  aggressionScale,
  defaultWorldContent,
  filterLootStacks,
  isBlockCategoryEnabled,
  isDefaultContent,
  isItemEnabled,
  normalizeContent,
  type WorldContentConfig,
} from "./worldContent";

function cfgWith(partial: Partial<WorldContentConfig>): WorldContentConfig {
  return { ...defaultWorldContent(), ...partial };
}

describe("normalizeContent", () => {
  it("returns null for non-objects and default configs", () => {
    expect(normalizeContent(null)).toBeNull();
    expect(normalizeContent(undefined)).toBeNull();
    expect(normalizeContent("x")).toBeNull();
    expect(normalizeContent({})).toBeNull();
    expect(normalizeContent(defaultWorldContent())).toBeNull();
  });

  it("keeps non-default selections", () => {
    const cfg = normalizeContent({ villagers: false });
    expect(cfg).not.toBeNull();
    expect(cfg!.villagers).toBe(false);
    expect(cfg!.enemies).toBe(true);
  });

  it("clamps hostile blobs: junk types, dupes, oversized lists", () => {
    const cfg = normalizeContent({
      disabledWeapons: ["saber", "saber", 7, "x".repeat(500)],
      disabledItems: Array.from({ length: 1000 }, (_, i) => `it${i}`),
      villagers: "no",
      aggression: "apocalyptic",
    });
    expect(cfg).not.toBeNull();
    expect(cfg!.disabledWeapons).toEqual(["saber", "x".repeat(64)]);
    expect(cfg!.disabledItems.length).toBeLessThanOrEqual(400);
    expect(cfg!.villagers).toBe(true); // junk boolean → default
    expect(cfg!.aggression).toBe("normal"); // junk enum → default
  });

  it("round-trips: normalize(normalize(x)) is stable", () => {
    const cfg = normalizeContent({ enemies: false, aggression: "fierce" });
    expect(normalizeContent(cfg)).toEqual(cfg);
  });
});

describe("isDefaultContent", () => {
  it("is true only for the all-enabled defaults", () => {
    expect(isDefaultContent(defaultWorldContent())).toBe(true);
    expect(isDefaultContent(cfgWith({ bosses: false }))).toBe(false);
    expect(isDefaultContent(cfgWith({ aggression: "passive" }))).toBe(false);
    expect(
      isDefaultContent(cfgWith({ disabledBlockCategories: ["nature"] })),
    ).toBe(false);
  });
});

describe("gate helpers", () => {
  it("null/undefined config enables everything", () => {
    expect(isBlockCategoryEnabled(null, "nature")).toBe(true);
    expect(isItemEnabled(undefined, "helmet_iron")).toBe(true);
  });

  it("armor ids gate by tier", () => {
    const cfg = cfgWith({ disabledArmorTiers: ["iron"] });
    expect(isItemEnabled(cfg, "helmet_iron")).toBe(false);
    expect(isItemEnabled(cfg, "boots_iron")).toBe(false);
    expect(isItemEnabled(cfg, "helmet_diamond")).toBe(true);
  });

  it("weapon ids gate directly (forge weapons, modeled swords, crossbow)", () => {
    const cfg = cfgWith({ disabledWeapons: ["saber", "crossbow"] });
    expect(isItemEnabled(cfg, "saber")).toBe(false);
    expect(isItemEnabled(cfg, "crossbow")).toBe(false);
    expect(isItemEnabled(cfg, "sword_wood")).toBe(true);
  });

  it("blueprints inherit their taught recipe's output gating", () => {
    const cfg = cfgWith({ disabledWeapons: ["saber"] });
    expect(isItemEnabled(cfg, "blueprint:forge_saber")).toBe(false);
    expect(isItemEnabled(cfg, "blueprint:forge_katana")).toBe(true);
  });

  it("plain item ids gate via disabledItems", () => {
    const cfg = cfgWith({ disabledItems: ["parachute"] });
    expect(isItemEnabled(cfg, "parachute")).toBe(false);
    expect(isItemEnabled(cfg, "bolt")).toBe(true);
  });
});

describe("filterLootStacks", () => {
  const loot = [
    { id: "helmet_iron", n: 1 },
    { id: "saber", n: 1 },
    { id: "bolt", n: 5 },
    { id: "cat:oak-plank", n: 3 },
  ];

  it("passes everything through with a null config", () => {
    expect(filterLootStacks(null, loot)).toEqual(loot);
  });

  it("drops disabled armor/weapons/items", () => {
    const cfg = cfgWith({
      disabledArmorTiers: ["iron"],
      disabledWeapons: ["saber"],
    });
    const ids = filterLootStacks(cfg, loot).map((s) => s.id);
    expect(ids).toEqual(["bolt", "cat:oak-plank"]);
  });

  it("drops cat: blocks whose Codex category is disabled", () => {
    const cfg = cfgWith({ disabledBlockCategories: ["wood"] });
    const ids = filterLootStacks(cfg, loot, (id) =>
      id === "oak-plank" ? "wood" : undefined,
    ).map((s) => s.id);
    expect(ids).not.toContain("cat:oak-plank");
    // unknown category (undefined) never filters
    const cfg2 = cfgWith({ disabledBlockCategories: ["wood"] });
    expect(
      filterLootStacks(cfg2, loot, () => undefined).map((s) => s.id),
    ).toContain("cat:oak-plank");
  });

  it("passes cat: blocks through when no categoryOf resolver is given", () => {
    const cfg = cfgWith({ disabledBlockCategories: ["wood"] });
    expect(filterLootStacks(cfg, loot).map((s) => s.id)).toContain(
      "cat:oak-plank",
    );
  });
});

describe("aggressionScale", () => {
  it("maps presets to engagement multipliers", () => {
    expect(aggressionScale(null)).toBe(1);
    expect(aggressionScale(cfgWith({ aggression: "normal" }))).toBe(1);
    expect(aggressionScale(cfgWith({ aggression: "passive" }))).toBe(0);
    expect(aggressionScale(cfgWith({ aggression: "fierce" }))).toBe(1.8);
  });

  it("every advertised level has a working scale", () => {
    for (const lvl of AGGRESSION_LEVELS) {
      const s = aggressionScale(cfgWith({ aggression: lvl.id }));
      expect(Number.isFinite(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
    }
  });
});
