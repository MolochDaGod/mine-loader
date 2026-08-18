import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { rematchClipTracks } from "./animRetarget";

describe("rematchClipTracks", () => {
  it("rewrites mixamorigHips tracks onto mixamorig:Hips bones", () => {
    const hips = new THREE.Bone();
    hips.name = "mixamorig:Hips";
    const root = new THREE.Group();
    root.add(hips);

    const times = new Float32Array([0, 1]);
    const rot = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
    const clip = new THREE.AnimationClip("Idle", 1, [
      new THREE.QuaternionKeyframeTrack("mixamorigHips.quaternion", times, rot),
    ]);

    const out = rematchClipTracks(clip, root);
    expect(out.tracks[0]!.name).toBe("mixamorig:Hips.quaternion");
    const mixer = new THREE.AnimationMixer(root);
    expect(() => mixer.clipAction(out)).not.toThrow();
    expect(root.getObjectByName("mixamorig:Hips")).toBe(hips);
  });

  it("leaves matching Mixamo names alone", () => {
    const hips = new THREE.Bone();
    hips.name = "mixamorigHips";
    const root = new THREE.Group();
    root.add(hips);
    const clip = new THREE.AnimationClip("Idle", 1, [
      new THREE.QuaternionKeyframeTrack(
        "mixamorigHips.quaternion",
        [0, 1],
        [0, 0, 0, 1, 0, 0, 0, 1],
      ),
    ]);
    const out = rematchClipTracks(clip, root);
    expect(out.tracks[0]!.name).toBe("mixamorigHips.quaternion");
  });
});
