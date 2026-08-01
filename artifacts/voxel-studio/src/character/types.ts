// ---------------------------------------------------------------------------
// Character / prefab data model.
//
// A "prefab" is a small, self-contained voxel character (an NPC, monster, prop)
// authored in the Character Builder and saved to localStorage. It is deliberately
// independent of the world ChunkWorld: prefabs live on a bounded cubic grid so a
// single character is cheap to edit, render, and persist, and so later systems
// (animation, AI generation, spawn-into-world) have a stable, bounded contract.
// ---------------------------------------------------------------------------

/** Smallest editable cubic grid edge (voxels). */
export const CHAR_MIN_DIM = 8;
/** Largest editable cubic grid edge (voxels). Bounds storage + edit cost. */
export const CHAR_MAX_DIM = 32;
/** Default grid edge for a fresh character. */
export const CHAR_DEFAULT_DIM = 24;
/** Hard cap on filled voxels per character (guards the InstancedMesh + storage). */
export const CHAR_MAX_VOXELS = 8000;
/** Max prefabs kept in the library (oldest dropped beyond this). */
export const PREFAB_LIMIT = 64;
/** Max characters in a prefab name. */
export const CHAR_NAME_MAX = 40;

export interface CharacterPrefab {
  id: string;
  name: string;
  /** Cubic grid edge length this prefab was authored on. */
  dim: number;
  /** Flat groups of [x, y, z, rgb]; length is always a multiple of 4. */
  cells: number[];
  updatedAt: number;
}

/** Clamp/round an arbitrary number into a valid grid edge length. */
export function clampDim(d: number): number {
  if (!Number.isFinite(d)) return CHAR_DEFAULT_DIM;
  return Math.max(CHAR_MIN_DIM, Math.min(CHAR_MAX_DIM, Math.round(d)));
}
