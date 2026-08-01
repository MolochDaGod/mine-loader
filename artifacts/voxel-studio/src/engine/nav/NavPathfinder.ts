import * as THREE from "three";
import { NavField, STEP_UP, STEP_DOWN } from "./NavField";

// ---------------------------------------------------------------------------
// NavPathfinder — height-aware A* over a NavField for ground agents.
// ---------------------------------------------------------------------------
// Unlike the strategy Pathfinder (a fixed, flat "wall vs floor" grid sampled
// once per match), this searches the live NavField lazily and is HEIGHT-AWARE:
// a move from one cell to a neighbour is only allowed when the step fits the
// agent's limits — climb at most STEP_UP without jumping, drop at most
// STEP_DOWN. That single rule makes paths route AROUND cliffs and walls, climb
// gentle slopes, and walk through doorways onto a building's ground floor
// (never up its outer wall, never onto its roof — the NavField already excludes
// roofs by returning the ground floor).
//
// The search is bounded two ways so it can never stall a frame: a rectangular
// window around start+goal (so it explores locally, not the whole world) and a
// hard expansion cap. On failure it returns [] and the caller falls back to
// simple wander, so a missing route never freezes an NPC.
//
// Like the NavField this file is pure: it MUST NEVER import Engine.ts.
// ---------------------------------------------------------------------------

const MAX_EXPANSIONS = 4000; // hard cap on node pops per query
const SEARCH_MARGIN = 20; // cells the window extends past the start/goal box
const MAX_SPAN = 80; // hard cap on window edge length (keeps A* local)
const GOAL_SNAP_RING = 6; // ring searched for a walkable cell near a blocked goal
const SQRT2 = Math.SQRT2;

/** Pack signed cell coords into one positive int for Map/Set keys. */
function pk(x: number, z: number): number {
  return (x + 1024) * 4096 + (z + 1024);
}

export class NavPathfinder {
  constructor(private readonly field: NavField) {}

  /** Passthrough so callers (NPC mover) share one walkable-surface source. */
  groundY(x: number, z: number): number {
    return this.field.groundY(x, z);
  }
  walkable(x: number, z: number): boolean {
    return this.field.walkable(x, z);
  }

