import { describe, expect, it } from "vitest";
import type { CellChange } from "./sitePrep";
import {
  CAVE_MOUTH_BOTTOM_Y,
  DUNGEON_FLOOR_Y,
  OCEAN_MIN_CHUNK,
  oceanHeight,
  pickWorldSites,
  planSiteStamp,
  type WorldSite,
} from "./worldSites";

/* ---------- fixtures ---------- */

const WATER = 36;

function flatWorld(CHUNK: number, h: number, biomeVal = 0) {
  const heights = new Int32Array(CHUNK * CHUNK).fill(h);
  const biome = new Uint8Array(CHUNK * CHUNK).fill(biomeVal);
  return { heights, biome };
}

const heightAtOf =
  (heights: Int32Array, CHUNK: number) => (x: number, z: number) =>
    x < 0 || z < 0 || x >= CHUNK || z >= CHUNK ? null : heights[z * CHUNK + x];

/** Apply changes in order (last write wins — same as the engine) over flat
 *  terrain that is solid at y <= surfaceH. */
function makeSolid(changes: CellChange[], surfaceH: number) {
  const map = new Map<string, string | null>();
  for (const c of changes) map.set(`${c.x},${c.y},${c.z}`, c.type);
  return (x: number, y: number, z: number): boolean => {
    const v = map.get(`${x},${y},${z}`);
    if (v !== undefined) return v !== null;
    return y <= surfaceH;
  };
}

/** BFS over walkable positions (feet-level y: solid below, 3 air above),
 *  allowing orthogonal moves with a 1-block step up or down. */
function walkReachable(
  solid: (x: number, y: number, z: number) => boolean,
  start: { x: number; y: number; z: number },
  goal: (p: { x: number; y: number; z: number }) => boolean,
  bounds: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number },
): boolean {
  const standable = (x: number, y: number, z: number) =>
    solid(x, y - 1, z) && !solid(x, y, z) && !solid(x, y + 1, z) && !solid(x, y + 2, z);
  if (!standable(start.x, start.y, start.z)) return false;
  const seen = new Set<string>([`${start.x},${start.y},${start.z}`]);
  const queue = [start];
  while (queue.length) {
    const p = queue.shift()!;
    if (goal(p)) return true;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      for (const dy of [0, -1, 1]) {
        const nx = p.x + dx;
        const nz = p.z + dz;
        const ny = p.y + dy;
        if (nx < bounds.x0 || nx > bounds.x1 || nz < bounds.z0 || nz > bounds.z1)
          continue;
        if (ny < bounds.y0 || ny > bounds.y1) continue;
        const key = `${nx},${ny},${nz}`;
        if (seen.has(key) || !standable(nx, ny, nz)) continue;
        seen.add(key);
        queue.push({ x: nx, y: ny, z: nz });
      }
    }
  }
  return false;
}

/* ---------- ocean ---------- */

