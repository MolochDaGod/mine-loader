import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildConvexHull, indexHittables } from "./convexColliders";

describe("convex hull builder", () => {
  it("normalizes a box to unit height, recentred on its own centre", () => {
    const box = new THREE.BoxGeometry(2, 4, 2);
    box.translate(5, 10, -3); // offset so we can prove recentring
    const hull = buildConvexHull(box);
    expect(hull).not.toBeNull();
    hull!.computeBoundingBox();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    hull!.boundingBox!.getSize(size);
    hull!.boundingBox!.getCenter(center);
    expect(size.y).toBeCloseTo(1, 5); // unit height
    expect(center.length()).toBeLessThan(1e-4); // recentred on origin
    // The box footprint (2x2 over a height of 4) scales to ~0.5 after /4.
    expect(size.x).toBeCloseTo(0.5, 5);
    expect(size.z).toBeCloseTo(0.5, 5);
    hull!.dispose();
  });

  it("returns null for degenerate (too-sparse) geometry", () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    expect(buildConvexHull(g)).toBeNull();
  });
});

describe("hittable uuid index (owner-based AoE dedupe)", () => {
  it("maps each proxy object by uuid while sharing one owner", () => {
    const owner = { id: "creature-1" };
    const body = new THREE.Mesh();
    const limb = new THREE.Mesh();
    const noop = () => null;
    const hittables = [
      { object: body, owner, onHit: noop },
      { object: limb, owner, onHit: noop },
    ];
    const map = indexHittables(hittables);
    // Two distinct raycast objects → two distinct uuid keys...
    expect(map.size).toBe(2);
    expect(map.get(body.uuid)!.object).toBe(body);
    expect(map.get(limb.uuid)!.object).toBe(limb);
    // ...but both resolve to the SAME owner, which is why splash/AoE must dedupe
    // by owner (not object) to avoid hitting one creature once per proxy.
    expect(map.get(body.uuid)!.owner).toBe(owner);
    expect(map.get(limb.uuid)!.owner).toBe(owner);
    const owners = new Set([...map.values()].map((h) => h.owner));
    expect(owners.size).toBe(1);
  });
});
