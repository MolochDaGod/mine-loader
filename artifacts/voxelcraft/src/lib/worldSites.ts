/* =====================================================
   WORLD SITES (pure logic — no THREE, no engine)
   Seed-driven "points of interest" layer for the procedural
   open world: bandit/traveler CAMPS, animal DENS, walkable
   CAVE MOUTHS that descend into the underground realm, and
   rare DUNGEON ENTRANCES that stair down to brick-lined rooms.

   Two pure stages, both deterministic from the world seed so
   every co-op/lobby client generates identical worlds:

   1. pickWorldSites  → chooses site positions by biome /
      flatness / spacing rules (away from villages + enemy
      zones and each other).
   2. planSiteStamp   → turns one site into concrete per-cell
      terrain changes (level a pad, raise a shelter mound,
      carve a spiral stairwell + rooms) plus the cells the
      site occupies (scatter suppression) and any spawn
      anchors (stair bottom, dungeon rooms).

   The engine applies `changes` to its colMap during genWorld
   (procedural mutation, NOT blockEdits — see site-prep rules)
   and spawns props/foes/animals per site kind in
   populateModels. Also exports the OCEAN height shaping
   helper used to sink large deep-water basins into bigger
   worlds.
===================================================== */

import type { CellChange } from "./sitePrep";

/* Same xorshift PRNG as the engine (kept local so this module stays
   engine-free and headlessly testable). */
function PRNG(seed: number): () => number {
  let s = (seed ^ 0xdeadbeef) >>> 0 || 1;
  return function () {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export type WorldSiteKind = "camp" | "den" | "caveMouth" | "dungeonEntrance";

export interface WorldSite {
  kind: WorldSiteKind;
  x: number;
  z: number;
  /** surface height at the site centre when picked */
  y: number;
  /** camp only: hostile bandit camp (foes) vs neutral traveler camp */
  hostile?: boolean;
  /** den only: which animal lives here + how many */
  animal?: string;
  count?: number;
  /** caveMouth / dungeonEntrance: filled in by planSiteStamp */
  bottom?: { x: number; z: number; y: number };
  /** dungeonEntrance: carved room anchors (entities stand at y) */
  rooms?: { x: number; z: number; y: number }[];
}

export interface SiteCell {
  x: number;
  z: number;
}

export interface SiteStamp {
  /** per-cell terrain mutations (type null = clear the cell) */
  changes: CellChange[];
  /** cells the site claims so scatter props/NPCs stay out */
  cells: SiteCell[];
  /** pad surface level — sync `heights` for padCells so spawns land on it */
  padY: number | null;
  padCells: SiteCell[];
  bottom?: { x: number; z: number; y: number };
  rooms?: { x: number; z: number; y: number }[];
}

export type HeightAt = (x: number, z: number) => number | null;

/* ---------------- OCEAN ---------------- */

/** Worlds at least this wide get the ocean mask pass. */
export const OCEAN_MIN_CHUNK = 128;

/**
 * Ocean height shaping: given the terrain height `h` and a low-frequency
 * ocean-noise sample `o` (0..1), sink the column into a deep basin where the
 * noise exceeds the ocean threshold. The smooth blend band produces sloping
 * seafloor + natural beach transitions at the shore (the existing beach biome
 * band picks them up automatically). Never raises terrain.
 */
export function oceanHeight(h: number, o: number, WATER: number): number {
  const t = (o - 0.55) / 0.12; // <=0 land … >=1 deep basin
  if (t <= 0) return h;
  const s = Math.min(1, t);
  const sm = s * s * (3 - 2 * s); // smoothstep
  const floor = WATER - 6 - sm * 12; // shelf ≈ WATER-6 → basin ≈ WATER-18
  return Math.min(h, Math.max(1, Math.round(h * (1 - sm) + floor * sm)));
}

/* ---------------- SELECTION ---------------- */

/** Depth (walking level) the cave-mouth stairwell descends to — inside the
 *  underground realm band so the shaft joins the aggressively-carved caves. */
export const CAVE_MOUTH_BOTTOM_Y = -20;
/** Walking level of the dungeon-entrance room cluster (above the lava line). */
export const DUNGEON_FLOOR_Y = -36;

export interface SitePickOptions {
  seed: number;
  CHUNK: number;
  heights: Int32Array;
  /** 0 plains, 1 forest, 2 mountain, 3 beach */
  biome: Uint8Array;
  WATER: number;
  /** village + enemy-zone centres to keep clear of */
  avoid: { x: number; z: number }[];
  /** carved underground cavern/shaft anchors — cave mouths and dungeon
   *  entrances keep EXTRA distance from these so their deep carves can
   *  never intersect the guaranteed cavern rooms or centre shafts */
  avoidUnderground?: { x: number; z: number }[];
}

const DEN_ANIMALS: Record<number, string[]> = {
  0: ["cheetah", "rhino", "buffalo"], // plains
  1: ["wolf", "raccoon", "owl"], // forest
  2: ["wolf", "horse"], // mountain
};

function flatness(
  heights: Int32Array,
  CHUNK: number,
  cx: number,
  cz: number,
  rad: number,
): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let dz = -rad; dz <= rad; dz++)
    for (let dx = -rad; dx <= rad; dx++) {
      const x = cx + dx;
      const z = cz + dz;
      if (x < 0 || z < 0 || x >= CHUNK || z >= CHUNK) continue;
      const h = heights[z * CHUNK + x];
      if (h < min) min = h;
      if (h > max) max = h;
    }
  return { min, max };
}

