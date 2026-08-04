/**
 * Realm shell law — full maps are scenes/realms on their own.
 *
 * Hard rules (product SSOT):
 *  1. **One full-map shell per realm instance.** Never dump 2–3 complete map
 *     GLBs (or multi-island packs) as visual props in one seed.
 *  2. **Cube size = seed window.** Shell XZ footprint must match the realm's
 *     CHUNK size at VOXEL_SIZE_M (1 cube = 1 m). No diorama-scale shells.
 *  3. **Layers required:** voxel terrain (genArena pad) + shell colliders +
 *     water layer. A floating GLB with no walk colliders is invalid.
 *
 * @see islandSeeds.ts (build)
 * @see worldScale.ts (VOXEL_SIZE_M)
 * @see voxelEngine.ts (spawn + bake colliders)
 */

import { VOXEL_SIZE_M } from "./worldScale";
import type { ColliderObject, Vec3 } from "./editorTypes";

/** Fill fraction of CHUNK×CHUNK the shell may occupy (leave rim for water/walls). */
export const REALM_SHELL_FILL = 0.82;

/** Ray/sample step (meters = cubes) when baking walk colliders from a shell mesh. */
export const REALM_SHELL_COLLIDER_STEP = 3;

/** Thin slab thickness for baked walk colliders (meters). */
export const REALM_SHELL_COLLIDER_THICK = 0.55;

/**
 * Models that are **full realm shells** (one map per instance).
 * Multi-island showcase packs are intentionally excluded.
 */
export const REALM_SHELL_KEYS = new Set<string>([
  "pirate_test_island",
  "tropical_practice_island",
  "tropical_island",
  "low_poly_island",
  "mountain_cave",
  "arena3",
  "sector_01_home_reef",
  "sector_02_tropical",
  "sector_03_lowpoly",
  "sector_04_docks",
  "sector_05_terrain",
  "sector_06_beach",
  "sector_07_village",
  "sector_08_skycastle",
  "sector_09_castle_town",
  "lobby_hub_island",
  "event_beach_skirmish",
  "event_sky_fort",
  "reward_tropical_rich",
  "sink_salvage_isle",
  "instance_dungeon_isle",
]);

/**
 * GLBs that contain multiple complete maps / islands in one file.
 * Never use as the sole realm terrain prop without mesh isolation —
 * they render as "3 maps in one blue void".
 */
export const MULTI_MAP_PACK_KEYS = new Set<string>([
  "chicken_gun_islands",
  "islands_pack",
  "turtle_event",
]);

export function isRealmShellModel(key: string | null | undefined): boolean {
  if (!key) return false;
  if (REALM_SHELL_KEYS.has(key)) return true;
  // Fleet sector / lobby / event prefixes that ship as full shells
  return (
    /^sector_\d{2}_/.test(key) ||
    key.startsWith("lobby_hub") ||
    key.startsWith("event_") ||
    key.startsWith("instance_dungeon") ||
    key.endsWith("_island") ||
    key.endsWith("_isle")
  );
}

export function isMultiMapPack(key: string | null | undefined): boolean {
  if (!key) return false;
  return MULTI_MAP_PACK_KEYS.has(key);
}

/**
 * Extra uniform scale so a template-normalized shell's **world** XZ
 * matches the seed CHUNK window (cubes × VOXEL_SIZE_M).
 *
 * `worldW` / `worldD` are the shell AABB after template targetHeight scale
 * (and before any extra prop.scale).
 */
export function shellFitScaleToChunk(
  worldW: number,
  worldD: number,
  chunkBlocks: number,
  fill: number = REALM_SHELL_FILL,
): number {
  const target = Math.max(8, chunkBlocks * VOXEL_SIZE_M * fill);
  const span = Math.max(worldW, worldD, 1e-6);
  const s = target / span;
  if (!Number.isFinite(s) || s <= 0) return 1;
  // Allow both upscale (tiny dioramas) and downscale (100× meshes that
  // slipped past catalog). Cap so a bad AABB can't explode the world.
  return Math.min(64, Math.max(0.02, s));
}

/** World-space meters for a chunk edge (seed cube law). */
export function chunkEdgeMeters(chunkBlocks: number): number {
  return chunkBlocks * VOXEL_SIZE_M;
}

