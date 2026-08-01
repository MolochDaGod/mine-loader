import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TargetingSystem, type TargetCandidate } from "./TargetingSystem";

const ORIGIN = new THREE.Vector3(0, 2, 0);
const FORWARD = new THREE.Vector3(0, 0, -1); // looking down -Z

function cand(
  owner: unknown,
  x: number,
  z: number,
  hp01 = 1,
  name = "Stalker",
): TargetCandidate {
  return { owner, pos: new THREE.Vector3(x, 0, z), height: 2, name, hp01 };
}

describe("TargetingSystem", () => {
  it("focuses the candidate nearest the crosshair inside the cone", () => {
    const t = new TargetingSystem();
    const a = { id: "a" };
    const b = { id: "b" };
    // a is dead-ahead, b is off to the side (still inside the cone).
    t.update(ORIGIN, FORWARD, [cand(a, 0, -10), cand(b, 5, -10)]);
    expect(t.current()?.owner).toBe(a);
    expect(t.current()?.hard).toBe(false);
  });

  it("ignores candidates outside range, behind, or dead", () => {
    const t = new TargetingSystem();
    t.update(ORIGIN, FORWARD, [
      cand({ id: "far" }, 0, -80), // beyond SOFT_RANGE
      cand({ id: "behind" }, 0, 15), // behind the camera
      cand({ id: "dead" }, 0, -10, 0), // hp 0
    ]);
    expect(t.current()).toBeNull();
  });

  it("is sticky: current focus is not stolen by a marginally better one", () => {
    const t = new TargetingSystem();
    const a = { id: "a" };
    const b = { id: "b" };
    t.update(ORIGIN, FORWARD, [cand(a, 0.5, -10)]);
    expect(t.current()?.owner).toBe(a);
    // b appears very slightly closer to the crosshair — a should hold focus.
    t.update(ORIGIN, FORWARD, [cand(a, 0.5, -10), cand(b, 0.4, -10)]);
    expect(t.current()?.owner).toBe(a);
    // b dead-ahead AND much closer is decisively better — focus switches.
    t.update(ORIGIN, FORWARD, [cand(a, 2, -12), cand(b, 0, -6)]);
    expect(t.current()?.owner).toBe(b);
  });

  it("hard lock pins the target and breaks on death or leash range", () => {
    const t = new TargetingSystem();
    const a = { id: "a" };
    const b = { id: "b" };
    t.update(ORIGIN, FORWARD, [cand(a, 0, -10), cand(b, 3, -10)]);
    expect(t.toggleLock()).toBe(true);
    expect(t.isHardLocked).toBe(true);
    // Even when b becomes the better soft candidate, the hard lock holds a.
    t.update(ORIGIN, FORWARD, [cand(a, 8, -10), cand(b, 0, -10)]);
    expect(t.current()?.owner).toBe(a);
    expect(t.current()?.hard).toBe(true);
    // Target dies → lock breaks, falls back to soft focus.
    t.update(ORIGIN, FORWARD, [cand(a, 8, -10, 0), cand(b, 0, -10)]);
    expect(t.isHardLocked).toBe(false);
    expect(t.current()?.owner).toBe(b);
    expect(t.current()?.hard).toBe(false);
  });

  it("hard lock survives outside the soft cone until the leash breaks", () => {
    const t = new TargetingSystem();
    const a = { id: "a" };
    t.update(ORIGIN, FORWARD, [cand(a, 0, -10)]);
    t.toggleLock();
    // Target circles behind the player (outside cone, within leash).
    t.update(ORIGIN, FORWARD, [cand(a, 0, 20)]);
    expect(t.current()?.owner).toBe(a);
    // Beyond the leash → break.
    t.update(ORIGIN, FORWARD, [cand(a, 0, 60)]);
    expect(t.isHardLocked).toBe(false);
  });

  it("toggleLock releases an existing lock and clear() resets everything", () => {
    const t = new TargetingSystem();
    const a = { id: "a" };
    t.update(ORIGIN, FORWARD, [cand(a, 0, -10)]);
    expect(t.toggleLock()).toBe(true);
    expect(t.toggleLock()).toBe(false);
    expect(t.isHardLocked).toBe(false);
    t.update(ORIGIN, FORWARD, [cand(a, 0, -10)]);
    t.toggleLock();
    t.clear();
    expect(t.current()).toBeNull();
    expect(t.isHardLocked).toBe(false);
  });
});
