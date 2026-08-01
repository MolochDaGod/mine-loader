// Role resolution + skinned retargeting — pure THREE, runs headless in node.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { isHumanoidRig, resolveRigMap } from "./rigMap";
import { retargetSkinnedClips } from "./retarget";

/** Build a minimal bone hierarchy from name → parentName rows. */
function makeRig(rows: Array<[name: string, parent: string | null, y?: number]>): THREE.Group {
  const root = new THREE.Group();
  root.name = "rig-root";
  const byName = new Map<string, THREE.Object3D>();
  for (const [name, parent, y] of rows) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.y = y ?? 0;
    byName.set(name, b);
    (parent ? byName.get(parent)! : root).add(b);
  }
  root.updateMatrixWorld(true);
  return root;
}

// Mixamo names as GLTFLoader delivers them (reserved ":" stripped).
const MIXAMO: Array<[string, string | null, number?]> = [
  ["mixamorigHips", null, 1.0],
  ["mixamorigSpine", "mixamorigHips", 0.1],
  ["mixamorigSpine2", "mixamorigSpine", 0.2],
  ["mixamorigNeck", "mixamorigSpine2", 0.1],
  ["mixamorigHead", "mixamorigNeck", 0.1],
  ["mixamorigLeftShoulder", "mixamorigSpine2"],
  ["mixamorigLeftArm", "mixamorigLeftShoulder"],
  ["mixamorigLeftForeArm", "mixamorigLeftArm"],
  ["mixamorigLeftHand", "mixamorigLeftForeArm"],
  ["mixamorigRightShoulder", "mixamorigSpine2"],
  ["mixamorigRightArm", "mixamorigRightShoulder"],
  ["mixamorigRightForeArm", "mixamorigRightArm"],
  ["mixamorigRightHand", "mixamorigRightForeArm"],
  ["mixamorigLeftUpLeg", "mixamorigHips", -0.4],
  ["mixamorigLeftLeg", "mixamorigLeftUpLeg", -0.4],
  ["mixamorigLeftFoot", "mixamorigLeftLeg", -0.2],
  ["mixamorigRightUpLeg", "mixamorigHips", -0.4],
  ["mixamorigRightLeg", "mixamorigRightUpLeg", -0.4],
  ["mixamorigRightFoot", "mixamorigRightLeg", -0.2],
];

// The manual creatureRig/Character-Builder template naming.
const MANUAL: Array<[string, string | null, number?]> = [
  ["hips", null, 0.5],
  ["spine", "hips", 0.15],
  ["head", "spine", 0.2],
  ["armL", "spine"],
  ["foreArmL", "armL"],
  ["handL", "foreArmL"],
  ["armR", "spine"],
  ["foreArmR", "armR"],
  ["handR", "foreArmR"],
  ["legL", "hips", -0.2],
  ["kneeL", "legL", -0.15],
  ["footL", "kneeL", -0.15],
  ["legR", "hips", -0.2],
  ["kneeR", "legR", -0.15],
  ["footR", "kneeR", -0.15],
];

describe("resolveRigMap", () => {
  it("resolves a Mixamo rig onto canonical humanoid roles", () => {
    const map = resolveRigMap(makeRig(MIXAMO));
    expect(map.hips).toBe("mixamorigHips");
    expect(map.head).toBe("mixamorigHead");
    expect(map.armL).toBe("mixamorigLeftArm");
    expect(map.foreArmR).toBe("mixamorigRightForeArm");
    expect(map.handL).toBe("mixamorigLeftHand");
    expect(map.legR).toBe("mixamorigRightUpLeg");
    expect(map.kneeL).toBe("mixamorigLeftLeg");
    expect(map.footR).toBe("mixamorigRightFoot");
    expect(map.chest).toBe("mixamorigSpine2");
    expect(isHumanoidRig(map)).toBe(true);
  });

  it("resolves the manual template rig (single-letter sides)", () => {
    const map = resolveRigMap(makeRig(MANUAL));
    expect(map.hips).toBe("hips");
    expect(map.armL).toBe("armL");
    expect(map.handR).toBe("handR");
    expect(map.legL).toBe("legL");
    expect(map.kneeR).toBe("kneeR");
    expect(map.footL).toBe("footL");
    expect(isHumanoidRig(map)).toBe(true);
  });

  it("rejects non-humanoid hierarchies", () => {
    const rig = makeRig([
      ["trunk", null],
      ["branchA", "trunk"],
      ["branchB", "trunk"],
    ]);
    expect(isHumanoidRig(resolveRigMap(rig))).toBe(false);
  });
});

