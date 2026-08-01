import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { TargetRef } from "../director/DirectorSystem";
import { hasLineOfSight, recognize, canSee } from "./perception";

/** A minimal ChunkWorld stand-in exposing only the isSolid() LOS sampling uses,
 *  backed by a set of "x,y,z" solid cells. */
function stubWorld(solid: Array<[number, number, number]>): ChunkWorld {
  const set = new Set(solid.map(([x, y, z]) => `${x},${y},${z}`));
  return {
    isSolid: (x: number, y: number, z: number) => set.has(`${x},${y},${z}`),
  } as unknown as ChunkWorld;
}

describe("voxel line-of-sight", () => {
  it("sees a clear path", () => {
    const world = stubWorld([]);
    expect(hasLineOfSight(world, new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 0, 0))).toBe(true);
  });

  it("is blocked by a solid wall column between the endpoints", () => {
    // A wall at x=4 spanning the eye height band blocks the sightline.
    const wall: Array<[number, number, number]> = [];
    for (let y = 0; y <= 3; y++) wall.push([4, y, 0]);
    const world = stubWorld(wall);
    expect(hasLineOfSight(world, new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 0, 0))).toBe(false);
  });

  it("does not test the endpoint voxels themselves", () => {
    // Only the target's own standing voxel is solid — should still be visible.
    const world = stubWorld([[8, 1, 0]]);
    expect(hasLineOfSight(world, new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 0, 0))).toBe(true);
  });
});

describe("recognition gate", () => {
  const ref = (id: string, pos: THREE.Vector3): TargetRef =>
    ({ id, pos }) as unknown as TargetRef;

  it("returns null for no candidate", () => {
    expect(recognize(stubWorld([]), new THREE.Vector3(), null, null)).toBeNull();
  });

  it("keeps the currently-tracked target even without line of sight", () => {
    const wall: Array<[number, number, number]> = [];
    for (let y = 0; y <= 3; y++) wall.push([4, y, 0]);
    const world = stubWorld(wall);
    const target = ref("foe", new THREE.Vector3(8, 0, 0));
    // Same id as the current target → kept despite the wall.
    expect(recognize(world, new THREE.Vector3(0, 0, 0), target, "foe")).toBe(target);
  });

  it("acquires a fresh target only with line of sight", () => {
    const wall: Array<[number, number, number]> = [];
    for (let y = 0; y <= 3; y++) wall.push([4, y, 0]);
    const world = stubWorld(wall);
    const target = ref("foe", new THREE.Vector3(8, 0, 0));
    // New candidate (no current target) behind a wall → not recognized.
    expect(recognize(world, new THREE.Vector3(0, 0, 0), target, null)).toBeNull();
    // Clear line → recognized.
    expect(recognize(stubWorld([]), new THREE.Vector3(0, 0, 0), target, null)).toBe(target);
  });

  it("always recognizes a point-blank candidate regardless of occlusion", () => {
    const world = stubWorld([[1, 0, 0]]);
    const target = ref("foe", new THREE.Vector3(1.5, 0, 0));
    expect(recognize(world, new THREE.Vector3(0, 0, 0), target, null)).toBe(target);
  });
});

describe("canSee (strict visibility, no sticky-target exception)", () => {
  it("sees a clear path", () => {
    expect(canSee(stubWorld([]), new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 0, 0))).toBe(true);
  });

  it("does NOT see an occluded foe even if it is the tracked target", () => {
    // This is the crux of the memory fix: unlike recognize(), canSee ignores any
    // sticky target and reports false through a wall, so memory won't refresh.
    const wall: Array<[number, number, number]> = [];
    for (let y = 0; y <= 3; y++) wall.push([4, y, 0]);
    const world = stubWorld(wall);
    expect(canSee(world, new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 0, 0))).toBe(false);
  });

  it("sees a point-blank foe regardless of occlusion", () => {
    const world = stubWorld([[1, 0, 0]]);
    expect(canSee(world, new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.5, 0, 0))).toBe(true);
  });
});
