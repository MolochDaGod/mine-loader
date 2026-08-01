import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { TrainSystem } from "./TrainSystem";
import type { AssetManager } from "../assets/AssetManager";
import type { TrainTrack } from "../worldgen/StarterRealm";

// Headless schedule test: the GLB never resolves (stubbed loader) so the
// procedural stand-in drives; we assert the park→depart→arrive loop, the
// boarding window, and circle-locked placement — no WebGL needed.

const stubAssets = {
  loadModel: () => new Promise<THREE.Object3D>(() => {}), // never resolves
} as unknown as AssetManager;

function makeTrack(): TrainTrack {
  const radius = 56;
  const stops = [
    { name: "Town Central", angle: (-3 * Math.PI) / 4, x: 0, z: 0 },
    { name: "Smithy Gate", angle: -Math.PI / 4, x: 0, z: 0 },
    { name: "Harbor Halt", angle: Math.PI / 4, x: 0, z: 0 },
    { name: "Westwood Halt", angle: (3 * Math.PI) / 4, x: 0, z: 0 },
  ];
  for (const s of stops) {
    s.x = Math.round(Math.cos(s.angle) * radius);
    s.z = Math.round(Math.sin(s.angle) * radius);
  }
  return { cx: 0, cz: 0, radius, y: 10, stops };
}

function makeTrain(parent = new THREE.Group()) {
  return new TrainSystem(parent, stubAssets, makeTrack());
}

/** Advance the sim in fixed 50ms ticks. */
function run(train: TrainSystem, seconds: number) {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) train.update(0.05);
}

describe("TrainSystem schedule", () => {
  it("starts parked at the first stop, boardable within the radius", () => {
    const train = makeTrain();
    const stop = train.currentStop();
    expect(stop?.name).toBe("Town Central");
    // Group sits on the stop's circle point at rail-top height.
    expect(train.position.y).toBe(10);
    expect(Math.hypot(train.position.x - stop!.x, train.position.z - stop!.z)).toBeLessThan(2);
    // Boardable beside the cab, not from across the map.
    const near = new THREE.Vector3(train.position.x + 3, 12, train.position.z);
    const far = new THREE.Vector3(train.position.x + 40, 12, train.position.z);
    expect(train.canBoard(near)).toBe(true);
    expect(train.canBoard(far)).toBe(false);
  });

  it("departs after the dwell and cannot be boarded while moving", () => {
    const train = makeTrain();
    run(train, 9); // dwell is 8s
    run(train, 2); // well underway
    expect(train.currentStop()).toBeNull();
    expect(train.nextStop()?.name).toBe("Smithy Gate");
    expect(train.canBoard(train.position.clone())).toBe(false);
  });

  it("arrives at each stop in counter-clockwise order", () => {
    const train = makeTrain();
    const visited: string[] = [];
    // A quarter arc is ~88 voxels; at ≤7 v/s plus 8s dwells, four legs fit
    // comfortably inside 180 simulated seconds.
    for (let i = 0; i < 180 / 0.05; i++) {
      train.update(0.05);
      const s = train.currentStop();
      if (s && visited[visited.length - 1] !== s.name) visited.push(s.name);
    }
    // Includes the initial park at Central, then a full CCW lap back to it.
    expect(visited.slice(0, 5)).toEqual([
      "Town Central",
      "Smithy Gate",
      "Harbor Halt",
      "Westwood Halt",
      "Town Central",
    ]);
  });

  it("stays on the rail circle while cruising", () => {
    const train = makeTrain();
    run(train, 9); // depart
    for (let i = 0; i < 200; i++) {
      train.update(0.05);
      const r = Math.hypot(train.position.x, train.position.z);
      expect(r).toBeCloseTo(56, 1);
      expect(train.position.y).toBe(10);
    }
  });

  it("keeps the rider anchor above the cab and detaches on dispose", () => {
    const parent = new THREE.Group();
    const train = makeTrain(parent);
    // The train group plus the world-space smoke-puff pool live in the parent.
    expect(parent.children.length).toBeGreaterThanOrEqual(1);
    const anchor = train.riderAnchor();
    expect(anchor.y).toBeGreaterThan(train.position.y);
    expect(anchor.x).toBe(train.position.x);
    train.dispose();
    // Dispose must detach the train AND every pooled smoke puff.
    expect(parent.children.length).toBe(0);
  });
});
