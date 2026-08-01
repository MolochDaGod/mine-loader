import { describe, it, expect } from "vitest";
import {
  RIGID_BODY_PRESETS,
  RIGID_BODY_RULES,
  RIGID_BODY_USE,
} from "./rigidBodyPresets";

describe("rigidBodyPresets (Rapier rigid_bodies guide)", () => {
  it("has all four Rapier types represented", () => {
    const types = new Set(Object.values(RIGID_BODY_PRESETS).map((p) => p.rapierType));
    expect(types.has("fixed")).toBe(true);
    expect(types.has("dynamic")).toBe(true);
    expect(types.has("kinematicPositionBased")).toBe(true);
    expect(types.has("kinematicVelocityBased")).toBe(true);
  });

  it("dynamic roles have non-zero density (mass for forces/gravity)", () => {
    expect(RIGID_BODY_PRESETS.dynamic_prop.density).toBeGreaterThan(0);
    expect(RIGID_BODY_PRESETS.dynamic_projectile.density).toBeGreaterThan(0);
  });

  it("enables CCD only on fast projectiles", () => {
    expect(RIGID_BODY_PRESETS.dynamic_projectile.ccd).toBe(true);
    expect(RIGID_BODY_PRESETS.dynamic_prop.ccd).toBe(false);
    expect(RIGID_BODY_PRESETS.fixed_static.ccd).toBe(false);
  });

  it("player is kinematic position-based with zero friction", () => {
    const p = RIGID_BODY_PRESETS.kinematic_player;
    expect(p.rapierType).toBe("kinematicPositionBased");
    expect(p.friction).toBe(0);
    expect(p.gravityScale).toBe(0);
  });

  it("maps fleet use cases", () => {
    expect(RIGID_BODY_USE.player).toBe("kinematic_player");
    expect(RIGID_BODY_USE.ground).toBe("fixed_static");
    expect(RIGID_BODY_USE.crate).toBe("dynamic_prop");
  });

  it("exports rules checklist", () => {
    expect(RIGID_BODY_RULES.some((r) => /teleport/i.test(r))).toBe(true);
    expect(RIGID_BODY_RULES.some((r) => /setNextKinematic/i.test(r))).toBe(true);
  });
});
