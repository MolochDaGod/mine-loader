/**
 * Pure (THREE-free, headless-testable) grid pathfinding for dungeons.
 *
 * Derives a walkable cost grid from a `ResolvedDungeon` and runs A* over it so
 * foes/allies route room-to-room through doorways and around walls/hazards
 * instead of the open-arena "fan of headings" steering that jams on dungeon
 * walls. No engine or THREE coupling — it works on a plain `NavGrid` so it runs
 * in vitest on tiny fixtures.
 */
import type { ResolvedDungeon } from "./dungeonBuilder";

export interface NavGrid {
  gw: number;
  gh: number;
  /** Per-cell traversal cost; Infinity = impassable (wall/void/cracked wall). */
  cost: number[];
}

/** Extra cost to step onto a hazard cell (lava / spike trap). High enough that
 *  A* routes around it whenever a safer path exists, but finite so it will still
 *  cross when that's the only way through. */
export const HAZARD_COST = 16;

/**
 * Build the walkable cost grid from a resolved dungeon: solid rock walls, void
 * (outside the grid) and cracked walls (currently solid, mineable later) are
 * impassable; lava + spike cells are high-cost hazards; everything else (floor,
 * doors, water, props) costs 1. Built once when the dungeon loads.
 */
export function buildNavGrid(d: ResolvedDungeon): NavGrid {
  const gw = d.gw;
  const gh = d.gh;
  const cost = new Array<number>(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const info = d.cellInfo[i];
    if (!info || !info.open) {
      cost[i] = Infinity; // wall / void / cracked (solid until mined)
    } else if (info.feature === "lava" || info.feature === "spike") {
      cost[i] = HAZARD_COST;
    } else {
      cost[i] = 1;
    }
  }
  return { gw, gh, cost };
}

export interface NavCell {
  x: number;
  z: number;
}

// 8-connected movement (cardinals first, then diagonals).
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Binary min-heap of grid indices keyed by f-score (small, allocation-light). */
class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, prio: number) {
    this.items.push(item);
    this.prio.push(prio);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.prio[p] <= this.prio[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.items[0];
    const last = this.items.length - 1;
    this.swap(0, last);
    this.items.pop();
    this.prio.pop();
    let i = 0;
    const n = this.items.length;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let s = i;
      if (l < n && this.prio[l] < this.prio[s]) s = l;
      if (r < n && this.prio[r] < this.prio[s]) s = r;
      if (s === i) break;
      this.swap(i, s);
      i = s;
    }
    return top;
  }
  private swap(a: number, b: number) {
    const ti = this.items[a];
    this.items[a] = this.items[b];
    this.items[b] = ti;
    const tp = this.prio[a];
    this.prio[a] = this.prio[b];
    this.prio[b] = tp;
  }
}

/** Octile distance — admissible heuristic for 8-connected, unit/diagonal grids. */
function heuristic(dx: number, dz: number): number {
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  return ax + az + (Math.SQRT2 - 2) * Math.min(ax, az);
}

/**
 * A* from (sx,sz) to (gx,gz) over the cost grid. Returns the cell waypoint list
 * INCLUSIVE of both start and goal (start first), or null when the goal is
 * unreachable / either endpoint is off-grid or blocked. 8-connected with
 * corner-cut prevention (a diagonal step is only allowed when both orthogonal
 * cells it grazes are passable), so paths never clip through wall corners.
 */
export function findPath(
  grid: NavGrid,
  sx: number,
  sz: number,
  gx: number,
  gz: number,
): NavCell[] | null {
  const { gw, gh, cost } = grid;
  const inBounds = (x: number, z: number) =>
    x >= 0 && x < gw && z >= 0 && z < gh;
  if (!inBounds(sx, sz) || !inBounds(gx, gz)) return null;
  const start = sz * gw + sx;
  const goal = gz * gw + gx;
  if (!Number.isFinite(cost[start]) || !Number.isFinite(cost[goal])) return null;
  if (start === goal) return [{ x: sx, z: sz }];

  const n = gw * gh;
  const g = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap();

  g[start] = 0;
  open.push(start, heuristic(gx - sx, gz - sz));

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % gw;
    const cz = (cur - cx) / gw;
    for (const [dx, dz, base] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inBounds(nx, nz)) continue;
      const ni = nz * gw + nx;
      const c = cost[ni];
      if (!Number.isFinite(c) || closed[ni]) continue;
      // corner-cut guard: a diagonal step is only valid when both orthogonal
      // neighbours it passes are themselves walkable (no squeezing past walls).
      if (dx !== 0 && dz !== 0) {
        if (!Number.isFinite(cost[cz * gw + nx])) continue;
        if (!Number.isFinite(cost[nz * gw + cx])) continue;
      }
      const tentative = g[cur] + base * c;
      if (tentative < g[ni]) {
        g[ni] = tentative;
        came[ni] = cur;
        open.push(ni, tentative + heuristic(gx - nx, gz - nz));
      }
    }
  }

  if (came[goal] === -1 && goal !== start) return null;

  const path: NavCell[] = [];
  let node = goal;
  while (node !== -1) {
    const x = node % gw;
    const z = (node - x) / gw;
    path.push({ x, z });
    if (node === start) break;
    node = came[node];
  }
  path.reverse();
  return path;
}
