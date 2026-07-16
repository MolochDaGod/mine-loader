/**
 * Minecraft-style fluid propagation for water / lava.
 *
 * Rules (simplified overworld MC):
 *  - Source-like fluid cells are any existing `water` / `lava` block.
 *  - Fluids fall into air below without costing hop range.
 *  - Fluids spread horizontally into air up to a type-specific hop limit.
 *  - Water reaches farther than lava (4 vs 3), matching dungeon pool depth.
 *  - Only fills empty cells (null). Never replaces solid or other fluids.
 *
 * Pure + headless — the engine applies returned fills via mutateCell + remesh.
 */

export type FluidKind = "water" | "lava";

/** Horizontal hop budget from a seed fluid cell (Minecraft-like ranges). */
export const WATER_FLOW_HOPS = 4;
export const LAVA_FLOW_HOPS = 3;

const HORIZ: readonly [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export function isFluid(type: string | null | undefined): type is FluidKind {
  return type === "water" || type === "lava";
}

export function flowHopsFor(kind: FluidKind): number {
  return kind === "lava" ? LAVA_FLOW_HOPS : WATER_FLOW_HOPS;
}

export interface FluidFill {
  x: number;
  y: number;
  z: number;
  type: FluidKind;
}

export interface FluidWorldBounds {
  /** Inclusive min X/Z (usually 0). */
  minX: number;
  minZ: number;
  /** Exclusive max X/Z (chunk size). */
  maxX: number;
  maxZ: number;
  /** Inclusive min Y (never write bedrock / world floor). */
  minY: number;
  /** Inclusive max Y. */
  maxY: number;
}

type GetBlock = (x: number, y: number, z: number) => string | null;

interface QueueItem {
  x: number;
  y: number;
  z: number;
  type: FluidKind;
  /** Horizontal hops used so far (vertical fall does not increment). */
  hops: number;
}

function inBounds(b: FluidWorldBounds, x: number, y: number, z: number): boolean {
  return (
    x >= b.minX &&
    x < b.maxX &&
    z >= b.minZ &&
    z < b.maxZ &&
    y >= b.minY &&
    y <= b.maxY
  );
}

/**
 * After a block becomes air (or any edit), compute fluid cells that should fill.
 * Pass a getBlock that reflects the post-edit world (broken cell already null).
 *
 * Seeds BFS from every fluid cell within a radius of the edit so distant pools
 * don't resim the whole chunk. Radius = max hop + 1 around the seed.
 */
export function computeFluidFills(
  getBlock: GetBlock,
  seed: { x: number; y: number; z: number },
  bounds: FluidWorldBounds,
  opts?: { waterHops?: number; lavaHops?: number },
): FluidFill[] {
  const waterHops = opts?.waterHops ?? WATER_FLOW_HOPS;
  const lavaHops = opts?.lavaHops ?? LAVA_FLOW_HOPS;
  const maxHops = Math.max(waterHops, lavaHops);
  const scanR = maxHops + 2;

  const x0 = Math.max(bounds.minX, seed.x - scanR);
  const x1 = Math.min(bounds.maxX - 1, seed.x + scanR);
  const z0 = Math.max(bounds.minZ, seed.z - scanR);
  const z1 = Math.min(bounds.maxZ - 1, seed.z + scanR);
  const y0 = Math.max(bounds.minY, seed.y - scanR - 2);
  const y1 = Math.min(bounds.maxY, seed.y + scanR + 2);

  const queue: QueueItem[] = [];
  /** Best (lowest) hop seen for a fluid cell we already treat as source/flow. */
  const bestHop = new Map<string, number>();
  const fills: FluidFill[] = [];
  const filled = new Set<string>();

  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

  const mark = (x: number, y: number, z: number, hops: number) => {
    const k = key(x, y, z);
    const prev = bestHop.get(k);
    if (prev != null && prev <= hops) return false;
    bestHop.set(k, hops);
    return true;
  };

  // Seed queue from existing fluid in the local region.
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const t = getBlock(x, y, z);
        if (!isFluid(t)) continue;
        if (mark(x, y, z, 0)) queue.push({ x, y, z, type: t, hops: 0 });
      }
    }
  }

  if (queue.length === 0) return [];

  // Also probe the broken cell's neighbors early — they may be just outside scan
  // if seed was on a fluid edge (already covered by scanR).

  let qi = 0;
  while (qi < queue.length) {
    const cur = queue[qi++]!;
    const limit = cur.type === "lava" ? lavaHops : waterHops;

    // 1) Fall down — unlimited vertical until solid / bounds / hop budget for branch.
    {
      const nx = cur.x;
      const ny = cur.y - 1;
      const nz = cur.z;
      if (inBounds(bounds, nx, ny, nz)) {
        const below = getBlock(nx, ny, nz);
        const fk = key(nx, ny, nz);
        if (below === null && !filled.has(fk)) {
          // Falling fluid keeps hop count (gravity is free).
          if (mark(nx, ny, nz, cur.hops)) {
            filled.add(fk);
            fills.push({ x: nx, y: ny, z: nz, type: cur.type });
            queue.push({ x: nx, y: ny, z: nz, type: cur.type, hops: cur.hops });
          }
        } else if (isFluid(below) && below === cur.type) {
          if (mark(nx, ny, nz, cur.hops)) {
            queue.push({ x: nx, y: ny, z: nz, type: cur.type, hops: cur.hops });
          }
        }
      }
    }

    // 2) Horizontal spread while hop budget remains.
    if (cur.hops >= limit) continue;
    for (const [dx, dy, dz] of HORIZ) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nz = cur.z + dz;
      if (!inBounds(bounds, nx, ny, nz)) continue;
      const nb = getBlock(nx, ny, nz);
      const fk = key(nx, ny, nz);
      const nextHop = cur.hops + 1;
      if (nb === null && !filled.has(fk)) {
        if (mark(nx, ny, nz, nextHop)) {
          filled.add(fk);
          fills.push({ x: nx, y: ny, z: nz, type: cur.type });
          queue.push({ x: nx, y: ny, z: nz, type: cur.type, hops: nextHop });
        }
      } else if (isFluid(nb) && nb === cur.type) {
        if (mark(nx, ny, nz, nextHop)) {
          queue.push({ x: nx, y: ny, z: nz, type: cur.type, hops: nextHop });
        }
      }
    }
  }

  return fills;
}

/**
 * Read getBlock as if `fills` were already applied (for multi-pass / tests).
 */
export function withFills(
  getBlock: GetBlock,
  fills: readonly FluidFill[],
): GetBlock {
  const map = new Map<string, FluidKind>();
  for (const f of fills) map.set(`${f.x},${f.y},${f.z}`, f.type);
  return (x, y, z) => map.get(`${x},${y},${z}`) ?? getBlock(x, y, z);
}