/**
 * Coastal bay water for island realms — real **voxel** water columns so swim
 * detection works (heights < waterLevel). NOT a flood of the whole pad (that
 * leaves no solid walk land). Bay covers ~35–45% of the seed window.
 *
 * Full-map GLB shells are **not** the water layer; shells must not be stacked
 * on the pad as walk-through scenery (see stripRealmShellProps).
 */
export function realmOceanWaterSpec(
  chunkBlocks: number,
  rng: () => number,
): { x: number; z: number; w: number; l: number; depth: number } {
  const wall = 2;
  const bayW = Math.max(20, Math.floor(chunkBlocks * (0.38 + rng() * 0.1)));
  const bayL = Math.max(18, Math.floor(chunkBlocks * (0.32 + rng() * 0.1)));
  // Pin bay to one side so the opposite half stays solid land (walk/mine)
  const side = rng() < 0.5 ? "z" : "x";
  if (side === "z") {
    return {
      x: wall + Math.floor(rng() * Math.max(1, chunkBlocks - bayW - wall * 2)),
      z: wall,
      w: Math.min(bayW, chunkBlocks - wall * 2),
      l: Math.min(bayL, chunkBlocks - wall * 2),
      depth: 14 + Math.floor(rng() * 8),
    };
  }
  return {
    x: wall,
    z: wall + Math.floor(rng() * Math.max(1, chunkBlocks - bayL - wall * 2)),
    w: Math.min(bayW, chunkBlocks - wall * 2),
    l: Math.min(bayL, chunkBlocks - wall * 2),
    depth: 14 + Math.floor(rng() * 8),
  };
}

/**
 * Remove full-map shell / multi-pack props from a scene.
 * Playable realm = one voxel arena at seed CHUNK size — not map-GLB stacked
 * on map-pad (walk-through scenery). Shells stay lobby/world-map identity only.
 */
export function stripRealmShellProps<T extends { model: string }>(
  props: T[],
): T[] {
  return props.filter(
    (p) => !isRealmShellModel(p.model) && !isMultiMapPack(p.model),
  );
}

/**
 * Fallback cuboid colliders when mesh bake is unavailable:
 * one thick ground pad under the shell footprint (walkable AABB for collides()).
 */
export function shellPadColliders(opts: {
  idPrefix: string;
  center: Vec3;
  /** Full footprint width (X) in meters */
  width: number;
  /** Full footprint depth (Z) in meters */
  depth: number;
  /** Top surface Y (walk plane) */
  surfaceY: number;
  /** How far the pad extends below surface */
  thickness?: number;
}): ColliderObject[] {
  const thick = opts.thickness ?? 4;
  const hy = thick / 2;
  return [
    {
      id: `${opts.idPrefix}_pad`,
      kind: "collider",
      pos: {
        x: opts.center.x,
        y: opts.surfaceY - hy,
        z: opts.center.z,
      },
      size: {
        x: Math.max(4, opts.width),
        y: thick,
        z: Math.max(4, opts.depth),
      },
    },
  ];
}

/**
 * Build walk colliders from a list of world-space ground samples
 * (e.g. mesh ray hits). Groups into step×step slabs.
 */
export function collidersFromHeightSamples(
  idPrefix: string,
  samples: { x: number; y: number; z: number }[],
  step: number = REALM_SHELL_COLLIDER_STEP,
  thick: number = REALM_SHELL_COLLIDER_THICK,
): ColliderObject[] {
  if (samples.length === 0) return [];
  const out: ColliderObject[] = [];
  let i = 0;
  for (const s of samples) {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z))
      continue;
    out.push({
      id: `${idPrefix}_h${i++}`,
      kind: "collider",
      pos: { x: s.x, y: s.y - thick / 2, z: s.z },
      size: { x: step, y: thick, z: step },
    });
    // Cap: avoid exploding collider list on dense meshes
    if (out.length >= 900) break;
  }
  return out;
}

export const REALM_SHELL_LAW_DOC = {
  playMap: "genArena voxels at CHUNK × VOXEL_SIZE_M — solid colliders",
  shellGlb: "lobby / world-map identity only — never play props",
  cube: "1 cube = 1 m = VOXEL_SIZE_M",
  water: "voxel bay → swim when heights < waterLevel",
  ban: [
    "full-map GLB stacked on grass pad",
    "multi-map packs in play",
    "walk-through map scenery as content",
  ],
} as const;
