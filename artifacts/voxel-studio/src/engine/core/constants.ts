// ---------------------------------------------------------------------------
// Core voxel constants & helpers
// ---------------------------------------------------------------------------
// Voxels are stored as 32-bit unsigned integers inside per-chunk typed arrays.
// The low 24 bits hold an RGB color; bit 24 (OCCUPIED) marks the cell as solid.
// AIR is exactly 0, so an all-zero typed array means "empty chunk" and a pure
// black block (#000000) is still distinguishable from air via the OCCUPIED bit.
// ---------------------------------------------------------------------------

/** Edge length of a cubic chunk, in voxels. */
export const CHUNK_SIZE = 16;
export const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;

/** Bit flag marking a voxel cell as occupied (set for every non-air block). */
export const OCCUPIED = 1 << 24; // 0x01000000
/** The empty voxel value. */
export const AIR = 0;

/** Pack an RGB color int into a stored voxel value. */
export function packColor(rgb: number): number {
  return (OCCUPIED | (rgb & 0xffffff)) >>> 0;
}

/** True when a stored voxel value represents a solid block (not air). */
export function isSolidValue(value: number): boolean {
  return value !== 0;
}

/** Extract the 24-bit RGB color from a stored voxel value. */
export function colorOf(value: number): number {
  return value & 0xffffff;
}

// World extents (in voxel cells). Edits driven by the AI or adversarial input
// are clamped to these so a malformed action can never trigger an unbounded
// O(n^3) loop. Storage itself is sparse/on-demand, but ops stay bounded.
// BOUND_XZ defines the buildable/roamable half-extent: the world is ~2*BOUND_XZ
// cells wide and centered on the origin. It is large so the player never hits a
// "boxed-in" wall — storage stays sparse, so empty space costs nothing until you
// build into it. Per-op volume caps (below) keep a single fill bounded even at
// this larger extent.
export const BOUND_XZ = 256;
export const BOUND_Y = 128;
export const MAX_RADIUS = 56;
export const MAX_HEIGHT = BOUND_Y;
export const MAX_ACTIONS = 150;

// A single box/fill/removebox op may touch at most this many cells. Independent
// of BOUND_XZ so enlarging the world can never turn one op into a multi-million
// cell main-thread stall (the larger the world, the more this matters).
export const MAX_BOX_VOLUME = 1_000_000;

// Whole-world rebuild generators (terrain/flat) iterate a radius^2 disc, so their
// radius is capped here rather than at BOUND_XZ — keeping the per-op cost the same
// as before the world grew (the enlarged BOUND_XZ would otherwise ~2.5x the work).
export const MAX_GEN_RADIUS = 160;

// The strategy (RTS/MOBA) pathfinder samples a (2*STRATEGY_BOUND+1)^2 grid and
// runs a linear-scan A* over it, so its bound is deliberately decoupled from the
// (larger) world BOUND_XZ — strategy battles play on a compact arena, and a grid
// sized to the full world would make pathfinding allocate huge buffers and crawl.
export const STRATEGY_BOUND = 160;

export function clampXZ(v: number): number {
  return Math.max(-BOUND_XZ, Math.min(BOUND_XZ, Math.round(v)));
}
export function clampY(v: number): number {
  return Math.max(0, Math.min(BOUND_Y, Math.round(v)));
}

/** Floor division that behaves correctly for negative coordinates. */
export function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}
/** Positive modulo (maps negatives into [0, b)). */
export function mod(a: number, b: number): number {
  return ((a % b) + b) % b;
}
