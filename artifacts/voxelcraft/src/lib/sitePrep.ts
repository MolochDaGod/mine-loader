/* =====================================================
   SITE PREPARATION (pure logic — no THREE, no engine)
   Shared by BOTH the procedural village placer and the editor's
   "prepare site" placement flow:

   1. footprint  → which integer ground cells a structure covers at a
                   snapped 90° rotation
   2. pad level  → the terrain height the site is levelled to (median of
                   the footprint's height samples, clamped above water)
   3. plan       → the concrete per-cell fill/cut changes that level the
                   pad, skirt its edges, and clear the door approach
   4. door yaw   → scores the four 90° rotations so the door faces the
                   most open, walkable ground

   Everything is plain data in/out so it can be unit-tested headlessly
   (sitePrep.test.ts) and consumed by voxelEngine without duplication.
===================================================== */

import type { StructureMeta } from "@workspace/asset-catalog";

/** Samples the world's top SOLID block Y at a column, or null when the
 *  column is outside the world (treated as unwalkable by scoring). */
export type HeightSampler = (x: number, z: number) => number | null;

export interface CellChange {
  x: number;
  y: number;
  z: number;
  /** block type to set, or null to clear the cell */
  type: string | null;
}

export interface CellRect {
  x0: number;
  z0: number;
  x1: number; // inclusive
  z1: number; // inclusive
}

export interface SitePlan {
  /** chosen quarter-turn count (0..3) and the equivalent engine yaw */
  yawQ: number;
  yaw: number;
  /** the level the pad's top surface sits at (structure stands on padY+1) */
  padY: number;
  /** footprint cells (inclusive rect) after rotation */
  rect: CellRect;
  /** every fill/cut needed to level the site (footprint + skirt + approach) */
  changes: CellChange[];
  /** all cells the site occupies (footprint + door approach) — used to stop
   *  scatter props/NPCs/animals from spawning back inside the site */
  cells: { x: number; z: number }[];
  /** door approach rect (empty when the structure has no door meta) */
  approach: CellRect | null;
  /** the door's world-side outward direction after rotation */
  doorDir: { dx: number; dz: number } | null;
}

export interface SitePrepOptions {
  /** block used for the pad's top surface (default "grass") */
  capType?: string;
  /** block used to fill below the surface (default "dirt") */
  fillType?: string;
  /** how deep the cleared approach strip extends out from the door (cells) */
  approachDepth?: number;
  /** how wide the cleared approach strip is (cells, centred on the door) */
  approachWidth?: number;
  /** extra clearance cut above the pad so vegetation/overhangs are removed */
  clearHeight?: number;
}

const DEFAULTS = {
  capType: "grass",
  fillType: "dirt",
  approachDepth: 4,
  approachWidth: 3,
  clearHeight: 12,
};

/** Hard cap so bad metadata can never ask the engine to flatten a huge area. */
export const MAX_FOOTPRINT_SIDE = 64;

/** Rotate a local (dx,dz) direction/offset by `yawQ` quarter turns using the
 *  engine's THREE.js yaw convention (positive yaw maps +z → +x, +x → -z). */
export function rotateQuarter(
  dx: number,
  dz: number,
  yawQ: number,
): { dx: number; dz: number } {
  let x = dx,
    z = dz;
  for (let i = 0; i < ((yawQ % 4) + 4) % 4; i++) {
    const nx = z;
    const nz = -x;
    x = nx;
    z = nz;
  }
  // + 0 normalises -0 → 0 so results compare cleanly
  return { dx: x + 0 === 0 ? 0 : x, dz: z + 0 === 0 ? 0 : z };
}

/** Footprint dimensions after a quarter-turn rotation (odd turns swap w/d). */
export function rotatedFootprint(
  fp: { w: number; d: number },
  yawQ: number,
): { w: number; d: number } {
  const w = Math.min(MAX_FOOTPRINT_SIDE, Math.max(1, Math.round(fp.w)));
  const d = Math.min(MAX_FOOTPRINT_SIDE, Math.max(1, Math.round(fp.d)));
  return yawQ % 2 === 0 ? { w, d } : { w: d, d: w };
}

/** Inclusive cell rect covered by a footprint centred on cell (cx, cz). */
export function footprintRect(
  cx: number,
  cz: number,
  fp: { w: number; d: number },
  yawQ: number,
): CellRect {
  const { w, d } = rotatedFootprint(fp, yawQ);
  const x0 = Math.round(cx) - Math.floor((w - 1) / 2);
  const z0 = Math.round(cz) - Math.floor((d - 1) / 2);
  return { x0, z0, x1: x0 + w - 1, z1: z0 + d - 1 };
}

/** Inverse of footprintRect for a stored prop position: props placed by site
 *  prep sit at the rect's TRUE centre ((x0+x1+1)/2), which is fractional for
 *  odd footprints and integer for even ones — so reconstructing the rect from
 *  the centre must NOT floor the position onto a cell first. Given the centre
 *  and the rotated dims, x0 = round(px - w/2) recovers the exact rect for
 *  both parities. */
