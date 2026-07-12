import { describe, it, expect } from "vitest";
import {
  DEFAULT_MOVEMENT,
  defaultFoeDef,
  defaultMissionDef,
  defaultMovementPreset,
  normalizeCustom,
  normalizeFoeDef,
  normalizeMissionDef,
  normalizeMovementPreset,
  resolveFoeStats,
  resolveMovement,
  type CustomContent,
} from "./customContent";

describe("normalizeFoeDef", () => {
  it("rejects garbage and defs without ids", () => {
    expect(normalizeFoeDef(null)).toBeNull();
    expect(normalizeFoeDef("x")).toBeNull();
    expect(normalizeFoeDef({})).toBeNull();
    expect(normalizeFoeDef({ id: "" })).toBeNull();
  });

  it("clamps hostile stats into safe ranges", () => {
    const f = normalizeFoeDef({
      id: "f1",
      boss: true,
      hp: 999999,
      speed: -50,
      dmg: NaN,
      reach: 1000,
      aggro: 0,
      windup: 0,
      stages: 99,
      aoeRadius: 500,
      loot: Array.from({ length: 50 }, (_, i) => ({
        id: `it${i}`,
        count: 100000,
      })),
    })!;
    expect(f.hp).toBe(5000);
    expect(f.speed).toBe(0.5);
    expect(f.dmg).toBe(5); // NaN → boss default
    expect(f.reach).toBe(10);
    expect(f.aggro).toBe(2);
    expect(f.windup).toBe(0.2);
    expect(f.stages).toBe(3);
    expect(f.aoeRadius).toBe(20);
    expect(f.loot.length).toBe(8); // capped
    expect(f.loot[0].count).toBe(999);
  });

  it("forces non-boss foes to single stage with no AOE", () => {
    const f = normalizeFoeDef({ id: "f2", boss: false, stages: 3, aoeRadius: 9 })!;
    expect(f.stages).toBe(1);
    expect(f.aoeRadius).toBe(0);
  });

  it("round-trips a default def unchanged", () => {
    const d = defaultFoeDef("boss1", true);
    expect(normalizeFoeDef(d)).toEqual(d);
  });
});

describe("normalizeMissionDef", () => {
  it("defaults a bad objective to kill-any", () => {
    const m = normalizeMissionDef({ id: "m1", objective: { type: "wat" } })!;
    expect(m.objective).toEqual({ type: "kill", target: "any", count: 1 });
  });

  it("keeps collect and reach objectives with clamped numbers", () => {
    const c = normalizeMissionDef({
      id: "m2",
      objective: { type: "collect", itemId: "wood", count: 5000 },
    })!;
    expect(c.objective).toEqual({
      type: "collect",
      itemId: "wood",
      itemName: "wood",
      count: 999,
    });
    const r = normalizeMissionDef({
      id: "m3",
      objective: { type: "reach", x: 99999, y: 0, z: -99999, radius: 0 },
    })!;
    expect(r.objective).toEqual({
      type: "reach",
      x: 4096,
      y: 0,
      z: -4096,
      radius: 1,
    });
  });

  it("round-trips a default mission", () => {
    const m = defaultMissionDef("m1");
    expect(normalizeMissionDef(m)).toEqual(m);
  });
});

describe("normalizeCustom", () => {
  it("returns null for empty/absent content", () => {
    expect(normalizeCustom(undefined)).toBeNull();
    expect(normalizeCustom(null)).toBeNull();
    expect(normalizeCustom({})).toBeNull();
    expect(normalizeCustom({ foes: [], missions: [], movement: [] })).toBeNull();
  });

  it("dedupes ids and drops a dangling activeMovementId", () => {
    const c = normalizeCustom({
      foes: [defaultFoeDef("a"), defaultFoeDef("a"), defaultFoeDef("b")],
      movement: [defaultMovementPreset("p1")],
      activeMovementId: "nope",
    })!;
    expect(c.foes.map((f) => f.id)).toEqual(["a", "b"]);
    expect(c.activeMovementId).toBeNull();
  });

  it("keeps a valid activeMovementId", () => {
    const c = normalizeCustom({
      movement: [defaultMovementPreset("p1")],
      activeMovementId: "p1",
    })!;
    expect(c.activeMovementId).toBe("p1");
  });

  it("caps list lengths", () => {
    const c = normalizeCustom({
      foes: Array.from({ length: 100 }, (_, i) => defaultFoeDef(`f${i}`)),
    })!;
    expect(c.foes.length).toBe(32);
  });
});

describe("resolveMovement", () => {
  it("returns engine defaults when nothing is active", () => {
    expect(resolveMovement(null)).toEqual({ ...DEFAULT_MOVEMENT });
    const c: CustomContent = {
      foes: [],
      missions: [],
      movement: [defaultMovementPreset("p1")],
      activeMovementId: null,
    };
    expect(resolveMovement(c)).toEqual({ ...DEFAULT_MOVEMENT });
  });

  it("applies + re-clamps the active preset", () => {
    const p = { ...defaultMovementPreset("p1"), walkSpeed: 500, gravity: 1 };
    const c: CustomContent = {
      foes: [],
      missions: [],
      movement: [p],
      activeMovementId: "p1",
    };
    const m = resolveMovement(c);
    expect(m.walkSpeed).toBe(20);
    expect(m.gravity).toBe(4);
    expect(m.sprintSpeed).toBe(DEFAULT_MOVEMENT.sprintSpeed);
  });
});

describe("resolveFoeStats", () => {
  it("resolves a boss def with staging + loot", () => {
    const d = defaultFoeDef("b1", true);
    d.loot = [{ id: "gem", name: "Gem", emoji: "💎", count: 2 }];
    const s = resolveFoeStats(d);
    expect(s.isBoss).toBe(true);
    expect(s.maxStage).toBe(3);
    expect(s.hp).toBe(320);
    expect(s.loot).toEqual(d.loot);
  });

  it("re-clamps mutated values at the point of use", () => {
    const d = defaultFoeDef("f1");
    d.hp = -5;
    d.speed = 9001;
    const s = resolveFoeStats(d);
    expect(s.hp).toBe(5);
    expect(s.speed).toBe(12);
    expect(s.maxStage).toBe(1);
  });

  it("movement preset normalizer rejects id-less blobs", () => {
    expect(normalizeMovementPreset({ name: "x" })).toBeNull();
  });
});
