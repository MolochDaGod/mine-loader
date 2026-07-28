import { describe, it, expect } from "vitest";
import {
  QUERY_FILTER_FLAGS,
  SCENE_QUERY_KINDS,
  SCENE_QUERY_PRESETS,
  SCENE_QUERY_RULES,
  SCENE_QUERY_USE,
  expandQueryFilter,
  rayPointAt,
  sceneQueryFromRole,
} from "./sceneQueryPresets";

describe("sceneQueryPresets (Rapier scene_queries guide)", () => {
  it("maps all official query kinds", () => {
    expect(SCENE_QUERY_KINDS.castRay).toBeDefined();
    expect(SCENE_QUERY_KINDS.castShape).toBeDefined();
    expect(SCENE_QUERY_KINDS.projectPoint).toBeDefined();
    expect(SCENE_QUERY_KINDS.intersectionsWithShape).toBeDefined();
    expect(SCENE_QUERY_KINDS.collidersWithAabb).toBeDefined();
  });

  it("QueryFilterFlags match Rapier numeric values", () => {
    expect(QUERY_FILTER_FLAGS.EXCLUDE_FIXED).toBe(1);
    expect(QUERY_FILTER_FLAGS.EXCLUDE_DYNAMIC).toBe(4);
    expect(QUERY_FILTER_FLAGS.EXCLUDE_SENSORS).toBe(8);
    expect(QUERY_FILTER_FLAGS.ONLY_DYNAMIC).toBe(3);
    expect(QUERY_FILTER_FLAGS.ONLY_FIXED).toBe(6);
  });

  it("ground probe excludes sensors and dynamics", () => {
    const g = SCENE_QUERY_PRESETS.ground_probe;
    expect(g.flags & QUERY_FILTER_FLAGS.EXCLUDE_SENSORS).toBeTruthy();
    expect(g.flags & QUERY_FILTER_FLAGS.EXCLUDE_DYNAMIC).toBeTruthy();
    expect(g.solid).toBe(true);
  });

  it("loot_zone excludes solids (sensors only)", () => {
    expect(
      SCENE_QUERY_PRESETS.loot_zone.flags & QUERY_FILTER_FLAGS.EXCLUDE_SOLIDS,
    ).toBeTruthy();
  });

  it("aim_bullet excludes sensors and has long range", () => {
    expect(
      SCENE_QUERY_PRESETS.aim_bullet.flags & QUERY_FILTER_FLAGS.EXCLUDE_SENSORS,
    ).toBeTruthy();
    expect(SCENE_QUERY_PRESETS.aim_bullet.defaultMaxToi).toBeGreaterThan(50);
  });

  it("sceneQueryFromRole merges overrides", () => {
    const q = sceneQueryFromRole("aim_bullet", { maxToi: 10, solid: false });
    expect(q.maxToi).toBe(10);
    expect(q.solid).toBe(false);
    expect(q.filter.flags).toBe(SCENE_QUERY_PRESETS.aim_bullet.flags);
  });

  it("expandQueryFilter omits empty flags/groups", () => {
    const [f, g] = expandQueryFilter({ flags: 0, groups: null });
    expect(f).toBeUndefined();
    expect(g).toBeUndefined();
    const [f2, g2] = expandQueryFilter({ flags: 4, groups: 0x00010001 });
    expect(f2).toBe(4);
    expect(g2).toBe(0x00010001);
  });

  it("rayPointAt is origin + dir * toi", () => {
    expect(rayPointAt({ x: 1, y: 2, z: 3 }, { x: 0, y: 1, z: 0 }, 4)).toEqual({
      x: 1,
      y: 6,
      z: 3,
    });
  });

  it("maps fleet use cases", () => {
    expect(SCENE_QUERY_USE.hitscan).toBe("aim_bullet");
    expect(SCENE_QUERY_USE.ground).toBe("ground_probe");
    expect(SCENE_QUERY_USE.aoe).toBe("aoe_damage");
  });

  it("exports rules from official guide", () => {
    expect(SCENE_QUERY_RULES.some((r) => /solid/i.test(r))).toBe(true);
    expect(SCENE_QUERY_RULES.some((r) => /maxToi/i.test(r))).toBe(true);
    expect(SCENE_QUERY_RULES.some((r) => /exclude/i.test(r))).toBe(true);
    expect(SCENE_QUERY_RULES.some((r) => /castShape/i.test(r))).toBe(true);
  });
});