/**
 * Deterministically pick world sites. Density scales with world size the same
 * way villages do (`CHUNK / 64` steps); dungeon entrances are rare — small
 * worlds only get one about half the time, big worlds get one or two.
 */
export function pickWorldSites(opts: SitePickOptions): WorldSite[] {
  const { seed, CHUNK, heights, biome, WATER, avoid } = opts;
  const avoidDeep = opts.avoidUnderground ?? [];
  const rng = PRNG(seed + 424242);
  const sites: WorldSite[] = [];
  const want = (n: number) => Math.max(1, Math.round((CHUNK / 64) * n));
  const minSep = Math.max(10, CHUNK * 0.12);
  const farFrom = (
    list: { x: number; z: number }[],
    x: number,
    z: number,
    d: number,
  ) => list.every((p) => Math.abs(p.x - x) + Math.abs(p.z - z) > d);

  const tryPick = (
    n: number,
    margin: number,
    accept: (x: number, z: number, idx: number) => WorldSite | null,
  ) => {
    if (CHUNK < margin * 2 + 4) return;
    let attempts = 0;
    let found = 0;
    while (found < n && attempts < 400) {
      attempts++;
      const x = margin + Math.floor(rng() * (CHUNK - margin * 2));
      const z = margin + Math.floor(rng() * (CHUNK - margin * 2));
      if (!farFrom(avoid, x, z, minSep) || !farFrom(sites, x, z, minSep * 0.8))
        continue;
      const site = accept(x, z, z * CHUNK + x);
      if (!site) continue;
      sites.push(site);
      found++;
    }
  };

  // CAMPS — flat dry land in plains/forest
  tryPick(want(1.2), 6, (x, z, idx) => {
    const h = heights[idx];
    const b = biome[idx];
    if (h <= WATER + 1 || (b !== 0 && b !== 1)) return null;
    const f = flatness(heights, CHUNK, x, z, 3);
    if (f.max - f.min > 3 || f.min <= WATER) return null;
    return { kind: "camp", x, z, y: h, hostile: rng() < 0.6 };
  });

  // DENS — flat-ish land, animal picked by biome
  tryPick(want(1.2), 6, (x, z, idx) => {
    const h = heights[idx];
    const b = biome[idx];
    const pool = DEN_ANIMALS[b];
    if (h <= WATER + 1 || !pool) return null;
    const f = flatness(heights, CHUNK, x, z, 3);
    if (f.max - f.min > 4 || f.min <= WATER) return null;
    return {
      kind: "den",
      x,
      z,
      y: h,
      animal: pool[Math.floor(rng() * pool.length)],
      count: 2 + Math.floor(rng() * 3),
    };
  });

  // CAVE MOUTHS — dry ground with the whole shaft footprint above water,
  // held clear of carved cavern rooms/shafts (mouth footprint ~4 + cavern
  // room radius ≤7 → 14 extra cells of Manhattan separation is safe)
  tryPick(want(1.2), 8, (x, z, idx) => {
    const h = heights[idx];
    if (h <= WATER + 3) return null;
    if (!farFrom(avoidDeep, x, z, minSep + 14)) return null;
    const f = flatness(heights, CHUNK, x, z, 4);
    if (f.min <= WATER + 1) return null;
    return { kind: "caveMouth", x, z, y: h };
  });

  // DUNGEON ENTRANCES — rare; some worlds have none
  const nDungeons =
    CHUNK >= 256 ? 2 : rng() < (CHUNK >= 96 ? 0.75 : 0.5) ? 1 : 0;
  if (nDungeons > 0)
    tryPick(nDungeons, 16, (x, z, idx) => {
      const h = heights[idx];
      if (h <= WATER + 2) return null;
      // side chambers reach ~15 cells out + cavern room radius ≤7 → keep
      // at least 22 extra cells from any carved cavern anchor
      if (!farFrom(avoidDeep, x, z, minSep + 22)) return null;
      const f = flatness(heights, CHUNK, x, z, 4);
      if (f.max - f.min > 5 || f.min <= WATER) return null;
      return { kind: "dungeonEntrance", x, z, y: h };
    });

  return sites;
}

