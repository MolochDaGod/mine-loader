import { describe, expect, it } from "vitest";
import type { InventoryItem } from "./gameTypes";
import {
  combatBarSlots,
  consumableSlots,
  goldAmount,
  harvestToolRack,
  isHarvestTool,
  professionLevels,
} from "./harvestLoadout";

const item = (
  over: Partial<InventoryItem> & { id: string },
): InventoryItem => ({
  name: over.id,
  emoji: "x",
  count: 1,
  ...over,
});

describe("harvestLoadout", () => {
  it("detects harvest tools", () => {
    expect(isHarvestTool(item({ id: "pickaxe_iron", kind: "tool" }))).toBe(
      true,
    );
    expect(isHarvestTool(item({ id: "sword_iron", kind: "weapon" }))).toBe(
      false,
    );
    expect(isHarvestTool(item({ id: "farm_scythe", model: "farm_scythe" }))).toBe(
      true,
    );
  });

  it("builds a 6-slot tool rack", () => {
    const inv = [
      item({ id: "pickaxe_stone", kind: "tool" }),
      item({ id: "axe_wood", kind: "tool" }),
      item({ id: "apple", kind: "food" }),
    ];
    const rack = harvestToolRack(inv);
    expect(rack).toHaveLength(6);
    expect(rack[0]!.id).toBe("pickaxe_stone");
    expect(rack[1]!.id).toBe("axe_wood");
  });

  it("counts gold currency or ingots", () => {
    expect(goldAmount([item({ id: "gold", count: 40 })])).toBe(40);
    expect(goldAmount([item({ id: "gold_ingot", count: 3 })])).toBe(3);
  });

  it("fills consumable and combat slots", () => {
    const inv = [
      item({ id: "health_potion" }),
      item({ id: "sword_wood", kind: "weapon" }),
      ...Array.from({ length: 8 }, (_, i) =>
        item({ id: `block_${i}`, kind: "block" }),
      ),
    ];
    expect(consumableSlots(inv, 3)).toHaveLength(3);
    expect(combatBarSlots(inv)).toHaveLength(12);
  });

  it("derives profession levels", () => {
    const p = professionLevels(10);
    expect(p.mining).toBe(10);
    expect(p.farming).toBeLessThanOrEqual(10);
  });
});
