import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { SteeringAgent } from "./steering";

const ORIGIN = new THREE.Vector3(0, 0, 0);
const ZERO = new THREE.Vector3(0, 0, 0);

describe("Yuka steering forces", () => {
  it("seek pulls toward the target", () => {
    const a = new SteeringAgent(4, 100, 6);
    a.sync(ORIGIN, ZERO, 4, 100);
    const f = a.force({ seek: new THREE.Vector3(10, 0, 0) }, 1 / 60);
    expect(f.x).toBeGreaterThan(0);
    expect(Math.abs(f.z)).toBeLessThan(1e-6);
  });

  it("flee pushes away from the target (no panic-distance cutoff)", () => {
    const a = new SteeringAgent(4, 100, 6);
    a.sync(ORIGIN, ZERO, 4, 100);
    // Far beyond Yuka's default panicDistance of 10 — must still flee.
    const f = a.force({ flee: new THREE.Vector3(50, 0, 0) }, 1 / 60);
    expect(f.x).toBeLessThan(0);
  });

  it("separation pushes apart from a close neighbor", () => {
    const self = new SteeringAgent(4, 100, 6);
    const other = new SteeringAgent(4, 100, 6);
    self.sync(ORIGIN, ZERO, 4, 100);
    other.sync(new THREE.Vector3(1, 0, 0), ZERO, 4, 100);
    self.beginNeighbors();
    self.addNeighbor(other);
    expect(self.neighborCount()).toBe(1);
    const f = self.force({ flock: true, weights: { separation: 1, alignment: 0, cohesion: 0 } }, 1 / 60);
    // Neighbor sits at +x, so separation should drive self toward -x.
    expect(f.x).toBeLessThan(0);
  });

  it("produces no force when idle (no behavior requested)", () => {
    const a = new SteeringAgent(4, 100, 6);
    a.sync(ORIGIN, ZERO, 4, 100);
    const f = a.force({}, 1 / 60);
    expect(f.length()).toBeLessThan(1e-6);
  });
});
