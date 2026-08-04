import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  measureWorldAabb,
  looksLikeBuilding,
  wrapKindForRole,
  materialForWrapRole,
} from "./meshColliderWrap";

describe("meshColliderWrap", () => {
  it("looksLikeBuilding matches house/forge/dock keys", () => {
    expect(looksLikeBuilding("village_house")).toBe(true);
    expect(looksLikeBuilding("forge_bench")).toBe(true);
    expect(looksLikeBuilding("dock_boat")).toBe(true);
    expect(looksLikeBuilding("palm")).toBe(false);
    expect(looksLikeBuilding("box_hero")).toBe(false);
  });

  it("wrapKindForRole maps humanoids to capsule and harvest to sensor", () => {
    expect(wrapKindForRole("player")).toBe("capsule");
    expect(wrapKindForRole("npc")).toBe("capsule");
    expect(wrapKindForRole("boss")).toBe("capsule");
    expect(wrapKindForRole("harvestable")).toBe("sensor_cuboid");
    expect(wrapKindForRole("building")).toBe("cuboid");
  });

  it("materialForWrapRole uses sensor for harvest sensor wrap", () => {
    expect(materialForWrapRole("harvestable", "sensor_cuboid")).toBe(
      "sensor_trigger",
    );
    expect(materialForWrapRole("building", "cuboid")).toBe("wall");
    expect(materialForWrapRole("player", "capsule")).toBe("player_capsule");
  });

  it("measureWorldAabb from a unit box ~ 1m cube", () => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    mesh.position.y = 0.5;
    g.add(mesh);
    g.position.set(10, 0, 20);
    const m = measureWorldAabb(g, 0);
    expect(m.ok).toBe(true);
    expect(m.height).toBeCloseTo(1, 1);
    expect(m.center.x).toBeCloseTo(10, 1);
    expect(m.center.z).toBeCloseTo(20, 1);
    expect(m.half.x).toBeGreaterThan(0.4);
    expect(m.radius).toBeGreaterThan(0.1);
    expect(m.capsuleHalfHeight).toBeGreaterThan(0.05);
  });

  it("measureWorldAabb empty group is not ok", () => {
    const g = new THREE.Group();
    const m = measureWorldAabb(g);
    expect(m.ok).toBe(false);
  });
});
