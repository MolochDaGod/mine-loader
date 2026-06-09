import { describe, it, expect } from "vitest";
import {
  RECIPES,
  recipesByCategory,
  findRecipe,
  canCraft,
  maxCrafts,
  applyCraft,
} from "./recipes";
import { countItem, materialItem } from "./items";
import type { InventoryItem } from "./gameTypes";

describe("recipe catalog", () => {
  it("has recipes in every category", () => {
    for (const cat of ["weapon", "armor", "trap", "tool"] as const) {
      expect(recipesByCategory(cat).length).toBeGreaterThan(0);
    }
  });

  it("has unique recipe ids", () => {
    const ids = RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("weapon outputs carry a positive damage value", () => {
    for (const r of recipesByCategory("weapon")) {
      expect(r.output.kind).toBe("weapon");
      expect(r.output.damage ?? 0).toBeGreaterThan(0);
    }
  });

  it("armor outputs carry a slot + positive defense", () => {
    for (const r of recipesByCategory("armor")) {
      expect(r.output.kind).toBe("armor");
      expect(r.output.armorSlot).toBeTruthy();
      expect(r.output.defense ?? 0).toBeGreaterThan(0);
    }
  });

  it("trap outputs carry a trap spec", () => {
    for (const r of recipesByCategory("trap")) {
      expect(r.output.kind).toBe("trap");
      expect(r.output.trap).toBeTruthy();
      expect(r.output.trap!.damage).toBeGreaterThan(0);
    }
  });

  it("includes a craftable ranged crossbow", () => {
    const r = findRecipe("craft_crossbow")!;
    expect(r).toBeDefined();
    expect(r.category).toBe("weapon");
    expect(r.output.id).toBe("crossbow");
    expect(r.output.ranged).toBe(true);
    expect(r.output.model).toBe("crossbow");
    expect(r.output.damage ?? 0).toBeGreaterThan(0);
  });
});

describe("canCraft / maxCrafts", () => {
  it("is false when an ingredient is missing", () => {
    const r = findRecipe("craft_sword_diamond")!;
    expect(r).toBeDefined();
    expect(canCraft(r, [])).toBe(false);
    expect(maxCrafts(r, [])).toBe(0);
  });

  it("is true once every ingredient is stocked", () => {
    const r = findRecipe("craft_sword_diamond")!;
    const inv: InventoryItem[] = [
      materialItem("stick", 10),
      materialItem("diamond", 10),
    ];
    expect(canCraft(r, inv)).toBe(true);
  });

  it("maxCrafts is bounded by the scarcest ingredient", () => {
    const r = findRecipe("craft_sword_diamond")!;
    // sword: 1 stick + 2 diamond. 10 sticks / 1 = 10, 5 diamond / 2 = 2 → 2.
    const inv: InventoryItem[] = [
      materialItem("stick", 10),
      materialItem("diamond", 5),
    ];
    expect(maxCrafts(r, inv)).toBe(2);
  });
});

describe("applyCraft", () => {
  it("consumes ingredients and adds the output", () => {
    const r = findRecipe("craft_sword_diamond")!;
    const inv: InventoryItem[] = [
      materialItem("stick", 4),
      materialItem("diamond", 4),
    ];
    const next = applyCraft(r, inv);
    // 1 stick + 2 diamond consumed
    expect(countItem(next, "stick")).toBe(3);
    expect(countItem(next, "diamond")).toBe(2);
    expect(countItem(next, "sword_diamond")).toBe(1);
  });

  it("returns the inventory unchanged when ingredients are missing", () => {
    const r = findRecipe("craft_sword_diamond")!;
    const inv: InventoryItem[] = [materialItem("stick", 1)];
    const next = applyCraft(r, inv);
    expect(next).toBe(inv);
  });

  it("does not mutate the input inventory", () => {
    const r = findRecipe("craft_sword_diamond")!;
    const inv: InventoryItem[] = [
      materialItem("stick", 4),
      materialItem("diamond", 4),
    ];
    const snapshot = JSON.stringify(inv);
    applyCraft(r, inv);
    expect(JSON.stringify(inv)).toBe(snapshot);
  });

  it("stacks repeated crafts of the same output", () => {
    const r = findRecipe("craft_trap_snare")!;
    let inv: InventoryItem[] = [
      materialItem("string", 20),
      materialItem("stick", 20),
    ];
    const yieldPer = r.output.count;
    inv = applyCraft(r, inv);
    inv = applyCraft(r, inv);
    expect(countItem(inv, "trap_snare")).toBe(yieldPer * 2);
  });

  it("upgrades a pre-existing metadata-less slot with crafted stats", () => {
    const r = findRecipe("craft_sword_diamond")!;
    // a legacy starting-inventory slot has the same id but NO gameplay metadata
    const legacy: InventoryItem = {
      id: "sword_diamond",
      name: "Diamond Sword",
      emoji: "🗡️",
      count: 1,
      model: "sword_diamond",
    };
    const inv: InventoryItem[] = [
      legacy,
      materialItem("stick", 4),
      materialItem("diamond", 4),
    ];
    const next = applyCraft(r, inv);
    const slot = next.find((it) => it.id === "sword_diamond")!;
    expect(slot.count).toBe(2);
    // the crafted damage metadata must now be present (not silently dropped)
    expect(slot.damage).toBe(r.output.damage);
    expect(slot.damage ?? 0).toBeGreaterThan(0);
    expect(slot.kind).toBe("weapon");
  });
});