export function rectFromCenter(
  px: number,
  pz: number,
  fp: { w: number; d: number },
  yawQ: number,
): CellRect {
  const { w, d } = rotatedFootprint(fp, yawQ);
  const x0 = Math.round(px - w / 2);
  const z0 = Math.round(pz - d / 2);
  return { x0, z0, x1: x0 + w - 1, z1: z0 + d - 1 };
}

/** Median of the footprint's height samples, clamped to stay above water so a
 *  levelled site never sinks a building's floor into a lake. Null samples
 *  (out-of-world columns) are ignored. */
export function choosePadLevel(
  samples: (number | null)[],
  waterLevel: number,
): number {
  const hs = samples.filter((s): s is number => s != null).sort((a, b) => a - b);
  if (hs.length === 0) return waterLevel + 1;
  const median = hs[Math.floor(hs.length / 2)];
  return Math.max(waterLevel + 1, median);
}

const SIDE_DIR: Record<StructureMeta["door"]["side"], { dx: number; dz: number }> = {
  "+x": { dx: 1, dz: 0 },
  "-x": { dx: -1, dz: 0 },
  "+z": { dx: 0, dz: 1 },
  "-z": { dx: 0, dz: -1 },
};

/** World-space door cell (on the footprint edge) + outward direction after
 *  rotating the structure by yawQ quarter turns around its centre. */
export function doorPlacement(
  cx: number,
  cz: number,
  fp: { w: number; d: number },
  door: StructureMeta["door"],
  yawQ: number,
): { x: number; z: number; dir: { dx: number; dz: number } } {
  const w = Math.min(MAX_FOOTPRINT_SIDE, Math.max(1, Math.round(fp.w)));
  const d = Math.min(MAX_FOOTPRINT_SIDE, Math.max(1, Math.round(fp.d)));
  const side = SIDE_DIR[door.side];
  // local door offset from the footprint centre (float, cell units)
  const lx = side.dx !== 0 ? (side.dx * (w - 1)) / 2 : door.offset;
  const lz = side.dz !== 0 ? (side.dz * (d - 1)) / 2 : door.offset;
  const r = rotateQuarter(lx, lz, yawQ);
  const dir = rotateQuarter(side.dx, side.dz, yawQ);
  return {
    x: Math.round(cx + r.dx),
    z: Math.round(cz + r.dz),
    dir,
  };
}

/** The cleared/scored approach strip just outside the door. */
export function approachRect(
  doorX: number,
  doorZ: number,
  dir: { dx: number; dz: number },
  depth: number,
  width: number,
): CellRect {
  const half = Math.floor(width / 2);
  if (dir.dx !== 0) {
    const x0 = dir.dx > 0 ? doorX + 1 : doorX - depth;
    const x1 = dir.dx > 0 ? doorX + depth : doorX - 1;
    return { x0, z0: doorZ - half, x1, z1: doorZ + half };
  }
  const z0 = dir.dz > 0 ? doorZ + 1 : doorZ - depth;
  const z1 = dir.dz > 0 ? doorZ + depth : doorZ - 1;
  return { x0: doorX - half, z0, x1: doorX + half, z1 };
}

/** Walkability score of an approach strip relative to the pad level: flat,
 *  dry ground scores high; water, cliffs, and out-of-world columns score low.
 *  Cells nearer the door weigh more than cells further out. */
export function doorApproachScore(
  heightAt: HeightSampler,
  waterLevel: number,
  padY: number,
  rect: CellRect,
  dir: { dx: number; dz: number },
): number {
  let score = 0;
  for (let z = rect.z0; z <= rect.z1; z++)
    for (let x = rect.x0; x <= rect.x1; x++) {
      const h = heightAt(x, z);
      // distance (in cells) out from the door edge → nearest cells matter most
      const out = dir.dx !== 0
        ? Math.abs(x - (dir.dx > 0 ? rect.x0 : rect.x1))
        : Math.abs(z - (dir.dz > 0 ? rect.z0 : rect.z1));
      const weight = 1 / (1 + out);
      if (h == null) {
        score -= 3 * weight; // off the edge of the world
        continue;
      }
      if (h <= waterLevel) {
        score -= 3 * weight; // door would open onto water
        continue;
      }
      const dh = Math.abs(h - padY);
      if (dh === 0) score += 1.5 * weight;
      else if (dh === 1) score += 0.75 * weight;
      else if (dh === 2) score -= 0.75 * weight;
      else score -= 2 * weight; // cliff face / deep pit
    }
  return score;
}

/** Try all four 90° rotations and pick the one whose door faces the most
 *  walkable open ground. Ties resolve to the lowest yawQ (deterministic). */
