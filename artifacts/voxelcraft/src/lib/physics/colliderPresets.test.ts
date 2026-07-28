import { describe, it, expect } from "vitest";
import {
  COLLIDER_PRESETS,
  COLLIDER_RULES,
  COLLIDER_USE,
  COLLISION_MEMBER,
  FILTER_SOLIDS,
  applyColliderMaterial,
  collisionGroupsInteract,
  packCollisionGroups,
  unpackCollisionGroups,
} from "./colliderPresets";

describe("colliderPresets (Rapier colliders guide)", () => {
  it("separates solid vs sensor roles", () => {
    expect(COLLIDER_PRESETS.ground.isSensor).toBe(false);
    expect(COLLIDER_PRESETS.wood_prop.isSensor).toBe(false);
    expect(COLLIDER_PRESETS.sensor_trigger.isSensor).toBe(true);
    expect(COLLIDER_PRESETS.hitbox_sensor.isSensor).toBe(true);
  });

  it("dynamic prop materials have non-zero density", () => {
    expect(COLLIDER_PRESETS.wood_prop.density).toBeGreaterThan(0);
    expect(COLLIDER_PRESETS.stone_prop.density).toBeGreaterThan(0);
    expect(COLLIDER_PRESETS.metal_projectile.density).toBeGreaterThan(0);
  });

  it("pure sensors use density 0 (no mass contribution)", () => {
    expect(COLLIDER_PRESETS.sensor_trigger.density).toBe(0);
    expect(COLLIDER_PRESETS.hitbox_sensor.density).toBe(0);
  });

  it("player capsule has zero friction (CCT owns slide)", () => {
    expect(COLLIDER_PRESETS.player_capsule.friction).toBe(0);
    expect(COLLIDER_PRESETS.player_capsule.isSensor).toBe(false);
  });

  it("sensors and projectiles request collision events", () => {
    expect(COLLIDER_PRESETS.sensor_trigger.activeCollisionEvents).toBe(true);
    expect(COLLIDER_PRESETS.hitbox_sensor.activeCollisionEvents).toBe(true);
    expect(COLLIDER_PRESETS.metal_projectile.activeCollisionEvents).toBe(true);
    expect(COLLIDER_PRESETS.ground.activeCollisionEvents).toBe(false);
  });

  it("packCollisionGroups packs membership high / filter low", () => {
    const packed = packCollisionGroups(0x000d, 0x0004);
    expect(packed).toBe(0x000d0004);
    expect(unpackCollisionGroups(packed)).toEqual({
      membership: 0x000d,
      filter: 0x0004,
    });
  });

  it("collision group interaction is mutual membership∩filter", () => {
    const player = COLLIDER_PRESETS.player_capsule.collisionGroups!;
    const ground = COLLIDER_PRESETS.ground.collisionGroups!;
    const sensor = COLLIDER_PRESETS.sensor_trigger.collisionGroups!;
    expect(collisionGroupsInteract(player, ground)).toBe(true);
    expect(collisionGroupsInteract(player, sensor)).toBe(true);
    // Two pure sensors with only SENSOR membership and filter that excludes SENSOR
    // may not interact with each other — hitbox filters players/npcs/projectiles only
    const hitbox = COLLIDER_PRESETS.hitbox_sensor.collisionGroups!;
    expect(collisionGroupsInteract(hitbox, player)).toBe(true);
  });

  it("FILTER_SOLIDS excludes SENSOR bit", () => {
    expect(FILTER_SOLIDS & COLLISION_MEMBER.SENSOR).toBe(0);
    expect(FILTER_SOLIDS & COLLISION_MEMBER.STATIC).not.toBe(0);
  });

  it("maps fleet use cases", () => {
    expect(COLLIDER_USE.player).toBe("player_capsule");
    expect(COLLIDER_USE.crate).toBe("wood_prop");
    expect(COLLIDER_USE.harvest_zone).toBe("sensor_trigger");
    expect(COLLIDER_USE.cannonball).toBe("metal_projectile");
  });

  it("exports rules from official guide", () => {
    expect(COLLIDER_RULES.some((r) => /sensor/i.test(r))).toBe(true);
    expect(COLLIDER_RULES.some((r) => /trimesh/i.test(r))).toBe(true);
    expect(COLLIDER_RULES.some((r) => /collision_groups/i.test(r))).toBe(true);
  });

  it("applyColliderMaterial sets sensor + material fields", () => {
    const calls: string[] = [];
    const fake = {
      setSensor(s: boolean) {
        calls.push(`sensor:${s}`);
        return this;
      },
      setDensity(d: number) {
        calls.push(`density:${d}`);
        return this;
      },
      setFriction(f: number) {
        calls.push(`friction:${f}`);
        return this;
      },
      setRestitution(r: number) {
        calls.push(`restitution:${r}`);
        return this;
      },
      setCollisionGroups(g: number) {
        calls.push(`groups:${g}`);
        return this;
      },
      setSolverGroups(g: number) {
        calls.push(`solver:${g}`);
        return this;
      },
      setActiveEvents(e: number) {
        calls.push(`events:${e}`);
        return this;
      },
    };
    applyColliderMaterial(fake, "sensor_trigger", { collisionEvents: 1 });
    expect(calls).toContain("sensor:true");
    expect(calls).toContain("density:0");
    expect(calls).toContain("events:1");
    expect(calls.some((c) => c.startsWith("groups:"))).toBe(true);
  });
});
