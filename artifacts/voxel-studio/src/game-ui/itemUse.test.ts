import { describe, it, expect } from "vitest";
import { genrePreset } from "./presets";
import { applyGameUiOps } from "./operations";
import { inventoryCount } from "./crafting";
import { consumableEffect, isUsable, useItemPlan } from "./itemUse";
import type { GameUiState, ItemDef } from "./types";

const def = (state: GameUiState, id: string): ItemDef => {
  const d = state.items.find((i) => i.id === id);
  if (!d) throw new Error(`missing item ${id}`);
  return d;
};

/** Index of the first inventory slot holding `itemId`. */
function slotOf(state: GameUiState, itemId: string): number {
  const i = state.inventory.findIndex((s) => s.itemId === itemId);
  if (i < 0) throw new Error(`item ${itemId} not in inventory`);
  return i;
}

function setResource(state: GameUiState, key: string, value: number): GameUiState {
  const next = structuredClone(state);
  const r = next.resources.find((x) => x.key === key);
  if (!r) throw new Error(`missing resource ${key}`);
  r.value = value;
  return next;
}

describe("item use — consumables", () => {
  it("restores a resource: applies a clamped setResource op and consumes one", () => {
    let state = genrePreset("survival");
    state = setResource(state, "hunger", 50); // berries restore 20 -> 70
    const idx = slotOf(state, "berries");
    const before = inventoryCount(state, "berries");

    const plan = useItemPlan(state, idx);
    expect(plan).not.toBeNull();
    expect(plan!.heal).toBe(0);

    const { state: after } = applyGameUiOps(state, plan!.ops);
    expect(after.resources.find((r) => r.key === "hunger")!.value).toBe(70);
    expect(inventoryCount(after, "berries")).toBe(before - 1);
  });

  it("clamps resource restore at the bar maximum", () => {
    let state = genrePreset("survival");
    state = setResource(state, "hunger", 95); // berries +20 would overflow 100
    const idx = slotOf(state, "berries");

    const plan = useItemPlan(state, idx)!;
    const { state: after } = applyGameUiOps(state, plan.ops);
    expect(after.resources.find((r) => r.key === "hunger")!.value).toBe(100);
  });

  it("heals: surfaces heal amount for the engine bridge and consumes one", () => {
    const state = genrePreset("rpg");
    const idx = slotOf(state, "health_potion");
    const before = inventoryCount(state, "health_potion");

    const plan = useItemPlan(state, idx)!;
    expect(plan.heal).toBe(50); // health is engine-owned, not a setResource op
    expect(plan.ops.some((o) => o.op === "setResource")).toBe(false);

    const { state: after } = applyGameUiOps(state, plan.ops);
    expect(inventoryCount(after, "health_potion")).toBe(before - 1);
  });

  it("treats equippable gear and raw materials as not usable", () => {
    const survival = genrePreset("survival");
    // wood is a raw crafting material with no stats/triggers.
    expect(isUsable(survival, def(survival, "wood"))).toBe(false);
    expect(useItemPlan(survival, slotOf(survival, "wood"))).toBeNull();

    const rpg = genrePreset("rpg");
    expect(consumableEffect(rpg, def(rpg, "iron_sword"))).toBeNull(); // equippable
    expect(isUsable(rpg, def(rpg, "iron_sword"))).toBe(false);
  });

  it("a stale double-use can't heal or fire an effect without spending the item", () => {
    // Mirrors useGameUi.useItem's transactional reducer: the plan is built from
    // the LATEST state inside the updater, so the second use of a single-stack
    // item yields a null plan (no heal/VFX bridge) instead of a free heal.
    let state = genrePreset("rpg");
    // Reduce the potion stack to exactly one.
    state = (() => {
      const next = structuredClone(state);
      const cell = next.inventory.find((s) => s.itemId === "health_potion")!;
      cell.qty = 1;
      return next;
    })();
    const idx = slotOf(state, "health_potion");

    const reduce = (s: GameUiState) => {
      const plan = useItemPlan(s, idx);
      return plan ? { state: applyGameUiOps(s, plan.ops).state, plan } : { state: s, plan };
    };

    const a = reduce(state);
    const b = reduce(a.state);

    expect(a.plan).not.toBeNull(); // first use heals
    expect(b.plan).toBeNull(); // second use is a no-op — no heal, no VFX
    expect(inventoryCount(b.state, "health_potion")).toBe(0);
  });

  it("a VFX-only consumable (onUse trigger, no stat) is usable and consumed", () => {
    const state = genrePreset("magic");
    const fire = def(state, "fire_scroll");
    expect(isUsable(state, fire)).toBe(true);
    expect(consumableEffect(state, fire)).toEqual({ heal: 0, resources: [] });

    const idx = slotOf(state, "fire_scroll");
    const before = inventoryCount(state, "fire_scroll");
    const plan = useItemPlan(state, idx)!;
    const { state: after } = applyGameUiOps(state, plan.ops);
    expect(inventoryCount(after, "fire_scroll")).toBe(before - 1);
  });
});
