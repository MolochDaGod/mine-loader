import { describe, it, expect } from "vitest";
import {
  TOOL_ITEMS,
  isRangedItem,
  addItem,
  removeItem,
  countItem,
  totalDefense,
  reduceDamageByDefense,
  materialItem,
  rollBlockDrops,
  BLOCK_DROPS,
  MATERIALS,
} from "./items";
import type { ArmorSlot, InventoryItem } from "./gameTypes";

describe("isRangedItem", () => {
  it("is true for the crossbow (the only ranged weapon)", () => {
    const crossbow = TOOL_ITEMS.find((t) => t.id === "crossbow")!;
    expect(crossbow).toBeDefined();
    expect(crossbow.ranged).toBe(true);
    expect(isRangedItem(crossbow)).toBe(true);
  });

  it("is false for every melee tool/weapon", () => {
    const melee = TOOL_ITEMS.filter((t) => t.id !== "crossbow");
    expect(melee.length).toBeGreaterThan(0);
    for (const item of melee) {
      expect(isRangedItem(item), `${item.id} should not be ranged`).toBe(false);
    }
  });

  it("is false for a plain block item (no ranged flag)", () => {
    const block: InventoryItem = {
      id: "grass_block",
      name: "Grass Block",
      emoji: "🟩",
      count: 64,
    };
    expect(isRangedItem(block)).toBe(false);
  });

  it("is false for null/undefined held item", () => {
    expect(isRangedItem(null)).toBe(false);
    expect(isRangedItem(undefined)).toBe(false);
  });

  it("exposes exactly one ranged item in the tool catalog", () => {
    expect(TOOL_ITEMS.filter((t) => t.ranged === true)).toHaveLength(1);
  });
});

describe("addItem", () => {
  it("folds into an existing slot of the same id", () => {
    const inv = [materialItem("stone", 3)];
    const next = addItem(inv, materialItem("stone", 2));
    expect(countItem(next, "stone")).toBe(5);
    expect(next).toHaveLength(1);
  });

  it("appends a new slot when the id is absent", () => {
    const inv = [materialItem("stone", 3)];
    const next = addItem(inv, materialItem("diamond", 1));
    expect(countItem(next, "diamond")).toBe(1);
    expect(next).toHaveLength(2);
  });

  it("never mutates the input", () => {
    const inv = [materialItem("stone", 3)];
    addItem(inv, materialItem("stone", 2));
    expect(inv[0].count).toBe(3);
  });
});

describe("removeItem", () => {
  it("decrements a slot and keeps the remainder", () => {
    const inv = [materialItem("stone", 5)];
    const next = removeItem(inv, "stone", 2);
    expect(countItem(next, "stone")).toBe(3);
  });

  it("drops a slot that hits zero", () => {
    const inv = [materialItem("stone", 2), materialItem("diamond", 1)];
    const next = removeItem(inv, "stone", 2);
    expect(countItem(next, "stone")).toBe(0);
    expect(next.find((it) => it.id === "stone")).toBeUndefined();
  });

  it("never mutates the input", () => {
    const inv = [materialItem("stone", 5)];
    removeItem(inv, "stone", 2);
    expect(inv[0].count).toBe(5);
  });
});

describe("totalDefense", () => {
  it("is zero for empty/undefined equipment", () => {
    expect(totalDefense(undefined)).toBe(0);
    expect(totalDefense(null)).toBe(0);
    expect(totalDefense({})).toBe(0);
  });

  it("sums the defense of each equipped piece", () => {
    const piece = (slot: ArmorSlot, defense: number): InventoryItem => ({
      id: `${slot}_iron`,
      name: slot,
      emoji: "🛡️",
      count: 1,
      kind: "armor",
      armorSlot: slot,
      defense,
    });
    const eq = { helmet: piece("helmet", 4), chest: piece("chest", 6) };
    expect(totalDefense(eq)).toBe(10);
  });
});

describe("reduceDamageByDefense", () => {
  it("returns the full amount with no defense", () => {
    expect(reduceDamageByDefense(20, 0)).toBe(20);
  });

  it("cuts 4% per defense point", () => {
    // 5 def → 20% off → 20 * 0.8 = 16
    expect(reduceDamageByDefense(20, 5)).toBe(16);
  });

  it("caps mitigation at 80%", () => {
    // 100 def would be 400% but the curve clamps at 80% → 20 * 0.2 = 4
    expect(reduceDamageByDefense(20, 100)).toBe(4);
  });

  it("always lands at least 1 against a positive hit", () => {
    expect(reduceDamageByDefense(2, 100)).toBe(1);
  });
});

describe("rollBlockDrops", () => {
  it("yields nothing for terrain with no drop table (dirt/grass)", () => {
    expect(rollBlockDrops("dirt")).toEqual([]);
    expect(rollBlockDrops("grass")).toEqual([]);
    expect(rollBlockDrops("leaves:oak")).toEqual([]);
    expect(rollBlockDrops("water")).toEqual([]);
  });

  it("always drops stone from a stone block", () => {
    // rng() is only consulted for chance<1 drops and count spans; stone is a
    // guaranteed single, so any rng gives exactly one stone.
    const drops = rollBlockDrops("stone", () => 0);
    expect(drops).toEqual([
      { id: "stone", name: MATERIALS.stone.name, emoji: MATERIALS.stone.emoji, count: 1 },
    ]);
  });

  it("drops oak_log (1-2) from a tree trunk", () => {
    const log = rollBlockDrops("log", () => 0); // floor of span → min
    expect(log).toHaveLength(1);
    expect(log[0].id).toBe("oak_log");
    expect(log[0].count).toBe(1);
    const pine = rollBlockDrops("pinelog", () => 0.999); // top of span → max
    expect(pine[0].id).toBe("oak_log");
    expect(pine[0].count).toBe(2);
  });

  it("deep stone always gives stone and, on a lucky roll, ore too", () => {
    // rng()=0 passes every chance gate (0 < chance) and floors every count.
    const lucky = rollBlockDrops("deep", () => 0).map((d) => d.id);
    expect(lucky).toEqual(["stone", "iron_ingot", "gold_ingot", "diamond"]);
  });

  it("deep stone gives only stone on an unlucky roll", () => {
    // rng()=0.99 fails the ore chance gates (0.99 >= 0.22/0.08/0.03) but stone
    // is guaranteed (chance 1, and 0.99 < 1).
    const ids = rollBlockDrops("deep", () => 0.99).map((d) => d.id);
    expect(ids).toEqual(["stone"]);
  });

  it("every drop id maps to a known crafting material", () => {
    for (const [block, table] of Object.entries(BLOCK_DROPS)) {
      for (const d of table) {
        expect(MATERIALS[d.id], `${block} drops unknown material ${d.id}`).toBeDefined();
        expect(d.chance).toBeGreaterThan(0);
        expect(d.chance).toBeLessThanOrEqual(1);
        expect(d.min).toBeGreaterThanOrEqual(1);
        expect(d.max).toBeGreaterThanOrEqual(d.min);
      }
    }
  });
});
