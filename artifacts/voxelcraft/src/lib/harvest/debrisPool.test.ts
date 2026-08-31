import { describe, expect, it } from "vitest";
import {
  DebrisPool,
  debrisPaletteForFx,
  rockDebrisPickMesh,
  ROCK_DEBRIS_SCALE_RANGES,
} from "./debrisPool";
import { HarvestLayer } from "./layers";

describe("DebrisPool", () => {
  it("spawns up to count with sphere colliders", () => {
    const pool = new DebrisPool({ max: 32, planeY: 0 });
    const n = pool.spawnBurst({
      origin: { x: 0, y: 1, z: 0 },
      spec: {
        count: 10,
        impulse: 4,
        lift: 2,
        life: 2,
        instanced: true,
        fx: "dust",
      },
      rand: () => 0.4,
    });
    expect(n).toBe(10);
    expect(pool.activeCount()).toBe(10);
    const cols = pool.colliders();
    expect(cols).toHaveLength(10);
    expect(cols[0]!.layer).toBe(HarvestLayer.DEBRIS);
    expect(cols[0]!.radius).toBeGreaterThan(0.05);
  });

  it("settles on ground with substeps (no tunnel)", () => {
    const pool = new DebrisPool({ max: 8, planeY: 0, gravity: 20, substeps: 4 });
    pool.spawnBurst({
      origin: { x: 0, y: 2, z: 0 },
      spec: {
        count: 3,
        impulse: 1,
        lift: 0.5,
        life: 5,
        instanced: true,
        fx: "leaf",
      },
      rand: () => 0.5,
    });
    for (let i = 0; i < 40; i++) pool.update(1 / 30);
    for (const c of pool.chunks) {
      if (!c.active) continue;
      expect(c.y).toBeGreaterThanOrEqual(c.radius - 0.02);
    }
  });

  it("respects terrain sample ground", () => {
    const pool = new DebrisPool({ max: 4, planeY: 0 });
    pool.spawnBurst({
      origin: { x: 0, y: 3, z: 0 },
      spec: {
        count: 1,
        impulse: 0.2,
        lift: 0.1,
        life: 4,
        instanced: true,
        fx: "spark",
      },
      rand: () => 0.5,
    });
    for (let i = 0; i < 60; i++) {
      pool.update(1 / 30, () => ({ groundY: 1.5 }));
    }
    const c = pool.chunks.find((x) => x.active)!;
    expect(c.y).toBeGreaterThanOrEqual(1.5 + c.radius - 0.05);
  });

  it("same harvest instance + hit index yields the same debris pose", () => {
    const spec = {
      count: 4,
      impulse: 3,
      lift: 1,
      life: 2,
      instanced: true,
      fx: "dust" as const,
    };
    const origin = { x: 1, y: 2, z: 3 };
    const a = new DebrisPool({ max: 8 });
    const b = new DebrisPool({ max: 8 });
    a.spawnBurst({
      origin,
      spec,
      instanceId: "hrvi_rock-a",
      locationId: "hrvl_cell",
      hitIndex: 2,
    });
    b.spawnBurst({
      origin,
      spec,
      instanceId: "hrvi_rock-a",
      locationId: "hrvl_cell",
      hitIndex: 2,
    });
    const ca = a.chunks.filter((c) => c.active);
    const cb = b.chunks.filter((c) => c.active);
    expect(ca).toHaveLength(4);
    expect(ca.map((c) => [c.x, c.y, c.z, c.vx])).toEqual(
      cb.map((c) => [c.x, c.y, c.z, c.vx]),
    );
    expect(ca[0]!.instanceId).toBe("hrvi_rock-a");
  });

  it("palette covers fx kinds", () => {
    for (const fx of ["leaf", "spark", "dust", "splash", "bone", "none"] as const) {
      expect(debrisPaletteForFx(fx).length).toBeGreaterThan(0);
    }
  });

  it("dig/mine rock debris uses small scale + pack mesh names", () => {
    const pool = new DebrisPool({ max: 32, planeY: 0 });
    const dig = ROCK_DEBRIS_SCALE_RANGES.dig;
    const n = pool.spawnBurst({
      origin: { x: 0, y: 1, z: 0 },
      spec: {
        count: 8,
        impulse: 3,
        lift: 1,
        life: 3,
        instanced: true,
        fx: "dust",
      },
      rockDebris: {
        scaleMin: dig.min,
        scaleMax: dig.max,
        pickMesh: rockDebrisPickMesh,
      },
      rand: () => 0.4,
    });
    expect(n).toBe(8);
    for (const c of pool.chunks.filter((x) => x.active)) {
      expect(c.scale).toBeGreaterThanOrEqual(dig.min - 0.001);
      expect(c.scale).toBeLessThanOrEqual(dig.max + 0.001);
      expect(c.packKey).toMatch(/70_stylized_rocks|stylised_rocks/);
      expect(c.meshName).toBeTruthy();
    }
  });
});
