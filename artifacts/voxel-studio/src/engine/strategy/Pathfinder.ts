import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { STRATEGY_BOUND } from "../core/constants";

// ---------------------------------------------------------------------------
// Pathfinder — A* grid navigation over the voxel terrain for strategy units.
// ---------------------------------------------------------------------------
// The world is sampled once (per mode run) into a fixed (2*STRATEGY_BOUND+1)^2 grid
// of column-top heights. A cell is impassable when its terrain rises into a
// wall (height >= WALL_HEIGHT) or when a structure footprint is stamped over
// it. Units walk on the surface (ground-snap), so paths only need to route
// around walls/buildings, not climb. Every search is capped (MAX_EXPANSIONS)
// and falls back to a straight line so it can never stall the frame.
//
// Terrain is static during a strategy match (build/mine are edit-mode only), so
// the height grid is sampled once and only the structure-occupancy layer is
// mutated as buildings spawn/die. Coordinates are world cells; index = x + BOUND.
// ---------------------------------------------------------------------------

const N = 2 * STRATEGY_BOUND + 1; // grid edge length
const WALL_HEIGHT = 3; // column-top at/above this blocks movement
const SCAN_Y = 48; // bounded column scan height
const MAX_EXPANSIONS = 6000; // hard cap on A* node pops per query
const SQRT2 = Math.SQRT2;

function idx(gx: number, gz: number): number {
  return gz * N + gx;
}

export class Pathfinder {
  private height = new Int16Array(N * N);
  /** Structure footprint occupancy (count of overlapping structures per cell). */
  private occ = new Uint8Array(N * N);
  private built = false;

  // A* scratch buffers reused across queries (no per-query allocation).
  private gScore = new Float32Array(N * N);
  private fScore = new Float32Array(N * N);
  private came = new Int32Array(N * N);
  private closed = new Uint8Array(N * N);
  private stamp = 0;
  private seen = new Int32Array(N * N); // visit stamp to lazily reset buffers

  constructor(private readonly world: ChunkWorld) {}

  /** Sample the terrain heightfield once. Call when a match starts. */
  build(): void {
    for (let gz = 0; gz < N; gz++) {
      const z = gz - STRATEGY_BOUND;
      for (let gx = 0; gx < N; gx++) {
        const x = gx - STRATEGY_BOUND;
        this.height[idx(gx, gz)] = this.world.columnTop(x, z, SCAN_Y);
      }
    }
    this.occ.fill(0);
    this.built = true;
  }

  /** Surface Y a walker stands on at a world cell (top voxel + 1, min 0). */
  surfaceY(x: number, z: number): number {
    const gx = x + STRATEGY_BOUND;
    const gz = z + STRATEGY_BOUND;
    if (gx < 0 || gz < 0 || gx >= N || gz >= N) return 0;
    return Math.max(0, this.height[idx(gx, gz)] + 1);
  }

  /** Stamp (delta = +1 add / -1 remove) a square structure footprint. */
  stampFootprint(cx: number, cz: number, half: number, delta: number): void {
    for (let dz = -half; dz <= half; dz++) {
      for (let dx = -half; dx <= half; dx++) {
        const gx = Math.round(cx) + dx + STRATEGY_BOUND;
        const gz = Math.round(cz) + dz + STRATEGY_BOUND;
        if (gx < 0 || gz < 0 || gx >= N || gz >= N) continue;
        const i = idx(gx, gz);
        const v = this.occ[i] + delta;
        this.occ[i] = Math.max(0, Math.min(255, v));
      }
    }
  }

  private passable(gx: number, gz: number): boolean {
    if (gx < 0 || gz < 0 || gx >= N || gz >= N) return false;
    const i = idx(gx, gz);
    if (this.occ[i] > 0) return false;
    return this.height[i] < WALL_HEIGHT;
  }

