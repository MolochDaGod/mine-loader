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
  blockMineHits,
  BLOCK_DROPS,
  MATERIALS,
  COSMETIC_ITEMS,
  COSMETIC_RARITY_WEIGHT,
  rollCosmetic,
} from "./items";
import { BLOCK_META_LIST, blockMeta } from "./blockCatalogMeta";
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
    // soft terrain now drops re-placeable dirt (shovel harvest loop)
    expect(rollBlockDrops("dirt").map((d) => d.id)).toEqual(["dirt"]);
    expect(rollBlockDrops("grass").map((d) => d.id)).toEqual(["dirt"]);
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

describe("rollBlockDrops (catalog blocks)", () => {
  const sample = BLOCK_META_LIST[0];

  it("has a catalog to test against", () => {
    expect(BLOCK_META_LIST.length).toBe(250);
    expect(sample).toBeDefined();
  });

  it("returns [] for an unknown cat: id", () => {
    expect(rollBlockDrops("cat:__does_not_exist__")).toEqual([]);
  });

  it("self-drops the catalog block on a lucky roll (rng=0 passes every chance)", () => {
    const meta = blockMeta(`cat:${sample.id}`)!;
    expect(meta).toBeDefined();
    const ids = rollBlockDrops(`cat:${sample.id}`, () => 0).map((s) => s.id);
    // Every authored drop fires when rng()=0 (< every chance), and the block's
    // own self-drop is guaranteed, so it must appear in the output.
    const selfDrop = meta.resources.drops.find((d) => d.item === `cat:${sample.id}`);
    expect(selfDrop).toBeDefined();
    expect(ids).toContain(`cat:${sample.id}`);
  });

  it("drops nothing extra when every chance gate fails (rng≈1)", () => {
    // rng()=0.999 fails any chance<1 gate; only guaranteed (chance 1) drops survive.
    const meta = blockMeta(`cat:${sample.id}`)!;
    const guaranteed = meta.resources.drops.filter((d) => d.chance >= 1).length;
    const drops = rollBlockDrops(`cat:${sample.id}`, () => 0.999);
    expect(drops.length).toBe(guaranteed);
  });

  it("every catalog drop has a sane chance/min/max", () => {
    for (const meta of BLOCK_META_LIST) {
      for (const d of meta.resources.drops) {
        expect(d.chance, `${meta.id} drop ${d.item}`).toBeGreaterThan(0);
        expect(d.chance).toBeLessThanOrEqual(1);
        expect(d.min).toBeGreaterThanOrEqual(0);
        expect(d.max).toBeGreaterThanOrEqual(d.min);
      }
    }
  });
});

describe("blockMineHits", () => {
  it("is 1 for terrain / blocks without metadata", () => {
    expect(blockMineHits("dirt")).toBe(1);
    expect(blockMineHits("stone")).toBe(1);
    expect(blockMineHits("cat:__does_not_exist__")).toBe(1);
  });

  it("scales 1..4 with authored hardness for every catalog block", () => {
    for (const meta of BLOCK_META_LIST) {
      const hits = blockMineHits(`cat:${meta.id}`);
      expect(hits, `${meta.id}`).toBeGreaterThanOrEqual(1);
      expect(hits).toBeLessThanOrEqual(4);
      expect(hits).toBe(
        Math.min(4, Math.max(1, Math.round(meta.stats.hardness / 2))),
      );
    }
  });
});

describe("rollCosmetic", () => {
  it("every cosmetic carries a rarity with a positive weight", () => {
    for (const c of COSMETIC_ITEMS) {
      expect(c.rarity, c.id).toBeTruthy();
      expect(COSMETIC_RARITY_WEIGHT[c.rarity!]).toBeGreaterThan(0);
    }
  });

  it("spans multiple rarity tiers (some notably rarer than others)", () => {
    const tiers = new Set(COSMETIC_ITEMS.map((c) => c.rarity));
    expect(tiers.size).toBeGreaterThanOrEqual(3);
  });

  it("returns a copy, never a shared reference", () => {
    const a = rollCosmetic(() => 0);
    const b = rollCosmetic(() => 0);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
  });

  it("maps the random range onto items proportionally to weight", () => {
    // rand -> 0 always lands on the first item; rand -> just under 1 lands
    // on the last (the epic crown, with the smallest slice).
    expect(rollCosmetic(() => 0).id).toBe(COSMETIC_ITEMS[0].id);
    expect(rollCosmetic(() => 0.999999).id).toBe(
      COSMETIC_ITEMS[COSMETIC_ITEMS.length - 1].id,
    );
    // over many draws, commons outnumber epics roughly by weight ratio
    let common = 0;
    let epic = 0;
    for (let i = 0; i < 4000; i++) {
      const r = rollCosmetic();
      if (r.rarity === "common") common++;
      if (r.rarity === "epic") epic++;
    }
    expect(common).toBeGreaterThan(epic * 3);
  });
});