  /**
   * World-space waypoint XZ centres from `start` to `goal`. The caller resolves
   * each waypoint's Y via `groundY`. Returns [] when no route is found within
   * the search budget (caller should fall back to plain wander).
   */
  findPath(start: THREE.Vector3, goal: THREE.Vector3): THREE.Vector3[] {
    const sx = Math.round(start.x);
    const sz = Math.round(start.z);
    if (this.field.groundY(sx, sz) < 0) return [];

    let gx = Math.round(goal.x);
    let gz = Math.round(goal.z);
    if (this.field.groundY(gx, gz) < 0) {
      const snapped = this.nearestWalkable(gx, gz);
      if (!snapped) return [];
      gx = snapped.x;
      gz = snapped.z;
    }
    if (sx === gx && sz === gz) return [];

    // Bounded, local search window around the start/goal box.
    let minX = Math.min(sx, gx) - SEARCH_MARGIN;
    let maxX = Math.max(sx, gx) + SEARCH_MARGIN;
    let minZ = Math.min(sz, gz) - SEARCH_MARGIN;
    let maxZ = Math.max(sz, gz) + SEARCH_MARGIN;
    if (maxX - minX > MAX_SPAN) {
      const cx = (sx + gx) >> 1;
      minX = cx - (MAX_SPAN >> 1);
      maxX = cx + (MAX_SPAN >> 1);
    }
    if (maxZ - minZ > MAX_SPAN) {
      const cz = (sz + gz) >> 1;
      minZ = cz - (MAX_SPAN >> 1);
      maxZ = cz + (MAX_SPAN >> 1);
    }
    const inside = (x: number, z: number): boolean =>
      x >= minX && x <= maxX && z >= minZ && z <= maxZ;

    const startK = pk(sx, sz);
    const goalK = pk(gx, gz);
    const gScore = new Map<number, number>();
    const fScore = new Map<number, number>();
    const came = new Map<number, number>();
    const closed = new Set<number>();
    const open: number[] = [startK];
    gScore.set(startK, 0);
    fScore.set(startK, this.heuristic(sx, sz, gx, gz));

    let expansions = 0;
    while (open.length > 0 && expansions < MAX_EXPANSIONS) {
      // Pop lowest-f (linear scan — open stays small within our caps).
      let best = 0;
      let bestF = fScore.get(open[0]) ?? Infinity;
      for (let k = 1; k < open.length; k++) {
        const f = fScore.get(open[k]) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          best = k;
        }
      }
      const cur = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (cur === goalK) return this.reconstruct(came, cur);
      if (closed.has(cur)) continue;
      closed.add(cur);
      expansions++;

      const cx = Math.floor(cur / 4096) - 1024;
      const cz = (cur % 4096) - 1024;
      const ch = this.field.groundY(cx, cz);

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (!inside(nx, nz)) continue;
          const nh = this.field.groundY(nx, nz);
          if (nh < 0) continue; // void / water
          const dy = nh - ch;
          if (dy > STEP_UP) continue; // too high to climb without jumping
          if (-dy > STEP_DOWN) continue; // too far to drop
          // Diagonals may not cut a blocked/too-steep corner.
          if (dx !== 0 && dz !== 0) {
            if (!this.steppable(ch, cx + dx, cz)) continue;
            if (!this.steppable(ch, cx, cz + dz)) continue;
          }
          const nk = pk(nx, nz);
          if (closed.has(nk)) continue;
          const step = dx !== 0 && dz !== 0 ? SQRT2 : 1;
          // Light climb penalty so flat routes win over needless clambering.
          const cost = step + (dy > 0 ? dy * 0.5 : 0);
          const tentative = (gScore.get(cur) ?? Infinity) + cost;
          if (tentative < (gScore.get(nk) ?? Infinity)) {
            came.set(nk, cur);
            gScore.set(nk, tentative);
            fScore.set(nk, tentative + this.heuristic(nx, nz, gx, gz));
            open.push(nk);
          }
        }
      }
    }
    return [];
  }

  /** Is the cell (x,z) walkable AND within one step of height `fromY`? */
  private steppable(fromY: number, x: number, z: number): boolean {
    const h = this.field.groundY(x, z);
    if (h < 0) return false;
    const dy = h - fromY;
    return dy <= STEP_UP && -dy <= STEP_DOWN;
  }

  /** Nearest walkable cell to (x,z) within a small ring, or null. */
  private nearestWalkable(x: number, z: number): { x: number; z: number } | null {
    if (this.field.walkable(x, z)) return { x, z };
    for (let r = 1; r <= GOAL_SNAP_RING; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (this.field.walkable(x + dx, z + dz)) return { x: x + dx, z: z + dz };
        }
      }
    }
    return null;
  }

  private heuristic(ax: number, az: number, bx: number, bz: number): number {
    const dx = Math.abs(ax - bx);
    const dz = Math.abs(az - bz);
    return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz); // octile
  }

  private reconstruct(came: Map<number, number>, end: number): THREE.Vector3[] {
    const cells: number[] = [];
    let c: number | undefined = end;
    let guard = 0;
    while (c !== undefined && guard++ < 4096) {
      cells.push(c);
      c = came.get(c);
    }
    cells.reverse();
    const pts: THREE.Vector3[] = [];
    for (const k of cells) {
      const x = Math.floor(k / 4096) - 1024;
      const z = (k % 4096) - 1024;
      pts.push(new THREE.Vector3(x + 0.5, 0, z + 0.5));
    }
    if (pts.length > 1) pts.shift(); // drop the agent's own cell
    return pts;
  }
}
