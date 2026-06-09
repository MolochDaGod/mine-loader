import { describe, it, expect } from "vitest";
import { TOOL_ITEMS, isRangedItem } from "./items";
import type { InventoryItem } from "./gameTypes";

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
