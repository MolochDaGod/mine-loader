import { describe, it, expect } from "vitest";
import {
  seekVelocity,
  chargeProgress,
  chargeOrbRadius,
  isPushBlocked,
  boostJumpPower,
  canDoubleJump,
  SEEKER_HOMING,
  SPLINE_HOMING,
  BEAM_CHARGE_DUR,
  CHARGE_ORB_MIN,
  BEAM_RADIUS,
  beamColorForCharacter,
} from "./gunCombat";
import {
  makeBlockDrops,
  stepBlockDrops,
  withinAbsorbRange,
} from "./blockItemDrops";
import { resolveClipName, clipCandidates } from "./animRetarget";

describe("seeker homing", () => {
  it("is stronger than spline baseline", () => {
    expect(SEEKER_HOMING).toBeGreaterThan(SPLINE_HOMING);
  });

  it("steers toward the target", () => {
    const v = seekVelocity(0, 0, 0, 10, 0, 0, 0, 0, 10, 0.05, SEEKER_HOMING, 28);
    expect(v.vz).toBeGreaterThan(0);
    expect(Math.hypot(v.vx, v.vy, v.vz)).toBeLessThanOrEqual(28.01);
  });
});

describe("beam charge", () => {
  it("ramps 0→1 over 1 second", () => {
    expect(chargeProgress(0)).toBe(0);
    expect(chargeProgress(BEAM_CHARGE_DUR / 2)).toBeCloseTo(0.5);
    expect(chargeProgress(BEAM_CHARGE_DUR)).toBe(1);
    expect(chargeProgress(2)).toBe(1);
  });

  it("grows orb from tiny to beam radius", () => {
    expect(chargeOrbRadius(0)).toBeCloseTo(CHARGE_ORB_MIN);
    expect(chargeOrbRadius(1)).toBeCloseTo(BEAM_RADIUS);
  });
});

describe("push block gate", () => {
  it("blocks push when target is blocking or iframed", () => {
    expect(isPushBlocked({ targetBlocking: true })).toBe(true);
    expect(isPushBlocked({ targetIFrames: true })).toBe(true);
    expect(isPushBlocked({})).toBe(false);
  });
});

describe("jump + double jump", () => {
  it("boosts jump power for +0.5m apex", () => {
    const g = 25;
    const base = 8.5;
    const boosted = boostJumpPower(base, g, 0.5);
    const h0 = (base * base) / (2 * g);
    const h1 = (boosted * boosted) / (2 * g);
    expect(h1 - h0).toBeCloseTo(0.5, 2);
  });

  it("allows one mid-air jump while charges remain", () => {
    expect(canDoubleJump(1, false)).toBe(true);
    expect(canDoubleJump(0, false)).toBe(false);
    expect(canDoubleJump(1, true)).toBe(false);
  });
});

describe("beam colors", () => {
  it("picks explorer / class colors", () => {
    expect(beamColorForCharacter({ role: "explorer" })).toBeTruthy();
    expect(beamColorForCharacter({ classId: "mage" })).toBeTruthy();
  });
});

describe("block item absorb", () => {
  it("absorbs within 4 blocks", () => {
    expect(withinAbsorbRange(0, 0, 0, 3, 0, 0)).toBe(true);
    expect(withinAbsorbRange(0, 0, 0, 5, 0, 0)).toBe(false);
  });

  it("steps magnet + absorb", () => {
    const drops = makeBlockDrops(
      [{ id: "dirt", name: "Dirt", emoji: "🟫", count: 1 }],
      { x: 1, y: 1, z: 0 },
      () => 0.5,
    );
    const { absorbed, remaining } = stepBlockDrops(
      drops,
      { x: 1, y: 0.1, z: 0 },
      0.2,
    );
    // close enough to magnet; may absorb if very close after pull
    expect(absorbed.length + remaining.length).toBe(1);
  });
});

describe("anim retarget", () => {
  it("resolves Mixamo and Bip001 clip aliases", () => {
    expect(clipCandidates("Idle")).toContain("Idle");
    expect(resolveClipName({ Idle_Loop: true }, "Idle")).toBe("Idle_Loop");
    expect(resolveClipName(["Bip001_Run", "Idle"], "Run")).toBe("Bip001_Run");
  });
});
