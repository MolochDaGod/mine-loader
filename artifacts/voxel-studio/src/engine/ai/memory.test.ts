import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  makeSightMemory,
  noteSighting,
  decaySightMemory,
  searchPoint,
} from "./memory";

describe("sight memory", () => {
  it("starts empty — nothing remembered", () => {
    const m = makeSightMemory();
    expect(m.ttl).toBe(0);
    expect(searchPoint(m)).toBeNull();
  });

  it("noteSighting copies the foe position and arms the timer", () => {
    const m = makeSightMemory();
    noteSighting(m, new THREE.Vector3(3, 4, 5), 6);
    expect(m.ttl).toBe(6);
    const p = searchPoint(m);
    expect(p).not.toBeNull();
    expect(p!.x).toBe(3);
    expect(p!.y).toBe(4);
    expect(p!.z).toBe(5);
  });

  it("does not retain a reference to the source vector (copies by value)", () => {
    const m = makeSightMemory();
    const src = new THREE.Vector3(1, 1, 1);
    noteSighting(m, src, 5);
    src.set(99, 99, 99); // mutate the caller's vector afterwards
    expect(searchPoint(m)!.x).toBe(1); // memory is unaffected
  });

  it("stays live while ttl remains, then is forgotten", () => {
    const m = makeSightMemory();
    noteSighting(m, new THREE.Vector3(2, 0, 2), 1);
    expect(decaySightMemory(m, 0.4)).toBe(true);
    expect(searchPoint(m)).not.toBeNull();
    expect(decaySightMemory(m, 0.4)).toBe(true);
    // Total decay (0.4 + 0.4 + 0.4 = 1.2) exceeds the 1s ttl → forgotten.
    expect(decaySightMemory(m, 0.4)).toBe(false);
    expect(m.ttl).toBe(0);
    expect(searchPoint(m)).toBeNull();
  });

  it("clamps ttl at zero (never goes negative)", () => {
    const m = makeSightMemory();
    noteSighting(m, new THREE.Vector3(), 0.5);
    expect(decaySightMemory(m, 10)).toBe(false);
    expect(m.ttl).toBe(0);
  });

  it("re-arms when the foe is sighted again", () => {
    const m = makeSightMemory();
    noteSighting(m, new THREE.Vector3(1, 0, 0), 2);
    decaySightMemory(m, 1.9);
    noteSighting(m, new THREE.Vector3(8, 0, 8), 2); // spotted again, new spot
    expect(m.ttl).toBe(2);
    expect(searchPoint(m)!.x).toBe(8);
    expect(searchPoint(m)!.z).toBe(8);
  });

  it("decaying an empty memory is a no-op", () => {
    const m = makeSightMemory();
    expect(decaySightMemory(m, 1)).toBe(false);
    expect(m.ttl).toBe(0);
  });
});
