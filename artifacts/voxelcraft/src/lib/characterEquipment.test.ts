import { describe, it, expect } from "vitest";
import {
  emptyEquipmentSummary,
  normalizeEquipmentSummary,
  summarizeEquipment,
  equipmentKey,
  styleWeaponKey,
  tierTint,
  findBone,
  TIER_TINTS,
  DEFAULT_TIER,
  ARMOR_PIECES,
  COSMETIC_ATTACH,
  type BoneLike,
} from "./characterEquipment";
import type { InventoryItem } from "./gameTypes";

const item = (over: Partial<InventoryItem>): InventoryItem => ({
  id: "x",
  name: "X",
  emoji: "❓",
  count: 1,
  ...over,
});

describe("normalizeEquipmentSummary", () => {
  it("returns empty for garbage input", () => {
    expect(normalizeEquipmentSummary(null)).toEqual(emptyEquipmentSummary());
    expect(normalizeEquipmentSummary(42)).toEqual(emptyEquipmentSummary());
    expect(normalizeEquipmentSummary("hi")).toEqual(emptyEquipmentSummary());
    expect(normalizeEquipmentSummary([])).toEqual(emptyEquipmentSummary());
  });

  it("keeps known tiers and clamps unknown tiers to the default", () => {
    const out = normalizeEquipmentSummary({
      armor: { helmet: "gold", chest: "DIAMOND", legs: "vibranium" },
    });
    expect(out.armor.helmet).toBe("gold");
    expect(out.armor.chest).toBe("diamond");
    expect(out.armor.legs).toBe(DEFAULT_TIER);
    expect(out.armor.boots).toBeUndefined();
  });

  it("drops unknown slots and non-string values", () => {
    const out = normalizeEquipmentSummary({
      armor: { wings: "gold", helmet: 7 },
      cosmetics: { hat: 3, tail: "cape" },
    });
    expect(out).toEqual(emptyEquipmentSummary());
  });

  it("clamps cosmetic model keys to a bounded length", () => {
    const long = "m".repeat(500);
    const out = normalizeEquipmentSummary({ cosmetics: { hat: long, back: "cape" } });
    expect(out.cosmetics.hat!.length).toBeLessThanOrEqual(64);
    expect(out.cosmetics.back).toBe("cape");
  });
});

describe("summarizeEquipment", () => {
  it("maps armor tiers and cosmetic models into a summary", () => {
    const out = summarizeEquipment(
      {
        helmet: item({ id: "iron_helmet", kind: "armor", tier: "iron" }),
        boots: item({ id: "gold_boots", kind: "armor", tier: "Gold" }),
      },
      { hat: item({ id: "pirate_hat", kind: "cosmetic", model: "pirate_hat" }) },
    );
    expect(out.armor).toEqual({ helmet: "iron", boots: "gold" });
    expect(out.cosmetics).toEqual({ hat: "pirate_hat" });
  });

  it("defaults missing tier and tolerates undefined inputs", () => {
    expect(summarizeEquipment(undefined, undefined)).toEqual(emptyEquipmentSummary());
    const out = summarizeEquipment({ chest: item({ id: "c", kind: "armor" }) }, {});
    expect(out.armor.chest).toBe(DEFAULT_TIER);
  });

  it("skips cosmetics without a model key", () => {
    const out = summarizeEquipment({}, { back: item({ id: "cape" }) });
    expect(out.cosmetics.back).toBeUndefined();
  });
});

describe("equipmentKey", () => {
  it("is stable for equal state and differs when anything changes", () => {
    const eq = { armor: { helmet: "iron" }, cosmetics: { hat: "pirate_hat" } };
    expect(equipmentKey(eq, "sword")).toBe(equipmentKey({ ...eq }, "sword"));
    expect(equipmentKey(eq, "sword")).not.toBe(equipmentKey(eq, "axe"));
    expect(equipmentKey(eq, "sword")).not.toBe(
      equipmentKey({ ...eq, armor: { helmet: "gold" } }, "sword"),
    );
    expect(equipmentKey(eq, "sword")).not.toBe(
      equipmentKey({ ...eq, cosmetics: {} }, "sword"),
    );
  });

  it("handles null/garbage without throwing", () => {
    expect(equipmentKey(null, null)).toBe("h:");
    expect(equipmentKey(undefined, "pick")).toBe("h:pick");
    expect(equipmentKey({ armor: 5, cosmetics: "x" }, null)).toBe("h:");
  });
});

describe("styleWeaponKey", () => {
  it("maps styles to catalog weapon keys", () => {
    expect(styleWeaponKey("sword")).toBe("knight_sword");
    expect(styleWeaponKey("magic")).toBe("runed_staff");
    expect(styleWeaponKey("unarmed")).toBeNull();
  });
});

describe("tierTint", () => {
  it("resolves known tiers and falls back to the default", () => {
    expect(tierTint("gold")).toBe(TIER_TINTS.gold);
    expect(tierTint("mystery")).toBe(TIER_TINTS[DEFAULT_TIER]);
    expect(tierTint(undefined)).toBe(TIER_TINTS[DEFAULT_TIER]);
  });
});

describe("findBone", () => {
  const rig: BoneLike = {
    name: "Armature",
    children: [
      {
        name: "mixamorigHips",
        children: [
          { name: "mixamorigRightHand", children: [] },
          {
            name: "mixamorigSpine2",
            children: [{ name: "mixamorigHead", children: [] }],
          },
        ],
      },
    ],
  };

  it("finds bones depth-first by candidate names", () => {
    expect(findBone(rig, "handR")?.name).toBe("mixamorigRightHand");
    expect(findBone(rig, "head")?.name).toBe("mixamorigHead");
    expect(findBone(rig, "chest")?.name).toBe("mixamorigSpine2");
  });

  it("accepts alternate Mixamo naming flavors", () => {
    const alt: BoneLike = {
      name: "root",
      children: [{ name: "mixamorig:RightHand", children: [] }],
    };
    expect(findBone(alt, "handR")?.name).toBe("mixamorig:RightHand");
  });

  it("returns null on skeleton-less rigs", () => {
    expect(findBone({ name: "static", children: [] }, "handR")).toBeNull();
    expect(findBone(rig, "footL")).toBeNull();
  });
});

describe("attachment specs", () => {
  it("covers every armor slot with at least one piece", () => {
    for (const pieces of Object.values(ARMOR_PIECES)) {
      expect(pieces.length).toBeGreaterThan(0);
    }
  });

  it("covers every cosmetic slot with positive scale", () => {
    for (const spec of Object.values(COSMETIC_ATTACH)) {
      expect(spec.scale).toBeGreaterThan(0);
    }
  });
});
