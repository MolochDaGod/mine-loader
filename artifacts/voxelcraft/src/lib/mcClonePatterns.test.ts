import { describe, it, expect } from "vitest";
import {
  MC_CLONE_BLOCKS,
  MC_CLONE_RESOURCES,
  MC_FP_VIEW,
  GUN_FP_VIEW,
  resolveGunViewmodel,
  MC_PRODUCTION_CHECKLIST,
  mcBlockById,
  mcBlockByName,
  mcStyleDropsForTerrain,
  mcStarterHotbarIds,
  MC_SMELT_RECIPES,
} from "./mcClonePatterns";

describe("mcClonePatterns", () => {
  it("maps all clone block ids uniquely", () => {
    const ids = MC_CLONE_BLOCKS.map((b) => b.cloneId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(mcBlockById(0)?.cloneName).toBe("empty");
    expect(mcBlockByName("coal_ore")?.materialId).toBe("coal");
    expect(mcBlockByName("iron_ore")?.materialId).toBe("raw_iron");
  });

  it("lists stone/coal/iron as resources", () => {
    const names = MC_CLONE_RESOURCES.map((r) => r.cloneName);
    expect(names).toContain("stone");
    expect(names).toContain("coal_ore");
    expect(names).toContain("iron_ore");
  });

  it("has production FPS config (FOV + reach + viewmodel)", () => {
    expect(MC_FP_VIEW.fov).toBeGreaterThanOrEqual(70);
    expect(MC_FP_VIEW.blockReach).toBeGreaterThanOrEqual(3);
    expect(MC_FP_VIEW.restPosition.z).toBeLessThan(0);
    expect(MC_FP_VIEW.heightM).toBeCloseTo(1.8, 2);
  });

  it("maps guns to FP viewmodel keys; unknown stays null", () => {
    expect(resolveGunViewmodel("seeker_gun")).toBe("fp_rifle");
    expect(resolveGunViewmodel("pistol")).toBe("fp_pistol");
    expect(resolveGunViewmodel("sword")).toBeNull();
    expect(GUN_FP_VIEW.heightM).toBeCloseTo(1.8, 2);
  });

  it("drops coal/iron hints from stone terrain", () => {
    const d = mcStyleDropsForTerrain("stone");
    expect(d.some((x) => x.id === "coal")).toBe(true);
    expect(d.some((x) => x.id === "raw_iron")).toBe(true);
  });

  it("starter hotbar is 9 slots with dig tools", () => {
    const hb = mcStarterHotbarIds();
    expect(hb).toHaveLength(9);
    expect(hb[0]).toMatch(/pickaxe/);
  });

  it("smelt recipes produce iron_ingot", () => {
    expect(MC_SMELT_RECIPES.some((r) => r.output === "iron_ingot")).toBe(true);
  });

  it("production checklist covers craft + codex", () => {
    expect(MC_PRODUCTION_CHECKLIST.some((s) => /craft/i.test(s))).toBe(true);
    expect(MC_PRODUCTION_CHECKLIST.some((s) => /Codex/i.test(s))).toBe(true);
  });
});
