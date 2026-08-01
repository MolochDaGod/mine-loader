/**
 * Minecraft-style chunk constants for Mine-Loader seed worlds.
 *
 * A "world size" (CHUNK_SIZES[chunkIdx]) is how many blocks of the infinite
 * seed field are materialised. Terrain itself is generated per MC chunk so
 * any region of a seed is deterministic and tileable.
 */

/** Blocks on each edge of one generation/stream unit (Minecraft default). */
export const MC_CHUNK_SIZE = 16;

/**
 * Mesh batch size — **must be a multiple of MC_CHUNK_SIZE** so a single
 * remesh/stream unit aligns with generation chunks (hot-reload one or two
 * MC columns cleanly). 32 = 2×16.
 */
export const MESH_TILE_SIZE = 32;

/**
 * Reference extent for noise UV. Landscape frequency is independent of the
 * loaded world size — a 256-block map is a window into the same seed field as
 * a 1024-block map (not a shrunken planet).
 */
export const NOISE_REF = 1024;

export function worldToMcChunk(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / MC_CHUNK_SIZE),
    cz: Math.floor(z / MC_CHUNK_SIZE),
  };
}

export function mcChunkOrigin(cx: number, cz: number): { ox: number; oz: number } {
  return { ox: cx * MC_CHUNK_SIZE, oz: cz * MC_CHUNK_SIZE };
}

export function mcChunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** How many MC chunks fit along one edge of a square world of `worldBlocks`. */
export function chunksAlong(worldBlocks: number): number {
  return Math.max(1, Math.ceil(worldBlocks / MC_CHUNK_SIZE));
}

/** Human label for HUD: "8×8 MC chunks (128 blocks)". */
export function formatMcChunkWindow(worldBlocks: number): string {
  const n = chunksAlong(worldBlocks);
  return `${n}×${n} MC chunks (${worldBlocks} blocks)`;
}
