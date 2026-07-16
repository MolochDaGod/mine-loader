import { describe, expect, it } from "vitest";
import { findModelDef } from "@workspace/asset-catalog";
import type { InventoryItem } from "./gameTypes";
import {
  EMPTY_HELD,
  resolveHeldItem,
  SMART_CONSUME,
  SMART_HELD_MODEL,
  SMART_THROW,
} from "./heldItemState";

const item = (over: Partial<InventoryItem> & { id: string }): InventoryItem => ({
  name: over.id,
  emoji: "❔",
  count: 1,
  ...over,
});

describe("resolveHeldItem — the held-item state manager", () => {
  it("empty slots and zero-count stacks resolve to the bare fist", () => {
    expect(resolveHeldItem(undefined)).toEqual(EMPTY_HELD);
    expect(resolveHeldItem(null)).toEqual(EMPTY_HELD);
    expect(resolveHeldItem(item({ id: "apple", count: 0 }))).toEqual(EMPTY_HELD);
  });

  it("weapons/tools with a model resolve to melee with their damage", () => {
    const s = resolveHeldItem(
      item({ id: "sword_diamond", model: "sword_diamond", damage: 20 }),
    );
    expect(s.behavior).toBe("melee");
    expect(s.modelKey).toBe("sword_diamond");
    expect(s.damage).toBe(20);
    expect(s.consume).toBeNull();
    expect(s.throwSpec).toBeNull();
  });

  it("ranged weapons keep their ammo pool", () => {
    const xbow = resolveHeldItem(
      item({ id: "crossbow", model: "crossbow", ranged: true, damage: 14 }),
    );
    expect(xbow.behavior).toBe("ranged");
    expect(xbow.ammo).toBe("bolt");
    const bow = resolveHeldItem(
      item({ id: "longbow", model: "longbow", ranged: true, ammo: "arrow", damage: 18 }),
    );
    expect(bow.behavior).toBe("ranged");
    expect(bow.ammo).toBe("arrow");
  });

  it("magic weapons unlock the spell bar (behavior magic)", () => {
    const s = resolveHeldItem(
      item({ id: "runed_staff", model: "runed_staff", magic: true, damage: 22 }),
    );
    expect(s.behavior).toBe("magic");
    expect(s.magic).toBe(true);
  });

  it("trap items resolve to trap placement", () => {
    const s = resolveHeldItem(
      item({
        id: "trap_bomb",
        trap: { type: "bomb", damage: 40, radius: 3.5, explode: true },
      }),
    );
    expect(s.behavior).toBe("trap");
    expect(s.trap?.type).toBe("bomb");
  });

  it("food and potions smart-mesh into the hand and resolve to consume", () => {
    for (const [id, spec] of Object.entries(SMART_CONSUME)) {
      const s = resolveHeldItem(item({ id }));
      expect(s.behavior).toBe("consume");
      expect(s.consume).toEqual(spec);
      expect(s.modelKey).toBe(SMART_HELD_MODEL[id]);
    }
  });

  it("throwables resolve to throw with their spec", () => {
    const s = resolveHeldItem(item({ id: "bomb", count: 3 }));
    expect(s.behavior).toBe("throw");
    expect(s.throwSpec).toEqual(SMART_THROW.bomb);
    expect(s.count).toBe(3);
    // the bomb holds the onboarded TNT crate model
    expect(s.modelKey).toBe("tnt");
  });

  it("inert non-block materials stay bare-fist", () => {
    const s = resolveHeldItem(item({ id: "iron_ingot" }));
    expect(s.behavior).toBe("none");
    expect(s.modelKey).toBeNull();
    expect(s.placeType).toBeNull();
  });

  it("hotbar blocks resolve to place with engine cell types", () => {
    expect(resolveHeldItem(item({ id: "grass_block", count: 64 })).behavior).toBe(
      "place",
    );
    expect(resolveHeldItem(item({ id: "grass_block" })).placeType).toBe("grass");
    expect(resolveHeldItem(item({ id: "dirt", count: 8 })).placeType).toBe("dirt");
    expect(resolveHeldItem(item({ id: "stone" })).placeType).toBe("stone");
    expect(resolveHeldItem(item({ id: "oak_log" })).placeType).toBe("log");
    expect(resolveHeldItem(item({ id: "cat:iron-vein" })).placeType).toBe(
      "cat:iron-vein",
    );
  });

  it("every smart-mesh model key exists in the asset catalog", () => {
    for (const key of Object.values(SMART_HELD_MODEL)) {
      expect(findModelDef(key), `missing catalog model: ${key}`).toBeTruthy();
    }
  });

  it("trap wins over throw/consume; throw wins over consume", () => {
    // a hypothetical item carrying multiple markers must resolve deterministically
    const s = resolveHeldItem(
      item({
        id: "bomb",
        trap: { type: "bomb", damage: 40, radius: 3.5, explode: true },
      }),
    );
    expect(s.behavior).toBe("trap");
  });
});
