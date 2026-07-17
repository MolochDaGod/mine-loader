import { describe, expect, it } from "vitest";
import {
  solveTwoBone,
  quatFromYToDir,
  slerpQuat,
  ikWeightEnvelope,
  findNamedBone,
  ARM_BONE_CANDIDATES,
} from "./twoBoneIk";

describe("solveTwoBone", () => {
  it("places mid and end at correct bone lengths", () => {
    const r = solveTwoBone({
      root: { x: 0, y: 1.4, z: 0 },
      mid: { x: 0.2, y: 1.1, z: 0 },
      end: { x: 0.2, y: 0.8, z: 0.2 },
      lenA: 0.35,
      lenB: 0.32,
      pole: { x: 0.5, y: 1.2, z: 0 },
      target: { x: 0.1, y: 1.2, z: -0.5 },
    });
    const dA = Math.hypot(
      r.mid.x - 0,
      r.mid.y - 1.4,
      r.mid.z - 0,
    );
    const dB = Math.hypot(
      r.end.x - r.mid.x,
      r.end.y - r.mid.y,
      r.end.z - r.mid.z,
    );
    expect(dA).toBeCloseTo(0.35, 3);
    expect(dB).toBeCloseTo(0.32, 3);
    expect(r.reach).toBeGreaterThan(0);
  });

  it("clamps unreachable targets", () => {
    const r = solveTwoBone({
      root: { x: 0, y: 0, z: 0 },
      mid: { x: 0, y: 0.3, z: 0 },
      end: { x: 0, y: 0.6, z: 0 },
      lenA: 0.3,
      lenB: 0.3,
      pole: { x: 1, y: 0.3, z: 0 },
      target: { x: 0, y: 0, z: -10 },
    });
    const d = Math.hypot(r.end.x, r.end.y, r.end.z);
    expect(d).toBeLessThan(0.61);
    expect(r.reach).toBeLessThan(1);
  });
});

describe("quat / envelope helpers", () => {
  it("identity quat when dir is +Y", () => {
    const q = quatFromYToDir({ x: 0, y: 1, z: 0 });
    expect(q.w).toBeCloseTo(1, 4);
  });

  it("slerp endpoints", () => {
    const a = { x: 0, y: 0, z: 0, w: 1 };
    const b = quatFromYToDir({ x: 1, y: 0, z: 0 });
    const m = slerpQuat(a, b, 0.5);
    expect(Math.hypot(m.x, m.y, m.z, m.w)).toBeCloseTo(1, 4);
  });

  it("envelope peaks mid-strike", () => {
    expect(ikWeightEnvelope(0, 0.05, 0.1, 0.1, 0.9)).toBe(0);
    expect(ikWeightEnvelope(0.1, 0.05, 0.1, 0.1, 0.9)).toBeCloseTo(0.9, 3);
    expect(ikWeightEnvelope(0.3, 0.05, 0.1, 0.1, 0.9)).toBe(0);
  });
});

describe("bone find", () => {
  it("finds mixamo arm bones", () => {
    const rig = {
      name: "root",
      children: [
        {
          name: "mixamorigRightArm",
          children: [
            {
              name: "mixamorigRightForeArm",
              children: [{ name: "mixamorigRightHand", children: [] }],
            },
          ],
        },
      ],
    };
    expect(findNamedBone(rig, ARM_BONE_CANDIDATES.upper)?.name).toBe(
      "mixamorigRightArm",
    );
    expect(findNamedBone(rig, ARM_BONE_CANDIDATES.end)?.name).toBe(
      "mixamorigRightHand",
    );
  });
});
