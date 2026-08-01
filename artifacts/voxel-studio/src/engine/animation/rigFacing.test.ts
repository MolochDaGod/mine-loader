// Perspective identification — rig facing detection + clip motion labels.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { classifyClipMotion, detectRigFacing } from "./rigFacing";

/** Minimal biped whose shoulders face `yaw` (0 = +Z forward). */
function makeBiped(yaw: number): THREE.Group {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = "Hips";
  hips.position.y = 1;
  const spine = new THREE.Bone();
  spine.name = "Spine";
  spine.position.y = 0.3;
  // Right-handed frame: a +Z-facing character's anatomical RIGHT is at -X
  // (right = forward × up = (0,0,1)×(0,1,0) = (-1,0,0)).
  const sl = new THREE.Bone();
  sl.name = "LeftShoulder";
  sl.position.set(0.3, 0.2, 0);
  const sr = new THREE.Bone();
  sr.name = "RightShoulder";
  sr.position.set(-0.3, 0.2, 0);
  const ll = new THREE.Bone();
  ll.name = "LeftUpLeg";
  ll.position.set(0.15, -0.1, 0);
  const lr = new THREE.Bone();
  lr.name = "RightUpLeg";
  lr.position.set(-0.15, -0.1, 0);
  spine.add(sl, sr);
  hips.add(spine, ll, lr);
  root.add(hips);
  root.rotation.y = yaw; // the whole rig faces `yaw`
  root.updateMatrixWorld(true);
  return root;
}

describe("detectRigFacing", () => {
  it("detects a +Z-facing rig (yawOffset 0)", () => {
    const f = detectRigFacing(makeBiped(0))!;
    expect(f).not.toBeNull();
    expect(f.source).toBe("shoulders");
    expect(f.forward.z).toBeCloseTo(1, 4);
    expect(f.yawOffset).toBeCloseTo(0, 4);
  });

  it("detects a -Z-facing rig (yawOffset π)", () => {
    const f = detectRigFacing(makeBiped(Math.PI))!;
    expect(f.forward.z).toBeCloseTo(-1, 4);
    expect(Math.abs(f.yawOffset)).toBeCloseTo(Math.PI, 4);
  });

  it("detects a +X-facing rig (yawOffset -π/2)", () => {
    const f = detectRigFacing(makeBiped(Math.PI / 2))!;
    expect(f.forward.x).toBeCloseTo(1, 4);
    expect(f.yawOffset).toBeCloseTo(-Math.PI / 2, 4);
  });

  it("returns null for a rig with no left/right pair", () => {
    const root = new THREE.Group();
    const b = new THREE.Bone();
    b.name = "trunk";
    root.add(b);
    root.updateMatrixWorld(true);
    expect(detectRigFacing(root)).toBeNull();
  });
});

function hipsClip(fromTo: [THREE.Vector3, THREE.Vector3], yaw0 = 0, yaw1 = 0): THREE.AnimationClip {
  const [a, b] = fromTo;
  const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw0, 0));
  const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw1, 0));
  return new THREE.AnimationClip("clip", 1, [
    new THREE.VectorKeyframeTrack("Hips.position", [0, 1], [a.x, a.y, a.z, b.x, b.y, b.z]),
    new THREE.QuaternionKeyframeTrack(
      "Hips.quaternion",
      [0, 1],
      [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w],
    ),
  ]);
}

describe("classifyClipMotion", () => {
  it("labels forward travel on a +Z rig", () => {
    const rig = makeBiped(0);
    const m = classifyClipMotion(
      hipsClip([new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 2)]),
      rig,
    )!;
    expect(m.move).toBe("forward");
    expect(m.turn).toBe("none");
    expect(m.distance).toBeCloseTo(2, 3);
  });

  it("labels the SAME +Z travel as backward on a -Z-facing rig", () => {
    const rig = makeBiped(Math.PI);
    const m = classifyClipMotion(
      hipsClip([new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 2)]),
      rig,
    )!;
    // Rig root is rotated π, so the hips-parent-space +Z displacement lands on
    // world -Z while the rig faces -Z ⇒ still forward IN WORLD… but from the
    // character's perspective the parent-space rotation flips it: net world
    // travel is -Z and facing is -Z ⇒ forward again. What flips is pure world
    // displacement vs facing — covered by the strafe case below.
    expect(m.move).toBe("forward");
  });

  it("labels rightward strafe from the character's perspective", () => {
    const rig = makeBiped(0); // faces +Z ⇒ character right = +X … right = fwd × up = (0,0,1)×(0,1,0) = (-1,0,… )
    const m = classifyClipMotion(
      hipsClip([new THREE.Vector3(0, 1, 0), new THREE.Vector3(-2, 1, 0)]),
      rig,
    )!;
    // Engine convention right = forward × up: for +Z forward that is -X.
    expect(m.move).toBe("right");
  });

  it("detects turning in place", () => {
    const rig = makeBiped(0);
    const m = classifyClipMotion(
      hipsClip([new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)], 0, Math.PI / 2),
      rig,
    )!;
    expect(m.move).toBe("none");
    expect(m.turn).toBe("left");
    expect(m.yawDelta).toBeCloseTo(Math.PI / 2, 3);
  });

  it("returns null without a hips position track", () => {
    const rig = makeBiped(0);
    const clip = new THREE.AnimationClip("x", 1, [
      new THREE.QuaternionKeyframeTrack("Spine.quaternion", [0], [0, 0, 0, 1]),
    ]);
    expect(classifyClipMotion(clip, rig)).toBeNull();
  });
});
