import { describe, expect, it } from "vitest";
import {
  resolvePlayerLocomotion,
  locoTimeScale,
  LOCO_THRESH,
} from "./playerLocomotion";

const base = {
  speed: 0,
  speedSq: 0,
  onGround: true,
  inWater: false,
  dead: false,
  dodging: false,
  climbing: false,
  velY: 0,
  aiming: false,
  ranged: false,
};

describe("resolvePlayerLocomotion", () => {
  it("idles when stopped on ground", () => {
    const r = resolvePlayerLocomotion(base);
    expect(r.state).toBe("idle");
    expect(r.baseClips[0]).toBe("Idle");
    expect(r.timeScale).toBe(1);
  });

  it("walks then runs from horizontal speed", () => {
    const walk = resolvePlayerLocomotion({
      ...base,
      speed: 3,
      speedSq: 9,
    });
    expect(walk.state).toBe("walk");
    expect(walk.baseClips).toContain("Walk");

    const run = resolvePlayerLocomotion({
      ...base,
      speed: 8,
      speedSq: LOCO_THRESH.runSq + 1,
    });
    expect(run.state).toBe("run");
    expect(run.baseClips[0]).toBe("Run");
  });

  it("swims in water", () => {
    const r = resolvePlayerLocomotion({ ...base, inWater: true, speed: 2, speedSq: 4 });
    expect(r.state).toBe("swim");
    expect(r.baseClips[0]).toBe("Swim");
  });

  it("jumps / falls when airborne", () => {
    const jump = resolvePlayerLocomotion({
      ...base,
      onGround: false,
      velY: 5,
    });
    expect(jump.state).toBe("jump");
    expect(jump.baseClips[0]).toBe("Jump");

    const fall = resolvePlayerLocomotion({
      ...base,
      onGround: false,
      velY: -4,
    });
    expect(fall.state).toBe("fall");
  });

  it("prefers aim clips when ranged + aiming", () => {
    const aim = resolvePlayerLocomotion({
      ...base,
      ranged: true,
      aiming: true,
    });
    expect(aim.state).toBe("aim");
    expect(aim.baseClips).toContain("BowAim");
  });

  it("dodge and climb override loco", () => {
    expect(
      resolvePlayerLocomotion({ ...base, dodging: true }).state,
    ).toBe("dodge");
    expect(
      resolvePlayerLocomotion({ ...base, climbing: true }).state,
    ).toBe("climb");
  });

  it("dead freezes base to Idle", () => {
    expect(resolvePlayerLocomotion({ ...base, dead: true }).state).toBe("dead");
  });
});

describe("locoTimeScale", () => {
  it("returns 1 when nearly stopped", () => {
    expect(locoTimeScale(0.2, 5)).toBe(1);
  });
  it("clamps high speed", () => {
    expect(locoTimeScale(40, 5)).toBe(1.8);
  });
});
