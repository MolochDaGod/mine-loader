import { describe, it, expect } from "vitest";
import {
  AXIS_Y,
  JOINT_APPROACH,
  JOINT_DOF,
  JOINT_PRESETS,
  JOINT_RULES,
  JOINT_USE,
  applyJointMotor,
  buildJointData,
} from "./jointPresets";

describe("jointPresets (Rapier joints guide)", () => {
  it("documents DOF for fixed / spherical / revolute / prismatic", () => {
    expect(JOINT_DOF.fixed.translationalDof + JOINT_DOF.fixed.rotationalDof).toBe(0);
    expect(JOINT_DOF.spherical.rotationalDof).toBe(3);
    expect(JOINT_DOF.revolute.rotationalDof).toBe(1);
    expect(JOINT_DOF.prismatic.translationalDof).toBe(1);
  });

  it("defaults to impulse joints for games", () => {
    expect(JOINT_APPROACH.impulse.fleetDefault).toBe(true);
    expect(JOINT_APPROACH.multibody.fleetDefault).toBe(false);
    for (const p of Object.values(JOINT_PRESETS)) {
      expect(p.approach).toBe("impulse");
    }
  });

  it("fixed weld prefers multi-collider for permanent glue", () => {
    expect(JOINT_PRESETS.weld_fixed.preferMultiCollider).toBe(true);
    expect(JOINT_PRESETS.hinge_door.preferMultiCollider).toBe(false);
  });

  it("motor roles have velocity targets", () => {
    expect(JOINT_PRESETS.hinge_motor.motor?.targetVelocity).toBeGreaterThan(0);
    expect(JOINT_PRESETS.slide_motor.motor?.targetVelocity).toBeGreaterThan(0);
    expect(JOINT_PRESETS.hinge_door.motor).toBeNull();
  });

  it("maps fleet use cases", () => {
    expect(JOINT_USE.door).toBe("hinge_door");
    expect(JOINT_USE.wheel).toBe("hinge_wheel");
    expect(JOINT_USE.ragdoll_shoulder).toBe("ragdoll_ball");
    expect(JOINT_USE.mooring).toBe("tether_rope");
  });

  it("buildJointData builds revolute with axis", () => {
    const calls: string[] = [];
    const fake = {
      fixed: () => {
        calls.push("fixed");
        return { kind: "fixed" };
      },
      spherical: () => {
        calls.push("spherical");
        return { kind: "spherical" };
      },
      revolute: (_a1: unknown, _a2: unknown, axis: { y: number }) => {
        calls.push(`revolute:${axis.y}`);
        return { kind: "revolute", axis };
      },
      prismatic: () => {
        calls.push("prismatic");
        return { limitsEnabled: false, limits: [] as number[] };
      },
    };
    const { data, preset } = buildJointData(fake, "hinge_door", {
      axis: AXIS_Y,
    });
    expect(preset.kind).toBe("revolute");
    expect(calls[0]).toBe("revolute:1");
    expect((data as { kind: string }).kind).toBe("revolute");
  });

  it("buildJointData enables prismatic limits from role default", () => {
    const fake = {
      fixed: () => ({}),
      spherical: () => ({}),
      revolute: () => ({}),
      prismatic: () => ({ limitsEnabled: false, limits: [] as number[] }),
    };
    const { data } = buildJointData(fake, "slide_drawer");
    const d = data as { limitsEnabled: boolean; limits: number[] };
    expect(d.limitsEnabled).toBe(true);
    expect(d.limits[0]).toBe(0);
    expect(d.limits[1]).toBe(0.8);
  });

  it("applyJointMotor uses velocity path by default", () => {
    const log: string[] = [];
    applyJointMotor(
      {
        configureMotorVelocity(v, d) {
          log.push(`vel:${v}:${d}`);
        },
      },
      { targetVelocity: 2, damping: 0.5, targetPosition: null, stiffness: 0 },
    );
    expect(log).toEqual(["vel:2:0.5"]);
  });

  it("exports rules covering impulse vs multibody and multi-collider tip", () => {
    expect(JOINT_RULES.some((r) => /ImpulseJoint/i.test(r) || /impulse/i.test(r))).toBe(
      true,
    );
    expect(JOINT_RULES.some((r) => /multi-collider/i.test(r))).toBe(true);
    expect(JOINT_RULES.some((r) => /motor/i.test(r))).toBe(true);
  });
});
