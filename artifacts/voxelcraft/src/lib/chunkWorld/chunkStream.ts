/**
 * Chunk / tile streaming helpers for seed overworlds.
 *
 * Generation still builds the full window column map (deterministic seed field).
 * Streaming controls **which mesh tiles** are built first and which can wait —
 * so large chunkIdx windows feel playable sooner and stay prioritised near the player.
 *
 * Full unload/reload of column data is a later phase; this is the production
 * foundation (mesh prioritisation ring).
 */

import { MC_CHUNK_SIZE } from "./constants";

export interface MeshTile {
  tx: number;
  tz: number;
  tw: number;
  th: number;
}

/** Tile key used by VoxelEngine.tileMeshes */
export function tileKey(tx: number, tz: number): string {
  return `${tx},${tz}`;
}

/**
 * Sort tiles so centre of ring (player / spawn) meshes first.
 * `radiusTiles` soft-prioritises: inside radius first, outside later (not dropped).
 */
export function prioritizeTiles(
  tiles: MeshTile[],
  focusX: number,
  focusZ: number,
  tileSize: number,
  radiusTiles = 2,
): MeshTile[] {
  const ftx = Math.floor(focusX / tileSize) * tileSize;
  const ftz = Math.floor(focusZ / tileSize) * tileSize;
  const r = Math.max(1, radiusTiles) * tileSize;

  const inside: MeshTile[] = [];
  const outside: MeshTile[] = [];
  for (const t of tiles) {
    const cx = t.tx + t.tw / 2;
    const cz = t.tz + t.th / 2;
    const d = Math.hypot(cx - ftx - tileSize / 2, cz - ftz - tileSize / 2);
    if (d <= r * 1.5) inside.push(t);
    else outside.push(t);
  }
  const byDist = (a: MeshTile, b: MeshTile) => {
    const da =
      Math.pow(a.tx + a.tw / 2 - focusX, 2) +
      Math.pow(a.tz + a.th / 2 - focusZ, 2);
    const db =
      Math.pow(b.tx + b.tw / 2 - focusX, 2) +
      Math.pow(b.tz + b.th / 2 - focusZ, 2);
    return da - db;
  };
  inside.sort(byDist);
  outside.sort(byDist);
  return [...inside, ...outside];
}

/**
 * How many mesh tiles to build before onReady (critical path).
 * Rest stream after READY so the player can move.
 */
export function criticalTileCount(
  totalTiles: number,
  worldBlocks: number,
): number {
  if (totalTiles <= 1) return totalTiles;
  // Small worlds: mesh most before ready. Large: ~centre 3×3 of 64-tiles.
  if (worldBlocks <= 128) return totalTiles;
  if (worldBlocks <= 256) return Math.min(totalTiles, 9);
  if (worldBlocks <= 512) return Math.min(totalTiles, 5);
  return Math.min(totalTiles, 4);
}

/** MC chunks covering a world window (for UI / debug). */
export function mcChunksForWindow(worldBlocks: number): {
  chunksX: number;
  chunksZ: number;
  total: number;
} {
  const chunksX = Math.ceil(worldBlocks / MC_CHUNK_SIZE);
  const chunksZ = Math.ceil(worldBlocks / MC_CHUNK_SIZE);
  return { chunksX, chunksZ, total: chunksX * chunksZ };
}

/**
 * Suggest stream radius in **mesh tiles** for a world size.
 * Larger worlds → smaller initial ring so first paint is faster.
 */
export function suggestStreamRadiusTiles(worldBlocks: number): number {
  if (worldBlocks <= 128) return 99; // effectively all
  if (worldBlocks <= 256) return 2;
  if (worldBlocks <= 512) return 1;
  return 1;
}
