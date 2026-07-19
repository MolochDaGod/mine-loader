import { describe, expect, it } from "vitest";
import {
  getRaftTier,
  isRideableWatercraft,
  raftHasModule,
  RAFT_UPGRADE_CHAIN,
  islandTestStarterInventory,
  survivalStarterInventory,
  MODULAR_ISLANDS,
} from "./raftUpgrade";
import { getGridRecipe } from "./gridCraft";

describe("raft upgrade progression", () => {
  it("resolves home and upgraded tiers", () => {
    expect(getRaftTier("home_raft")?.modules).toEqual([]);
    expect(getRaftTier("upgraded_raft")?.modules).toContain("cannon");
    expect(getRaftTier("upgraded_raft")?.modules).toContain("sails");
    expect(getRaftTier("upgraded_raft")?.modules).toContain("chest");
  });

  it("marks watercraft rideable", () => {
    expect(isRideableWatercraft("home_raft")).toBe(true);
    expect(isRideableWatercraft("dock_boat")).toBe(true);
    expect(isRideableWatercraft("upgraded_raft")).toBe(true);
    expect(isRideableWatercraft("palm")).toBe(false);
  });

  it("module flags for mid-tier kits", () => {
    expect(raftHasModule("raft_cannon", "cannon")).toBe(true);
    expect(raftHasModule("raft_sails", "sails")).toBe(true);
    expect(raftHasModule("home_raft", "cannon")).toBe(false);
  });

  it("upgrade chain has 4 steps ending in upgraded_raft", () => {
    expect(RAFT_UPGRADE_CHAIN.length).toBe(4);
    expect(RAFT_UPGRADE_CHAIN.at(-1)?.to).toBe("upgraded_raft");
    for (const step of RAFT_UPGRADE_CHAIN) {
      expect(getGridRecipe(step.recipeId)).toBeTruthy();
    }
  });

  it("island starter kit has harvest tools and combat weapons", () => {
    const kit = islandTestStarterInventory();
    const ids = kit.map((i) => i.id);
    expect(ids).toContain("pickaxe_diamond");
    expect(ids).toContain("axe_diamond");
    expect(ids).toContain("sword_diamond");
    expect(ids).toContain("crossbow");
    expect(ids).toContain("dirt");
    expect(ids).toContain("oak_log");
  });

  it("survival starter kit has MC-like stone tools and torches", () => {
    const kit = survivalStarterInventory();
    const ids = kit.map((i) => i.id);
    expect(ids).toContain("pickaxe_stone");
    expect(ids).toContain("axe_stone");
    expect(ids).toContain("sword_stone");
    expect(ids).toContain("torch");
    expect(ids).toContain("oak_log");
  });

  it("modular islands cover home + practice + reward", () => {
    const roles = new Set(MODULAR_ISLANDS.map((m) => m.role));
    expect(roles.has("home")).toBe(true);
    expect(roles.has("practice")).toBe(true);
    expect(roles.has("reward")).toBe(true);
  });
});
