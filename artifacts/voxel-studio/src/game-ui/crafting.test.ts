import { describe, it, expect } from "vitest";
import { genrePreset } from "./presets";
import { applyGameUiOps } from "./operations";
import {
  RECIPES,
  availableRecipes,
  canCraft,
  craftOps,
  inventoryCount,
  recipeResolves,
} from "./crafting";
import type { GameUiState } from "./types";

const recipe = (id: string) => {
  const r = RECIPES.find((x) => x.id === id);
  if (!r) throw new Error(`missing recipe ${id}`);
  return r;
};

/** Set the held count of an item to exactly `qty` (clears existing stacks). */
function withItem(state: GameUiState, itemId: string, qty: number): GameUiState {
  const next = structuredClone(state);
  for (const s of next.inventory) {
    if (s.itemId === itemId) {
      s.itemId = null;
      s.qty = 0;
    }
  }
  if (qty > 0) {
    const slot = next.inventory.find((s) => !s.itemId);
    if (!slot) throw new Error("no free inventory slot in test fixture");
    slot.itemId = itemId;
    slot.qty = qty;
  }
  return next;
}

describe("crafting recipes", () => {
  it("only surfaces recipes whose referenced items all exist in the genre", () => {
    const crafting = genrePreset("crafting");
    const survival = genrePreset("survival");
    const fps = genrePreset("fps");

    // The forge recipes reference iron items defined by the crafting preset.
    expect(availableRecipes(crafting).map((r) => r.id)).toContain("smelt_ingot");
    // Survival defines wood/stone/stone_axe → its knap recipe resolves...
    expect(availableRecipes(survival).map((r) => r.id)).toContain("knap_stone_axe");
    // ...but not the iron recipes.
    expect(availableRecipes(survival).map((r) => r.id)).not.toContain("smelt_ingot");
    // A genre with none of the materials shows no recipes at all.
    expect(availableRecipes(fps)).toHaveLength(0);
    expect(recipeResolves(fps, recipe("smelt_ingot"))).toBe(false);
  });

  it("crafts a valid recipe: consumes inputs and grants the output", () => {
    let state = genrePreset("crafting");
    state = withItem(state, "iron_ore", 5);
    const r = recipe("smelt_ingot"); // 2 iron_ore -> 1 iron_ingot

    expect(canCraft(state, r)).toBe(true);
    const beforeIngot = inventoryCount(state, "iron_ingot");

    const { state: after } = applyGameUiOps(state, craftOps(r));

    expect(inventoryCount(after, "iron_ore")).toBe(3); // 5 - 2
    expect(inventoryCount(after, "iron_ingot")).toBe(beforeIngot + 1);
  });

  it("rejects crafting when inputs are insufficient (guarded craft is a no-op)", () => {
    let state = genrePreset("crafting");
    state = withItem(state, "iron_ore", 1); // need 2
    const r = recipe("smelt_ingot");

    expect(canCraft(state, r)).toBe(false);

    // Mirror the hook's contract: only apply craftOps once canCraft passes.
    const guardedCraft = (s: GameUiState) =>
      canCraft(s, r) ? applyGameUiOps(s, craftOps(r)).state : s;

    const beforeIngot = inventoryCount(state, "iron_ingot");
    const after = guardedCraft(state);
    // Nothing consumed, nothing produced.
    expect(inventoryCount(after, "iron_ore")).toBe(1);
    expect(inventoryCount(after, "iron_ingot")).toBe(beforeIngot);
  });

  it("two crafts queued against exact materials produce only one output", () => {
    // Mirrors useGameUi.craft's transactional reducer: each craft re-checks
    // canCraft against the LATEST state and only mutates there. With exactly one
    // recipe's worth of mats, the second craft must be a no-op (no free output).
    let state = genrePreset("crafting");
    state = withItem(state, "iron_ore", 2); // exactly one smelt
    const r = recipe("smelt_ingot");
    const before = inventoryCount(state, "iron_ingot");

    const reduce = (s: GameUiState) =>
      canCraft(s, r)
        ? { state: applyGameUiOps(s, craftOps(r)).state, ok: true }
        : { state: s, ok: false };

    const a = reduce(state);
    const b = reduce(a.state);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(false); // ore already spent
    expect(inventoryCount(b.state, "iron_ore")).toBe(0);
    expect(inventoryCount(b.state, "iron_ingot")).toBe(before + 1); // not +2
  });

  it("multi-input recipe consumes every input in full", () => {
    let state = genrePreset("crafting");
    state = withItem(state, "iron_ingot", 4);
    state = withItem(state, "plank", 3);
    const r = recipe("forge_hammer"); // 3 iron_ingot + 2 plank -> 1 smith_hammer

    expect(canCraft(state, r)).toBe(true);
    const { state: after } = applyGameUiOps(state, craftOps(r));

    expect(inventoryCount(after, "iron_ingot")).toBe(1); // 4 - 3
    expect(inventoryCount(after, "plank")).toBe(1); // 3 - 2
    expect(inventoryCount(after, "smith_hammer")).toBeGreaterThanOrEqual(1);
  });
});