describe("oceanHeight", () => {
  it("leaves land untouched below the threshold", () => {
    for (const o of [0, 0.2, 0.4, 0.55]) {
      expect(oceanHeight(52, o, WATER)).toBe(52);
      expect(oceanHeight(10, o, WATER)).toBe(10);
    }
  });

  it("sinks deep-noise columns well below the water line", () => {
    const deep = oceanHeight(52, 1, WATER);
    expect(deep).toBeLessThanOrEqual(WATER - 6);
    expect(deep).toBeGreaterThanOrEqual(1);
  });

  it("never raises terrain, and is deterministic", () => {
    for (let i = 0; i <= 40; i++) {
      const o = i / 40;
      for (const h of [5, 30, 40, 60, 80]) {
        const a = oceanHeight(h, o, WATER);
        expect(a).toBeLessThanOrEqual(h);
        expect(a).toBeGreaterThanOrEqual(1);
        expect(oceanHeight(h, o, WATER)).toBe(a);
      }
    }
  });

  it("shore blend slopes monotonically deeper as noise grows", () => {
    let prev = Infinity;
    for (let i = 0; i <= 20; i++) {
      const o = 0.55 + (i / 20) * 0.2;
      const v = oceanHeight(52, o, WATER);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
  });

  it("only larger worlds opt in (threshold constant)", () => {
    expect(OCEAN_MIN_CHUNK).toBeGreaterThanOrEqual(128);
  });
});

/* ---------- selection ---------- */

describe("pickWorldSites", () => {
  const CHUNK = 64;
  const { heights, biome } = flatWorld(CHUNK, 44);

  it("is deterministic for the same seed", () => {
    const opts = { seed: 1234, CHUNK, heights, biome, WATER, avoid: [] };
    const a = pickWorldSites(opts);
    const b = pickWorldSites(opts);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
  });

  it("differs across seeds", () => {
    const a = pickWorldSites({ seed: 1, CHUNK, heights, biome, WATER, avoid: [] });
    const b = pickWorldSites({ seed: 2, CHUNK, heights, biome, WATER, avoid: [] });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it("places camps, dens and cave mouths on dry land away from avoid points", () => {
    const avoid = [{ x: 32, z: 32 }];
    const sites = pickWorldSites({ seed: 99, CHUNK, heights, biome, WATER, avoid });
    expect(sites.length).toBeGreaterThan(0);
    const minSep = Math.max(10, CHUNK * 0.12);
    for (const s of sites) {
      expect(s.y).toBeGreaterThan(WATER);
      expect(Math.abs(s.x - 32) + Math.abs(s.z - 32)).toBeGreaterThan(minSep);
      if (s.kind === "den") {
        expect(s.animal).toBeTruthy();
        expect(s.count).toBeGreaterThanOrEqual(2);
      }
      if (s.kind === "camp") expect(typeof s.hostile).toBe("boolean");
    }
  });

  it("scales site counts with world size", () => {
    const big = flatWorld(256, 44);
    const sites = pickWorldSites({
      seed: 7,
      CHUNK: 256,
      heights: big.heights,
      biome: big.biome,
      WATER,
      avoid: [],
    });
    const small = pickWorldSites({ seed: 7, CHUNK, heights, biome, WATER, avoid: [] });
    expect(sites.length).toBeGreaterThan(small.length);
    expect(sites.filter((s) => s.kind === "dungeonEntrance").length).toBe(2);
  });

  it("keeps deep-carving sites extra-far from carved cavern anchors", () => {
    const big = flatWorld(128, 44);
    const caverns = [
      { x: 32, z: 32 },
      { x: 64, z: 96 },
      { x: 96, z: 48 },
    ];
    const sites = pickWorldSites({
      seed: 11,
      CHUNK: 128,
      heights: big.heights,
      biome: big.biome,
      WATER,
      avoid: [],
      avoidUnderground: caverns,
    });
    const minSep = Math.max(10, 128 * 0.12);
    for (const s of sites) {
      if (s.kind !== "caveMouth" && s.kind !== "dungeonEntrance") continue;
      const extra = s.kind === "dungeonEntrance" ? 22 : 14;
      for (const c of caverns)
        expect(Math.abs(c.x - s.x) + Math.abs(c.z - s.z)).toBeGreaterThan(
          minSep + extra,
        );
    }
  });

  it("skips flooded ground", () => {
    const wet = flatWorld(CHUNK, WATER - 2);
    const sites = pickWorldSites({
      seed: 5,
      CHUNK,
      heights: wet.heights,
      biome: wet.biome,
      WATER,
      avoid: [],
    });
    expect(sites).toEqual([]);
  });
});

/* ---------- stamps ---------- */

describe("planSiteStamp", () => {
  const CHUNK = 64;
  const SURF = 44;
  const { heights } = flatWorld(CHUNK, SURF);
  const heightAt = heightAtOf(heights, CHUNK);

  it("is deterministic for the same site + seed", () => {
    const site: WorldSite = { kind: "dungeonEntrance", x: 32, z: 32, y: SURF };
    const a = planSiteStamp(site, heightAt, WATER, 42);
    const b = planSiteStamp(site, heightAt, WATER, 42);
    expect(a).toEqual(b);
  });

  it("camp: levels a pad at the surface and raises a tent + seats", () => {
    const site: WorldSite = { kind: "camp", x: 30, z: 30, y: SURF, hostile: true };
    const stamp = planSiteStamp(site, heightAt, WATER, 42);
    expect(stamp.padY).toBe(SURF);
    expect(stamp.padCells.length).toBeGreaterThan(0);
    const planks = stamp.changes.filter((c) => c.type === "woodPlanks");
    expect(planks.length).toBeGreaterThanOrEqual(10);
    for (const c of planks) expect(c.y).toBeGreaterThan(SURF);
    expect(stamp.changes.some((c) => c.type === "log")).toBe(true);
  });

  it("den: builds a stone shelter above the pad", () => {
    const site: WorldSite = {
      kind: "den",
      x: 20,
      z: 40,
      y: SURF,
      animal: "wolf",
      count: 3,
    };
    const stamp = planSiteStamp(site, heightAt, WATER, 42);
    expect(stamp.padY).toBe(SURF);
    const stones = stamp.changes.filter((c) => c.type === "stone");
    expect(stones.length).toBeGreaterThanOrEqual(10);
    // roof overhang exists above the walls
    expect(stones.some((c) => c.y === SURF + 3)).toBe(true);
  });

  it("cave mouth: stairwell is walk-connected from the surface to the bottom chamber", () => {
    const site: WorldSite = { kind: "caveMouth", x: 32, z: 32, y: SURF };
    const stamp = planSiteStamp(site, heightAt, WATER, 42);
    expect(stamp.bottom).toEqual({ x: 32, z: 32, y: CAVE_MOUTH_BOTTOM_Y });
    const solid = makeSolid(stamp.changes, SURF);
    // first step: a standable stair cell one below the surface walking level
    let start: { x: number; y: number; z: number } | null = null;
    for (let dz = -2; dz <= 2 && !start; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const x = 32 + dx;
        const z = 32 + dz;
        const y = SURF; // walking level of the first step (floor at SURF-1)
        if (
          solid(x, y - 1, z) &&
          !solid(x, y, z) &&
          !solid(x, y + 1, z) &&
          !solid(x, y + 2, z)
        ) {
          start = { x, y, z };
          break;
        }
      }
    expect(start).not.toBeNull();
    const reached = walkReachable(
      solid,
      start!,
      (p) => p.y <= CAVE_MOUTH_BOTTOM_Y,
      { x0: 24, x1: 40, z0: 24, z1: 40, y0: CAVE_MOUTH_BOTTOM_Y - 1, y1: SURF + 2 },
    );
    expect(reached).toBe(true);
  });

  it("dungeon entrance: brick-lined rooms at depth, all walk-connected", () => {
    const site: WorldSite = { kind: "dungeonEntrance", x: 32, z: 32, y: SURF };
    const stamp = planSiteStamp(site, heightAt, WATER, 42);
    expect(stamp.rooms).toHaveLength(3);
    for (const r of stamp.rooms!) expect(r.y).toBe(DUNGEON_FLOOR_Y);
    // brick lining present: floors + rim walls
    expect(stamp.changes.some((c) => c.type === "brickDark")).toBe(true);
    expect(stamp.changes.some((c) => c.type === "brickGrey")).toBe(true);
    const solid = makeSolid(stamp.changes, SURF);
    const bounds = {
      x0: 32 - 18,
      x1: 32 + 18,
      z0: 32 - 18,
      z1: 32 + 18,
      y0: DUNGEON_FLOOR_Y - 1,
      y1: SURF + 2,
    };
    // surface pad → main hall via the spiral stair
    const downOk = walkReachable(
      solid,
      { x: 32 + 3, y: SURF + 1, z: 32 + 3 }, // on the stone forecourt pad
      (p) => p.x === 32 && p.z === 32 && p.y === DUNGEON_FLOOR_Y,
      bounds,
    );
    expect(downOk).toBe(true);
    // main hall → each side chamber through the corridors
    for (const room of stamp.rooms!.slice(1)) {
      const ok = walkReachable(
        solid,
        { x: 32, y: DUNGEON_FLOOR_Y, z: 32 },
        (p) => p.x === room.x && p.z === room.z && p.y === room.y,
        bounds,
      );
      expect(ok).toBe(true);
    }
  });

  it("keeps every carve above the world floor / lava-safe band", () => {
    const site: WorldSite = { kind: "dungeonEntrance", x: 32, z: 32, y: SURF };
    const stamp = planSiteStamp(site, heightAt, WATER, 42);
    for (const c of stamp.changes) expect(c.y).toBeGreaterThan(-44); // LAVA_LEVEL
  });
});