/* ---------------- STAMPS ---------------- */

function levelPad(
  changes: CellChange[],
  cells: SiteCell[],
  padCells: SiteCell[],
  heightAt: HeightAt,
  cx: number,
  cz: number,
  rad: number,
  padY: number,
  capType: string,
) {
  for (let dz = -rad; dz <= rad; dz++)
    for (let dx = -rad; dx <= rad; dx++) {
      if (Math.hypot(dx, dz) > rad + 0.4) continue;
      const x = cx + dx;
      const z = cz + dz;
      const h = heightAt(x, z);
      if (h == null) continue;
      cells.push({ x, z });
      padCells.push({ x, z });
      if (h > padY) {
        for (let y = padY + 1; y <= h; y++)
          changes.push({ x, y, z, type: null });
        changes.push({ x, y: padY, z, type: capType });
      } else if (h < padY) {
        for (let y = h + 1; y < padY; y++)
          changes.push({ x, y, z, type: "dirt" });
        changes.push({ x, y: padY, z, type: capType });
      }
      // clear vegetation / overhangs above the pad
      for (let y = Math.max(h, padY) + 1; y <= padY + 8; y++)
        changes.push({ x, y, z, type: null });
    }
}

function planCamp(site: WorldSite, heightAt: HeightAt, WATER: number): SiteStamp {
  const changes: CellChange[] = [];
  const cells: SiteCell[] = [];
  const padCells: SiteCell[] = [];
  const padY = Math.max(WATER + 1, site.y);
  levelPad(changes, cells, padCells, heightAt, site.x, site.z, 4, padY, "grass");

  // small voxel A-frame tent, open toward the campfire (+x side)
  const tx0 = site.x - 3;
  const tz = site.z;
  for (let i = 0; i < 3; i++) {
    const x = tx0 + i;
    changes.push({ x, y: padY + 1, z: tz - 1, type: "woodPlanks" });
    changes.push({ x, y: padY + 1, z: tz + 1, type: "woodPlanks" });
    changes.push({ x, y: padY + 2, z: tz, type: "woodPlanks" });
  }
  changes.push({ x: tx0, y: padY + 1, z: tz, type: "woodPlanks" }); // back wall

  // log seats around the fire pit
  changes.push({ x: site.x + 1, y: padY + 1, z: site.z - 2, type: "log" });
  changes.push({ x: site.x + 2, y: padY + 1, z: site.z + 2, type: "log" });

  return { changes, cells, padY, padCells };
}

