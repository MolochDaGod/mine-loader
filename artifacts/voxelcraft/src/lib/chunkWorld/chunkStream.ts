/**
 * Chunk / tile streaming helpers for seed overworlds.
 *
 * Generation still builds the full window column map (deterministic seed field).
 * Streaming controls **which mesh tiles** are built, kept, and disposed —
 * so large chunkIdx windows stay playable and pay mesh cost near the player.
 *
 * Mesh tiles are multiples of MC_CHUNK_SIZE (default 32 = 2×16).
 */

import { MC_CHUNK_SIZE, MESH_TILE_SIZE } from "./constants";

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
 * Enumerate all mesh tiles covering a square world of `worldBlocks`.
 * Tile size defaults to MESH_TILE_SIZE (MC-aligned).
 */
export function enumerateMeshTiles(
  worldBlocks: number,
  tileSize: number = MESH_TILE_SIZE,
): MeshTile[] {
  const tiles: MeshTile[] = [];
  const T = Math.max(MC_CHUNK_SIZE, tileSize);
  for (let tz = 0; tz < worldBlocks; tz += T) {
    for (let tx = 0; tx < worldBlocks; tx += T) {
      tiles.push({
        tx,
        tz,
        tw: Math.min(T, worldBlocks - tx),
        th: Math.min(T, worldBlocks - tz),
      });
    }
  }
  return tiles;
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
  // Small worlds: mesh most before ready. Large: centre ring only.
  if (worldBlocks <= 128) return totalTiles;
  if (worldBlocks <= 256) return Math.min(totalTiles, 16);
  if (worldBlocks <= 512) return Math.min(totalTiles, 9);
  return Math.min(totalTiles, 9);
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
  if (worldBlocks <= 256) return 3;
  if (worldBlocks <= 512) return 2;
  return 2;
}

/**
 * Active mesh-tile origins within `radiusTiles` of focus (inclusive).
 * Used for load/unload stream: keep these, dispose others.
 */
export function activeTileOrigins(
  focusX: number,
  focusZ: number,
  worldBlocks: number,
  tileSize: number = MESH_TILE_SIZE,
  radiusTiles = 3,
): { tx: number; tz: number }[] {
  const T = Math.max(MC_CHUNK_SIZE, tileSize);
  const ftx = Math.floor(focusX / T) * T;
  const ftz = Math.floor(focusZ / T) * T;
  const out: { tx: number; tz: number }[] = [];
  for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
    for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
      const tx = ftx + dx * T;
      const tz = ftz + dz * T;
      if (tx < 0 || tz < 0 || tx >= worldBlocks || tz >= worldBlocks) continue;
      out.push({ tx, tz });
    }
  }
  return out;
}

/**
 * Diff currently meshed keys vs desired active ring.
 * Returns tiles to build and keys to dispose.
 */
export function streamLoadUnload(
  meshedKeys: Iterable<string>,
  focusX: number,
  focusZ: number,
  worldBlocks: number,
  tileSize: number = MESH_TILE_SIZE,
  loadRadius = 3,
  unloadRadius = 4,
): { load: MeshTile[]; unload: string[] } {
  const T = Math.max(MC_CHUNK_SIZE, tileSize);
  const wantLoad = new Set(
    activeTileOrigins(focusX, focusZ, worldBlocks, T, loadRadius).map((o) =>
      tileKey(o.tx, o.tz),
    ),
  );
  const wantKeep = new Set(
    activeTileOrigins(focusX, focusZ, worldBlocks, T, unloadRadius).map((o) =>
      tileKey(o.tx, o.tz),
    ),
  );
  const have = new Set(meshedKeys);
  const load: MeshTile[] = [];
  for (const k of wantLoad) {
    if (have.has(k)) continue;
    const [tx, tz] = k.split(",").map(Number) as [number, number];
    load.push({
      tx,
      tz,
      tw: Math.min(T, worldBlocks - tx),
      th: Math.min(T, worldBlocks - tz),
    });
  }
  // nearest first
  load.sort((a, b) => {
    const da = (a.tx + a.tw / 2 - focusX) ** 2 + (a.tz + a.th / 2 - focusZ) ** 2;
    const db = (b.tx + b.tw / 2 - focusX) ** 2 + (b.tz + b.th / 2 - focusZ) ** 2;
    return da - db;
  });
  const unload: string[] = [];
  for (const k of have) {
    if (!wantKeep.has(k)) unload.push(k);
  }
  return { load, unload };
}

/** Whether full unload stream should run (large windows only). */
export function useColumnStream(worldBlocks: number): boolean {
  return worldBlocks > 128;
}