describe("retargetSkinnedClips", () => {
  it("maps Mixamo tracks onto the manual rig's bones and scales hips motion", () => {
    const donor = makeRig(MIXAMO);
    const target = makeRig(MANUAL);

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.5));
    const clip = new THREE.AnimationClip("attack", 1, [
      new THREE.QuaternionKeyframeTrack(
        "mixamorigLeftArm.quaternion",
        [0, 1],
        [0, 0, 0, 1, q.x, q.y, q.z, q.w],
      ),
      new THREE.VectorKeyframeTrack(
        "mixamorigHips.position",
        [0, 1],
        [0, 1.0, 0, 0, 1.2, 0], // rises 0.2 above rest (hips rest world y = 1.0)
      ),
    ]);

    const out = retargetSkinnedClips(donor, [clip], target, {});
    expect(out).toHaveLength(1);
    const names = out[0].tracks.map((t) => t.name).sort();
    expect(names).toContain("armL.quaternion");
    expect(names).toContain("hips.position");

    // Hips rest: donor y=1.0, target y=0.5 → posScale 0.5; the +0.2 excursion
    // becomes +0.1 on top of the target's rest hips position.
    const pos = out[0].tracks.find((t) => t.name === "hips.position")!;
    const v = pos.values;
    expect(v[1]).toBeCloseTo(0.5, 5); // rest at t=0
    expect(v[4]).toBeCloseTo(0.6, 5); // scaled excursion at t=1

    // Identity donor pose at t=0 must stay identity on the target (rest in =
    // rest out for aligned rest poses).
    const rot = out[0].tracks.find((t) => t.name === "armL.quaternion")!;
    expect(rot.values[3]).toBeCloseTo(1, 5);
  });

  it("retargets the real baked Mixamo attack donor onto the manual rig", async () => {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const { readFile } = await import("node:fs/promises");
    const buf = await readFile(
      new URL("../../../public/assets/character/anim/mixamo_attack.glb", import.meta.url),
    );
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        new GLTFLoader().parse(
          buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          "",
          resolve,
          reject,
        );
      },
    );
    expect(gltf.animations[0]?.name).toBe("attack"); // bake renamed the clip

    const target = makeRig(MANUAL);
    const out = retargetSkinnedClips(gltf.scene, gltf.animations, target, {});
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe("attack");
    const trackNames = out[0].tracks.map((t) => t.name);
    // Both arms and the hips must be driven for the clip to read as an attack.
    expect(trackNames).toContain("armR.quaternion");
    expect(trackNames).toContain("armL.quaternion");
    expect(trackNames).toContain("hips.position");
    expect(out[0].duration).toBeGreaterThan(0.2);
  });

  it("returns [] when the target is not a humanoid", () => {
    const donor = makeRig(MIXAMO);
    const prop = makeRig([
      ["trunk", null],
      ["branchA", "trunk"],
    ]);
    const clip = new THREE.AnimationClip("idle", 1, [
      new THREE.QuaternionKeyframeTrack("mixamorigLeftArm.quaternion", [0], [0, 0, 0, 1]),
    ]);
    expect(retargetSkinnedClips(donor, [clip], prop, {})).toHaveLength(0);
  });
});