function planDen(site: WorldSite, heightAt: HeightAt, WATER: number): SiteStamp {
  const changes: CellChange[] = [];
  const cells: SiteCell[] = [];
  const padCells: SiteCell[] = [];
  const padY = Math.max(WATER + 1, site.y);
  levelPad(changes, cells, padCells, heightAt, site.x, site.z, 3, padY, "dirt");

  // C-shaped rock shelter opening toward +x: walls…
  const walls: [number, number][] = [
    [-2, -1],
    [-2, 0],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [0, -2],
    [0, 2],
  ];
  for (const [dx, dz] of walls) {
    for (let y = padY + 1; y <= padY + 2; y++)
      changes.push({ x: site.x + dx, y, z: site.z + dz, type: "stone" });
  }
  // …and a partial stone roof over the back half (the burrow overhang)
  const roof: [number, number][] = [
    [-2, -1],
    [-2, 0],
    [-2, 1],
    [-1, -1],
    [-1, 0],
    [-1, 1],
  ];
  for (const [dx, dz] of roof)
    changes.push({ x: site.x + dx, y: padY + 3, z: site.z + dz, type: "stone" });

  return { changes, cells, padY, padCells };
}

/** Clockwise perimeter walk of the radius-2 square ring (16 orthogonally
 *  adjacent cells) — the spiral stair path. */
const RING: [number, number][] = [
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 2],
  [0, 2],
  [-1, 2],
  [-2, 2],
  [-2, 1],
  [-2, 0],
  [-2, -1],
  [-2, -2],
  [-1, -2],
  [0, -2],
  [1, -2],
  [2, -2],
  [2, -1],
];
/** Companion inner cell (radius-1) for each ring cell → 2-wide stairs. */
const innerOf = (dx: number, dz: number): [number, number] => [
  Math.max(-1, Math.min(1, dx)),
  Math.max(-1, Math.min(1, dz)),
];

/**
 * Carve a walkable spiral stairwell around a 1×1 core from the surface down
 * to `bottomWalkY` (the walking level at the bottom): each step's floor block
 * drops one Y per cell with 3 blocks of clearance, so the player can walk in
 * (and jump back up) without digging. Steps near the surface clear all the way
 * up so the opening is visible from above.
 */
function carveSpiral(
  changes: CellChange[],
  cells: SiteCell[],
  cx: number,
  cz: number,
  surfaceH: number,
  bottomWalkY: number,
  floorBlock: string,
) {
  for (let dz = -3; dz <= 3; dz++)
    for (let dx = -3; dx <= 3; dx++) cells.push({ x: cx + dx, z: cz + dz });
  const steps = surfaceH - bottomWalkY; // fy runs surfaceH-1 … bottomWalkY-1
  for (let i = 0; i < steps; i++) {
    const [rdx, rdz] = RING[i % RING.length];
    const [idx_, idz] = innerOf(rdx, rdz);
    const fy = surfaceH - 1 - i;
    for (const [dx, dz] of [
      [rdx, rdz],
      [idx_, idz],
    ]) {
      const x = cx + dx;
      const z = cz + dz;
      changes.push({ x, y: fy, z, type: floorBlock });
      const clearTop = fy + 3 >= surfaceH - 2 ? surfaceH + 2 : fy + 3;
      for (let y = fy + 1; y <= clearTop; y++)
        changes.push({ x, y, z, type: null });
    }
  }
}

/** Hollow out a round room: floor cap at floorY-1, open floorY..floorY+hgt,
 *  optional brick-lined rim walls (dungeon style). */
function carveRoomPlan(
  changes: CellChange[],
  cx: number,
  cz: number,
  floorY: number,
  rad: number,
  hgt: number,
  floorBlock: string,
  wallBlock: string | null,
) {
  for (let dz = -rad; dz <= rad; dz++)
    for (let dx = -rad; dx <= rad; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > rad) continue;
      const x = cx + dx;
      const z = cz + dz;
      for (let y = floorY; y <= floorY + hgt; y++)
        changes.push({ x, y, z, type: null });
      changes.push({ x, y: floorY - 1, z, type: floorBlock });
      if (wallBlock && d > rad - 1.2)
        for (let y = floorY; y <= floorY + hgt; y++)
          changes.push({ x, y, z, type: wallBlock });
    }
}

