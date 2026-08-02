/**
 * Mine-Loader world scale SSOT — cubes, explorer avatar, player capsule.
 *
 * Law (never break across maps / dungeons / arenas / procedural worlds):
 *  - **1 voxel cube = 1 world unit = 1 meter** (Minecraft-like grid).
 *  - **Explorer / box_hero average adult = 1.8 m** (Grudge SI human yardstick).
 *  - Player capsule matches that body height so mining, combat reach, and
 *    doorway clearances feel the same on every map.
 *
 * Map authors must NOT introduce a second cube size. Dungeon `cellSize` is the
 * number of 1 m cubes per ASCII grid cell (corridor width), not a cube rescale.
 *
 * @see modelLibrary.ts (targetHeight normalize)
 * @see lib/asset-catalog modelCatalog.ts (human targetHeight)
 * @see mapTemplates.ts / dungeon-spec (cellSize = DUNGEON_CELL cubes)
 */

/** One block edge length in world units (meters). */
export const VOXEL_SIZE_M = 1;

/** Grudge SI average adult human (explorer avatar, box_hero base). */
export const EXPLORER_HEIGHT_M = 1.8;

/**
 * Catalog targetHeight for all playable humanoid meshes (box_hero, villagers,
 * TVS humans). Engine scales mesh bbox Y → this height. Bosses multiply scale
 * on top of this base (e.g. 2.6 × 1.8 m presence).
 */
export const HUMANOID_TARGET_HEIGHT_M = EXPLORER_HEIGHT_M;

/** Slightly larger than human for classic zombie silhouette (still SI-ish). */
export const ZOMBIE_TARGET_HEIGHT_M = 1.9;

/** Player kinematic capsule (Play mode) — feet at playPos.y, head ≈ height. */
export const PLAYER_CAPSULE = {
  /** Horizontal radius (m) */
  radius: 0.3,
  /** Total standing height (m) — matches explorer */
  height: EXPLORER_HEIGHT_M,
  /** Eye height above feet (m) */
  eyeHeight: 1.55,
} as const;

/** Default dungeon ASCII cell = corridor width in 1 m cubes. */
export const DUNGEON_CELL_CUBES = 6;

/** Corridor / room height in cubes (standing explorer + swing clearance). */
export const DUNGEON_CORRIDOR_HEIGHT_CUBES = 4;

/** Mining / place reach in meters (≈ cubes). */
export const MINE_REACH_M = 5;

/**
 * Validate a map footprint uses the 1 m cube law.
 * `cellSize` must be integer ≥ 2 (dungeon grid only); arenas have no cellSize.
 */
export function assertCubeLaw(opts: {
  cellSize?: number;
  humanoidTargetHeight?: number;
}): string[] {
  const issues: string[] = [];
  if (opts.cellSize != null) {
    if (!Number.isInteger(opts.cellSize) || opts.cellSize < 2) {
      issues.push(`cellSize must be integer ≥ 2 cubes (got ${opts.cellSize})`);
    }
  }
  if (
    opts.humanoidTargetHeight != null &&
    Math.abs(opts.humanoidTargetHeight - HUMANOID_TARGET_HEIGHT_M) > 0.05
  ) {
    issues.push(
      `humanoid targetHeight ${opts.humanoidTargetHeight} ≠ SSOT ${HUMANOID_TARGET_HEIGHT_M}`,
    );
  }
  return issues;
}

export const WORLD_SCALE_DOC = {
  voxel: "1 cube = 1 m",
  explorer: `${EXPLORER_HEIGHT_M} m`,
  dungeonCell: `${DUNGEON_CELL_CUBES} cubes`,
  playHost: "https://mineloader.grudge-studio.com",
} as const;