  /** Nearest passable cell to (gx,gz) within a small ring (for blocked goals). */
  private nearestOpen(gx: number, gz: number): number | null {
    if (this.passable(gx, gz)) return idx(gx, gz);
    for (let r = 1; r <= 6; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (this.passable(gx + dx, gz + dz)) return idx(gx + dx, gz + dz);
        }
      }
    }
    return null;
  }

  /**
   * Find a path from `start` to `goal` (world positions). Returns a list of
   * world-space waypoint centers (XZ; Y resolved by the caller via surfaceY), or
   * a single-point straight-line fallback when no route is found in budget.
   */
  findPath(start: THREE.Vector3, goal: THREE.Vector3): THREE.Vector3[] {
    const fallback = [new THREE.Vector3(goal.x, 0, goal.z)];
    if (!this.built) return fallback;

    const sx = Math.round(start.x) + STRATEGY_BOUND;
    const sz = Math.round(start.z) + STRATEGY_BOUND;
    const startOpen = this.nearestOpen(sx, sz);
    const goalOpen = this.nearestOpen(Math.round(goal.x) + STRATEGY_BOUND, Math.round(goal.z) + STRATEGY_BOUND);
    if (startOpen === null || goalOpen === null) return fallback;
    if (startOpen === goalOpen) return fallback;

    const s = ++this.stamp;
    const open: number[] = [startOpen];
    this.touch(startOpen, s);
    this.gScore[startOpen] = 0;
    this.fScore[startOpen] = this.heuristic(startOpen, goalOpen);
    this.came[startOpen] = -1;

    let expansions = 0;
    while (open.length > 0 && expansions < MAX_EXPANSIONS) {
      // Pop the lowest-f node (linear scan — fine for our capped grid sizes).
      let best = 0;
      for (let k = 1; k < open.length; k++) {
        if (this.fScore[open[k]] < this.fScore[open[best]]) best = k;
      }
      const cur = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (cur === goalOpen) return this.reconstruct(cur);
      if (this.closed[cur] === 1 && this.seen[cur] === s) continue;
      this.closed[cur] = 1;
      expansions++;

      const cgx = cur % N;
      const cgz = (cur - cgx) / N;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const ngx = cgx + dx;
          const ngz = cgz + dz;
          if (!this.passable(ngx, ngz)) continue;
          // Disallow diagonal moves that clip a blocked corner.
          if (dx !== 0 && dz !== 0) {
            if (!this.passable(cgx + dx, cgz) || !this.passable(cgx, cgz + dz)) continue;
          }
          const ni = idx(ngx, ngz);
          this.touch(ni, s);
          if (this.closed[ni] === 1) continue;
          const step = dx !== 0 && dz !== 0 ? SQRT2 : 1;
          const tentative = this.gScore[cur] + step;
          if (tentative < this.gScore[ni]) {
            this.came[ni] = cur;
            this.gScore[ni] = tentative;
            this.fScore[ni] = tentative + this.heuristic(ni, goalOpen);
            open.push(ni);
          }
        }
      }
    }
    return fallback;
  }

  /** Lazily reset a cell's per-query state the first time it's seen this stamp. */
  private touch(i: number, s: number): void {
    if (this.seen[i] !== s) {
      this.seen[i] = s;
      this.gScore[i] = Infinity;
      this.fScore[i] = Infinity;
      this.closed[i] = 0;
      this.came[i] = -1;
    }
  }

  private heuristic(a: number, b: number): number {
    const ax = a % N;
    const az = (a - ax) / N;
    const bx = b % N;
    const bz = (b - bx) / N;
    const dx = Math.abs(ax - bx);
    const dz = Math.abs(az - bz);
    // Octile distance.
    return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz);
  }

  private reconstruct(end: number): THREE.Vector3[] {
    const cells: number[] = [];
    let c = end;
    let guard = 0;
    while (c !== -1 && guard++ < N * N) {
      cells.push(c);
      c = this.came[c];
    }
    cells.reverse();
    const pts: THREE.Vector3[] = [];
    for (const ci of cells) {
      const gx = ci % N;
      const gz = (ci - gx) / N;
      pts.push(new THREE.Vector3(gx - STRATEGY_BOUND + 0.5, 0, gz - STRATEGY_BOUND + 0.5));
    }
    // Drop the first node (the unit's own cell) so it heads to the next step.
    if (pts.length > 1) pts.shift();
    return pts;
  }
}