function planCaveMouth(site: WorldSite, heightAt: HeightAt): SiteStamp {
  const changes: CellChange[] = [];
  const cells: SiteCell[] = [];
  const surfaceH = heightAt(site.x, site.z) ?? site.y;
  const bottomY = CAVE_MOUTH_BOTTOM_Y;
  // bottom chamber first, then the spiral — the stair floors re-fill their
  // ring inside the chamber so the last steps walk down INTO it (later
  // changes override earlier ones when the engine applies them in order)
  carveRoomPlan(changes, site.x, site.z, bottomY, 4, 4, "deep", null);
  carveSpiral(changes, cells, site.x, site.z, surfaceH, bottomY, "stone");
  return {
    changes,
    cells,
    padY: null,
    padCells: [],
    bottom: { x: site.x, z: site.z, y: bottomY },
  };
}

function planDungeonEntrance(
  site: WorldSite,
  heightAt: HeightAt,
  WATER: number,
  seed: number,
): SiteStamp {
  const changes: CellChange[] = [];
  const cells: SiteCell[] = [];
  const padCells: SiteCell[] = [];
  const rng = PRNG(seed + site.x * 31 + site.z * 7);
  const padY = Math.max(WATER + 1, site.y);
  // stone forecourt pad around the shaft opening
  levelPad(changes, cells, padCells, heightAt, site.x, site.z, 5, padY, "stone");

  const floorY = DUNGEON_FLOOR_Y;

  // brick-lined room cluster: a main hall + two opposite side chambers.
  // Carve order matters (later changes override earlier ones): rooms first,
  // then the spiral stair (its floors rebuild the steps down into the hall),
  // then corridors last so they punch clean doorways through both brick rims.
  const rooms: { x: number; z: number; y: number }[] = [];
  carveRoomPlan(changes, site.x, site.z, floorY, 5, 4, "brickDark", "brickGrey");
  rooms.push({ x: site.x, z: site.z, y: floorY });
  const firstDir = Math.floor(rng() * 4);
  const DIRS: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const sideDirs: [number, number][] = [];
  for (let r = 0; r < 2; r++) {
    const [ddx, ddz] = DIRS[(firstDir + r * 2) % 4]; // opposite sides
    const rx = site.x + ddx * 11;
    const rz = site.z + ddz * 11;
    carveRoomPlan(changes, rx, rz, floorY, 4, 4, "brickDark", "brickGrey");
    rooms.push({ x: rx, z: rz, y: floorY });
    sideDirs.push([ddx, ddz]);
  }

  carveSpiral(changes, cells, site.x, site.z, padY, floorY, "brickGrey");

  // corridors: span both room rims (main rim ends at r=5, side rim starts
  // at distance 11-4) so the walk from hall to chamber is fully open
  for (const [ddx, ddz] of sideDirs) {
    for (let step = 4; step <= 8; step++) {
      for (let w = -1; w <= 1; w++) {
        const x = site.x + ddx * step + (ddz !== 0 ? w : 0);
        const z = site.z + ddz * step + (ddx !== 0 ? w : 0);
        for (let y = floorY; y <= floorY + 3; y++)
          changes.push({ x, y, z, type: null });
        changes.push({ x, y: floorY - 1, z, type: "brickDark" });
      }
    }
  }

  return {
    changes,
    cells,
    padY,
    padCells,
    bottom: { x: site.x, z: site.z, y: floorY },
    rooms,
  };
}

/** Plan the terrain stamp for one picked site (pure dispatch). */
export function planSiteStamp(
  site: WorldSite,
  heightAt: HeightAt,
  WATER: number,
  seed: number,
): SiteStamp {
  switch (site.kind) {
    case "camp":
      return planCamp(site, heightAt, WATER);
    case "den":
      return planDen(site, heightAt, WATER);
    case "caveMouth":
      return planCaveMouth(site, heightAt);
    case "dungeonEntrance":
      return planDungeonEntrance(site, heightAt, WATER, seed);
  }
}
