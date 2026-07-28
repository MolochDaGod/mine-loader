import { describe, it, expect } from "vitest";
import {
  HUMAN_CCT,
  VOXEL_CCT,
  PHYSICS_FIXED_DT,
  CCT_OFFSET_M,
  capsuleCenterFromFeet,
  feetFromCapsuleCenter,
  desiredMovementForStep,
  RAPIER_CCT_CHECKLIST,
  HUMAN_HEIGHT_M,
} from "./characterControllerConfig";

describe("characterControllerConfig (Rapier CCT + mistakes/determinism)", () => {
  it("uses SI human-scale capsule (~1.8 m)", () => {
    const h = 2 * HUMAN_CCT.halfHeight + 2 * HUMAN_CCT.radius;
    expect(h).toBeGreaterThan(1.5);
    expect(h).toBeLessThan(2.1);
    expect(HUMAN_HEIGHT_M).toBeCloseTo(1.8, 5);
  });

  it("offset is ~1cm for numerical stability", () => {
    expect(CCT_OFFSET_M).toBeGreaterThanOrEqual(0.005);
    expect(CCT_OFFSET_M).toBeLessThanOrEqual(0.05);
    expect(HUMAN_CCT.offset).toBe(CCT_OFFSET_M);
  });

  it("fixed step is 1/60 for determinism", () => {
    expect(PHYSICS_FIXED_DT).toBeCloseTo(1 / 60, 10);
  });

  it("slope angles are in radians (45° and 30°)", () => {
    expect(HUMAN_CCT.maxSlopeClimbAngle).toBeCloseTo(Math.PI / 4, 5);
    expect(HUMAN_CCT.minSlopeSlideAngle).toBeCloseTo(Math.PI / 6, 5);
  });

  it("capsule center ↔ feet round-trip", () => {
    const feet = { x: 10, y: 5, z: -3 };
    const c = capsuleCenterFromFeet(feet.x, feet.y, feet.z);
    const back = feetFromCapsuleCenter(c.x, c.y, c.z);
    expect(back.x).toBeCloseTo(feet.x, 6);
    expect(back.y).toBeCloseTo(feet.y, 6);
    expect(back.z).toBeCloseTo(feet.z, 6);
  });

  it("desired movement applies gravity into dy (kinematic, not force)", () => {
    const m = desiredMovementForStep(0, 0, 0, PHYSICS_FIXED_DT, -30);
    expect(m.dy).toBeLessThan(0);
    expect(m.nextVerticalVel).toBeLessThan(0);
  });

  it("voxel preset stays SI (not pixel-sized)", () => {
    expect(VOXEL_CCT.radius).toBeLessThan(1);
    expect(VOXEL_CCT.halfHeight).toBeLessThan(2);
  });

  it("exports production checklist", () => {
    expect(RAPIER_CCT_CHECKLIST.length).toBeGreaterThan(8);
    expect(RAPIER_CCT_CHECKLIST.some((s) => /SI/i.test(s))).toBe(true);
    expect(RAPIER_CCT_CHECKLIST.some((s) => /determinism/i.test(s))).toBe(true);
  });
});
