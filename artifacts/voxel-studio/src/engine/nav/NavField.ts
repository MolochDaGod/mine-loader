import { ChunkWorld } from "../core/ChunkWorld";
import { BOUND_XZ } from "../core/constants";

// ---------------------------------------------------------------------------
// NavField — height-aware walkable-surface field for ground agents.
// ---------------------------------------------------------------------------
// For every column it answers ONE question: "if a unit stood here, what Y would
// its feet be at?" — and it answers it the way a walker actually moves, not the
// way a renderer stacks voxels:
//
//   * It returns the LOWEST solid surface that has agent headroom above it.
//     Scanning bottom-up means a hollow building yields its GROUND FLOOR (the
//     interior, under the roof) rather than the roof — so pathing never puts an
//     NPC on a rooftop. Open terrain has a single surface, so it just returns
//     the ground.
//   * Water columns are not walkable (returns NONE). NPCs stay on dry land
//     instead of perching on the sea, matching the rest of the engine
//     (surfaceTop / nearestDry).
//
// The STEP_UP / STEP_DOWN limits live here so every consumer (the pathfinder
// and the NPC mover) agrees on what "a step" is: a unit climbs at most STEP_UP
// blocks without jumping, and may drop at most STEP_DOWN in a single step.
//
// Results are cached per column (one int each) and invalidated by the Engine
// when that column is edited. Like the other engine subsystems this file is
// pure geometry/queries — it MUST NEVER import Engine.ts.
// ---------------------------------------------------------------------------

/** Max blocks an agent can climb in one step WITHOUT jumping. */
export const STEP_UP = 2;
/** Max blocks an agent can drop in one step. */
export const STEP_DOWN = 4;
/** Air blocks required directly above a surface for an agent to stand there. */
export const AGENT_HEADROOM = 2;
/** Bounded upward column scan (keeps `compute` cheap and frame-safe). */
const SCAN_Y = 96;
/** Sentinel: column has no walkable ground (void or water). */
export const NONE = -1;

const SPAN = 2 * BOUND_XZ + 1;

function key(x: number, z: number): number {
  return (x + BOUND_XZ) * SPAN + (z + BOUND_XZ);
}

export class NavField {
  private cache = new Map<number, number>();

  constructor(private readonly world: ChunkWorld) {}

  /**
   * Foot Y of the lowest walkable surface at world cell (x,z), or NONE (-1) if
   * the column is water or has no standable ground. Cached per column.
   */
  groundY(x: number, z: number): number {
    const k = key(x, z);
    const hit = this.cache.get(k);
    if (hit !== undefined) return hit;
    const y = this.compute(x, z);
    this.cache.set(k, y);
    return y;
  }

  /** True when (x,z) has a standable, dry surface. */
  walkable(x: number, z: number): boolean {
    return this.groundY(x, z) >= 0;
  }

  /** Drop a single column's cached height (call after editing that column). */
  invalidate(x: number, z: number): void {
    this.cache.delete(key(x, z));
  }

  /** Forget every cached height (call on world load / clear). */
  clear(): void {
    this.cache.clear();
  }

  private compute(x: number, z: number): number {
    // A walker must not path onto liquid; treat wet columns as non-walkable.
    if (this.world.isWet(x, z, SCAN_Y)) return NONE;
    // Lowest solid voxel with AGENT_HEADROOM clear air above it. Bottom-up so a
    // hollow building resolves to its ground floor, never its roof.
    for (let y = 0; y <= SCAN_Y; y++) {
      if (!this.world.isSolid(x, y, z)) continue;
      let clear = true;
      for (let h = 1; h <= AGENT_HEADROOM; h++) {
        if (this.world.isSolid(x, y + h, z)) {
          clear = false;
          break;
        }
      }
      if (clear) return y + 1; // feet stand on top of this voxel
    }
    return NONE;
  }
}
