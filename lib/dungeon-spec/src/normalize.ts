import type { DungeonSpec } from "./types";

/**
 * Validate a possibly-partial / untrusted dungeon blob into an engine-safe
 * DungeonSpec, or null when it's unusable (no grid). Every field is clamped so a
 * hostile or garbage map (e.g. a bad AI response) can never drive runaway
 * generation loops, invalid transforms, or an engine crash.
 */
export function normalizeDungeon(raw: unknown): DungeonSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<DungeonSpec>;
  if (r.kind !== "dungeon") return null;
  const n = (v: unknown, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : d;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    clamp(n(v, d), lo, hi);
  const str = (v: unknown) =>
    typeof v === "string" && v.length ? v : undefined;
  // Bound the grid so a hostile/garbage map can't drive runaway generation.
  const MAX_ROWS = 96;
  const MAX_COLS = 96;
  const MAX_ROOMS = 64;
  // The engine renders a dungeon inside a single square chunk whose max size is
  // 1024 blocks (CHUNK_SIZES ceiling in voxelEngine). A spec's world footprint is
  // max(rows, cols) * cellSize; if that exceeds the ceiling the engine truncates
  // the grid and spawn/entrance can land out of bounds → an unplayable map. So we
  // hard-clamp the footprint here: shrink cellSize first (keeps the layout), then
  // truncate the grid only as a last resort.
  const MAX_FOOTPRINT = 1024;
  let cellSize = Math.trunc(num(r.cellSize, 6, 2, 24));
  let rows = Array.isArray(r.cells)
    ? r.cells
        .slice(0, MAX_ROWS)
        .map((row) => (typeof row === "string" ? row.slice(0, MAX_COLS) : ""))
    : [];
  if (rows.length === 0) return null;
  {
    const dim = () => Math.max(rows.length, ...rows.map((row) => row.length), 1);
    if (dim() * cellSize > MAX_FOOTPRINT) {
      cellSize = clamp(Math.floor(MAX_FOOTPRINT / dim()), 2, 24);
    }
    if (dim() * cellSize > MAX_FOOTPRINT) {
      const maxCells = Math.max(1, Math.floor(MAX_FOOTPRINT / cellSize));
      rows = rows.slice(0, maxCells).map((row) => row.slice(0, maxCells));
    }
  }
  const rooms = Array.isArray(r.rooms)
    ? r.rooms.slice(0, MAX_ROOMS).map((raw) => {
        const rm = (raw ?? {}) as {
          name?: unknown;
          x?: unknown;
          z?: unknown;
          w?: unknown;
          l?: unknown;
          height?: unknown;
        };
        return {
          name: str(rm.name) ?? "Room",
          x: Math.trunc(num(rm.x, 0, 0, MAX_COLS)),
          z: Math.trunc(num(rm.z, 0, 0, MAX_ROWS)),
          w: Math.trunc(num(rm.w, 1, 1, MAX_COLS)),
          l: Math.trunc(num(rm.l, 1, 1, MAX_ROWS)),
          height: Math.trunc(num(rm.height, 4, 1, 64)),
        };
      })
    : undefined;
  const b = r.boss && typeof r.boss === "object" ? r.boss : null;
  const boss = b
    ? {
        name: str((b as { name?: unknown }).name) ?? "Boss",
        scale:
          typeof (b as { scale?: unknown }).scale === "number" &&
          Number.isFinite((b as { scale: number }).scale)
            ? clamp((b as { scale: number }).scale, 0.1, 8)
            : undefined,
      }
    : undefined;
  return {
    kind: "dungeon",
    cellSize,
    floorY: Math.trunc(num(r.floorY, 40, -32, 200)),
    corridorHeight: Math.trunc(num(r.corridorHeight, 4, 1, 64)),
    wallBlock: str(r.wallBlock),
    floorBlock: str(r.floorBlock),
    ceilingBlock: str(r.ceilingBlock),
    bedrockLayers: Math.trunc(num(r.bedrockLayers, 2, 1, 8)),
    cells: rows,
    rooms,
    boss,
  };
}