export function chooseDoorYaw(
  heightAt: HeightSampler,
  waterLevel: number,
  cx: number,
  cz: number,
  meta: StructureMeta,
  opts?: SitePrepOptions,
): { yawQ: number; score: number } {
  const o = { ...DEFAULTS, ...opts };
  let best = { yawQ: 0, score: -Infinity };
  for (let yawQ = 0; yawQ < 4; yawQ++) {
    const rect = footprintRect(cx, cz, meta.footprint, yawQ);
    const samples: (number | null)[] = [];
    for (let z = rect.z0; z <= rect.z1; z++)
      for (let x = rect.x0; x <= rect.x1; x++) samples.push(heightAt(x, z));
    const padY = choosePadLevel(samples, waterLevel);
    const door = doorPlacement(cx, cz, meta.footprint, meta.door, yawQ);
    const app = approachRect(
      door.x,
      door.z,
      door.dir,
      o.approachDepth,
      o.approachWidth,
    );
    const score = doorApproachScore(heightAt, waterLevel, padY, app, door.dir);
    if (score > best.score) best = { yawQ, score };
  }
  return best;
}

function levelColumn(
  changes: CellChange[],
  x: number,
  z: number,
  h: number,
  padY: number,
  capType: string,
  fillType: string,
  clearHeight: number,
) {
  if (h > padY) {
    // cut down to the pad, then re-cap the new surface
    for (let y = padY + 1; y <= h; y++) changes.push({ x, y, z, type: null });
    changes.push({ x, y: padY, z, type: capType });
  } else if (h < padY) {
    // fill up to the pad
    for (let y = h + 1; y < padY; y++) changes.push({ x, y, z, type: fillType });
    changes.push({ x, y: padY, z, type: capType });
  } else {
    // already level — still clear any vegetation sitting above the surface
  }
  // clear leftover tree trunks / leaves / overhangs above the pad
  for (let y = Math.max(h, padY) + 1; y <= padY + clearHeight; y++)
    changes.push({ x, y, z, type: null });
}

/** Build the full site plan for a structure centred on cell (cx, cz):
 *  chooses the door-facing yaw, levels the footprint to the pad, fills the
 *  1-cell skirt where the terrain drops away, and clears + levels the door
 *  approach strip. Pure — the caller applies `changes` however it likes
 *  (colMap mutation for procedural gen, blockEdits for the editor). */
export function planSitePrep(
  heightAt: HeightSampler,
  waterLevel: number,
  cx: number,
  cz: number,
  meta: StructureMeta,
  opts?: SitePrepOptions,
): SitePlan {
  const o = { ...DEFAULTS, ...opts };
  const { yawQ } = chooseDoorYaw(heightAt, waterLevel, cx, cz, meta, opts);
  const yaw = (yawQ * Math.PI) / 2;
  const rect = footprintRect(cx, cz, meta.footprint, yawQ);

  const samples: (number | null)[] = [];
  for (let z = rect.z0; z <= rect.z1; z++)
    for (let x = rect.x0; x <= rect.x1; x++) samples.push(heightAt(x, z));
  const padY = choosePadLevel(samples, waterLevel);

  const changes: CellChange[] = [];
  const cells: { x: number; z: number }[] = [];
  const seen = new Set<string>();
  const mark = (x: number, z: number) => {
    const k = `${x},${z}`;
    if (!seen.has(k)) {
      seen.add(k);
      cells.push({ x, z });
    }
  };

  // 1) footprint interior: level to the pad
  for (let z = rect.z0; z <= rect.z1; z++)
    for (let x = rect.x0; x <= rect.x1; x++) {
      const h = heightAt(x, z);
      if (h == null) continue;
      mark(x, z);
      levelColumn(changes, x, z, h, padY, o.capType, o.fillType, o.clearHeight);
    }

  // 2) skirt ring: fill upward only (never cut) where the ground drops away,
  //    so the pad's edges never float in the air
  for (let z = rect.z0 - 1; z <= rect.z1 + 1; z++)
    for (let x = rect.x0 - 1; x <= rect.x1 + 1; x++) {
      const inside =
        x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;
      if (inside) continue;
      const h = heightAt(x, z);
      if (h == null || h >= padY) continue;
      for (let y = h + 1; y < padY; y++)
        changes.push({ x, y, z, type: o.fillType });
      changes.push({ x, y: padY, z, type: o.capType });
    }

  // 3) door approach: level + clear a walkable strip in front of the door
  let approach: CellRect | null = null;
  let doorDir: { dx: number; dz: number } | null = null;
  if (meta.door) {
    const door = doorPlacement(cx, cz, meta.footprint, meta.door, yawQ);
    doorDir = door.dir;
    approach = approachRect(
      door.x,
      door.z,
      door.dir,
      o.approachDepth,
      o.approachWidth,
    );
    for (let z = approach.z0; z <= approach.z1; z++)
      for (let x = approach.x0; x <= approach.x1; x++) {
        const h = heightAt(x, z);
        if (h == null) continue;
        mark(x, z);
        // approach only smooths gently: level cells within 2 blocks of the
        // pad, leave bigger terrain features alone (the yaw scoring already
        // avoided them)
        if (Math.abs(h - padY) <= 2 && h !== padY)
          levelColumn(
            changes,
            x,
            z,
            h,
            padY,
            o.capType,
            o.fillType,
            o.clearHeight,
          );
        else
          for (let y = h + 1; y <= h + o.clearHeight; y++)
            changes.push({ x, y, z, type: null });
      }
  }

  return { yawQ, yaw, padY, rect, changes, cells, approach, doorDir };
}
