import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  stripPositionTracks,
  prepareClipsForGroundedKit,
  groundFeetLocal,
  diagnoseCharacterLook,
  placeFeetOnTerrain,
  feetMatchTerrain,
  isCombatOneShotNoClampEnd,
} from "./animGrounding";

describe("animGrounding", () => {
  it("strips ALL position tracks including feet (CCT owns world Y)", () => {
    const times = new Float32Array([0, 1]);
    const pos = new Float32Array([0, 0, 0, 0, 0.2, 0]);
    const rot = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
    const clip = new THREE.AnimationClip("Walk", 1, [
      new THREE.VectorKeyframeTrack("mixamorigLeftFoot.position", times, pos),
      new THREE.QuaternionKeyframeTrack("mixamorigLeftFoot.quaternion", times, rot),
    ]);
    const clean = stripPositionTracks(clip);
    expect(clean.tracks.some((t) => t.name.includes("position"))).toBe(false);
    expect(clean.tracks.some((t) => t.name.includes("quaternion"))).toBe(true);
  });

  it("strips hip position tracks from combat clips", () => {
    const times = new Float32Array([0, 0.5, 1]);
    const pos = new Float32Array([0, 1, 0, 0, 1.4, 0, 0, 1, 0]); // Y bob = hip float
    const rot = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const clip = new THREE.AnimationClip("SwordAttack", 1, [
      new THREE.VectorKeyframeTrack("mixamorigHips.position", times, pos),
      new THREE.QuaternionKeyframeTrack("mixamorigHips.quaternion", times, rot),
      new THREE.QuaternionKeyframeTrack(
        "mixamorigRightArm.quaternion",
        times,
        rot,
      ),
    ]);
    const clean = stripPositionTracks(clip);
    expect(clean.tracks.some((t) => t.name.includes("position"))).toBe(false);
    expect(clean.tracks.some((t) => t.name.includes("quaternion"))).toBe(true);
    expect(clean.name).toBe("SwordAttack");
  });

  it("prepareClipsForGroundedKit leaves clean clips alone", () => {
    const times = new Float32Array([0, 1]);
    const rot = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
    const clip = new THREE.AnimationClip("Idle", 1, [
      new THREE.QuaternionKeyframeTrack("mixamorigHips.quaternion", times, rot),
    ]);
    const out = prepareClipsForGroundedKit([clip]);
    expect(out[0].tracks).toHaveLength(1);
  });

  it("groundFeetLocal puts mesh min y at 0", () => {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2, 0.5));
    mesh.position.y = 5; // floating
    // Mark as skinned-like: use regular mesh → bodyBox falls back to setFromObject
    holder.add(mesh);
    groundFeetLocal(holder, 0);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    expect(Math.abs(box.min.y)).toBeLessThan(0.05);
  });

  it("diagnoseCharacterLook flags large feet error", () => {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.5));
    mesh.position.y = 2; // float
    holder.add(mesh);
    const r = diagnoseCharacterLook(holder);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes("feet"))).toBe(true);
  });

  it("placeFeetOnTerrain sets holder Y to terrain while local feet stay at 0", () => {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2, 0.5));
    mesh.position.y = 3;
    holder.add(mesh);
    placeFeetOnTerrain(holder, 48, { regroundLocal: true });
    expect(feetMatchTerrain(holder, 48)).toBe(true);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    // world feet ≈ terrain
    expect(Math.abs(box.min.y - 48)).toBeLessThan(0.1);
  });

  it("flags GreatSword / Headbutt / Attack chain as no-clamp combat ends", () => {
    expect(isCombatOneShotNoClampEnd("GreatSword")).toBe(true);
    expect(isCombatOneShotNoClampEnd("Headbutt")).toBe(true);
    expect(isCombatOneShotNoClampEnd("Attack2")).toBe(true);
    expect(isCombatOneShotNoClampEnd("SwordAttack")).toBe(true);
    expect(isCombatOneShotNoClampEnd("Idle")).toBe(false);
  });

  it("strips root scale tracks that inflate 2H poses", () => {
    const times = new Float32Array([0, 1]);
    const scale = new Float32Array([1, 1, 1, 2, 2, 2]);
    const rot = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
    const clip = new THREE.AnimationClip("GreatSword", 1, [
      new THREE.VectorKeyframeTrack("mixamorigHips.scale", times, scale),
      new THREE.QuaternionKeyframeTrack("mixamorigHips.quaternion", times, rot),
    ]);
    const clean = stripPositionTracks(clip);
    expect(clean.tracks.some((t) => t.name.includes("scale"))).toBe(false);
    expect(clean.tracks.some((t) => t.name.includes("quaternion"))).toBe(true);
  });
});
