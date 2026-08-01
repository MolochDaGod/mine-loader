import { ChunkWorld } from "../core/ChunkWorld";
import { colorOf } from "../core/constants";
import type { BlockRegistry, LiquidKind } from "../blocks/BlockRegistry";

// ---------------------------------------------------------------------------
// LiquidSystem — bounded Minecraft-style flowing liquids (water + lava).
// ---------------------------------------------------------------------------
// A cellular automaton layered ON TOP of the voxel store. It never touches the
// engine (must NEVER import Engine.ts) and never animates the whole ocean: the
// active set is seeded ONLY from edits, so the millions of pre-existing ocean
// voxels stay inert unless a player actually disturbs them.
//
// Model (per managed liquid cell):
//   - SOURCE cells (player-placed liquid) carry level SOURCE_LEVEL and never dry.
//   - FLOWING cells carry a level 1..SOURCE_LEVEL-1 and recede/dry when their
//     support disappears. Water decays slowly (reach 7), lava fast (reach ~3).
// Unmanaged liquid already in the world (the ocean) is treated as a full source
// for support/flow checks but is never added to the active set, so it can feed a
// dug channel at its edge without the entire sea being simulated.
//
// Safety: the active set is drained into a snapshot each step (no mutate-while-
// iterate), there is a per-step cell budget, a hard cap on managed cells, and a
// cap on steps per frame — so adversarial/huge edits can't run away.
// ---------------------------------------------------------------------------

const SOURCE_LEVEL = 8;
/** Level lost per horizontal step — water spreads far, lava barely. */
const DECAY: Record<LiquidKind, number> = { water: 1, lava: 2 };

/** Simulation cadence. Lava only advances every Nth step (slower, gloopier). */
const STEP_INTERVAL = 0.1;
const LAVA_STEP_EVERY = 3;
const MAX_STEPS_PER_FRAME = 2;

/** Bounds so a pathological edit can never lock up the frame. */
const BUDGET_PER_STEP = 2048;
const MAX_MANAGED = 60000;

const NEIGHBORS_6: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const HORIZ_4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class LiquidSystem {
  /**
   * True while the system is performing its OWN voxel writes. The engine's edit
   * dispatcher checks this so it can skip re-seeding the sim from flow writes
   * (which would loop) while still relaying them to nav/net.
   */
  applying = false;

  /** Managed liquid cells → level (SOURCE_LEVEL = infinite source). */
  private levels = new Map<string, number>();
  /** Cells to evaluate on the next step. */
  private active = new Set<string>();

  private acc = 0;
  private stepCount = 0;
  private dirty = false;

  constructor(
    private readonly world: ChunkWorld,
    private readonly registry: BlockRegistry,
  ) {}

  private static key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  /**
   * React to an external (non-sim) voxel edit. Placing a liquid registers an
   * infinite source; any other edit just wakes the neighborhood so adjacent
   * managed liquid can flow into a freed cell or recede after losing support.
   */
  onExternalEdit(x: number, y: number, z: number, value: number): void {
    const kind = value !== 0 ? this.registry.liquidKind(value) : null;
    const key = LiquidSystem.key(x, y, z);
    if (kind) {
      if (this.levels.size < MAX_MANAGED || this.levels.has(key)) {
        this.levels.set(key, SOURCE_LEVEL);
      }
    } else {
      // The cell is now air or a solid — drop any managed entry it had.
      this.levels.delete(key);
    }
    this.active.add(key);
    for (const [dx, dy, dz] of NEIGHBORS_6) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      const nkey = LiquidSystem.key(nx, ny, nz);
      // Promote a previously-UNMANAGED liquid neighbor (e.g. the starter ocean's
      // edge) into a managed source so disturbing terrain beside it lets it flow
      // into the freed cell. Bounded by MAX_MANAGED; only the directly-touched
      // edge is promoted — the bulk ocean stays unmanaged (read-only support),
      // so this never cascades into simulating the whole sea.
      if (!this.levels.has(nkey) && this.levels.size < MAX_MANAGED) {
        if (this.registry.liquidKind(this.world.get(nx, ny, nz)) !== null) {
          this.levels.set(nkey, SOURCE_LEVEL);
        }
      }
      this.active.add(nkey);
    }
  }

  /** Drop all simulation state (call on bulk world loads/clears). */
  clear(): void {
    this.levels.clear();
    this.active.clear();
    this.acc = 0;
    this.stepCount = 0;
    this.dirty = false;
  }

  dispose(): void {
    this.clear();
  }

  /**
   * Advance the sim. Returns true if any voxel changed (the caller should then
   * flush the world to re-mesh). Cheap when nothing is flowing (empty active
   * set short-circuits).
   */
  tick(dt: number): boolean {
    if (this.active.size === 0) {
      this.acc = 0;
      return false;
    }
    this.acc += dt;
    let dirty = false;
    let steps = 0;
    while (this.acc >= STEP_INTERVAL && steps < MAX_STEPS_PER_FRAME) {
      this.acc -= STEP_INTERVAL;
      this.stepCount++;
      this.dirty = false;
      this.step(this.stepCount % LAVA_STEP_EVERY === 0);
      dirty = dirty || this.dirty;
      steps++;
    }
    // Don't let a backlog accumulate if the tab was backgrounded.
    if (this.acc > STEP_INTERVAL) this.acc = STEP_INTERVAL;
    return dirty;
  }

  // ------------------------------------------------------------------ stepping
  private step(lavaStep: boolean): void {
    // Drain-snapshot: process a frozen batch, collect the next active set
    // separately, so writes never mutate what we're iterating.
    const batch = this.active;
    this.active = new Set();
    const next = new Set<string>();
    let budget = BUDGET_PER_STEP;
    for (const key of batch) {
      if (budget <= 0) {
        next.add(key); // defer the remainder to the next step
        continue;
      }
      budget--;
      this.process(key, next, lavaStep);
    }
    for (const k of next) this.active.add(k);
  }

  private process(key: string, next: Set<string>, lavaStep: boolean): void {
    const level = this.levels.get(key);
    if (level === undefined) return; // only managed cells drive flow

    const [x, y, z] = key.split(",").map(Number);
    const v = this.world.get(x, y, z);
    const kind = this.registry.liquidKind(v);
    if (kind === null) {
      // Our managed cell was overwritten (mined / built over): unmanage it and
      // wake neighbors so dependent flows recede.
      this.levels.delete(key);
      this.wakeManagedNeighbors(x, y, z, next);
      return;
    }

    if (kind === "lava" && !lavaStep) {
      next.add(key); // lava advances on a slower cadence
      return;
    }

    const color = colorOf(v);
    if (level >= SOURCE_LEVEL) {
      // Sources never dry or recede; they just keep flowing outward.
      this.flowOut(x, y, z, kind, SOURCE_LEVEL, color, next);
      return;
    }

    // Flowing cell: recompute its level from current support.
    const desired = this.computeSupport(x, y, z, kind);
    if (desired < 1) {
      this.removeLiquid(x, y, z);
      this.levels.delete(key);
      this.wakeManagedNeighbors(x, y, z, next);
      return;
    }
    if (desired !== level) {
      this.levels.set(key, desired);
      this.wakeManagedNeighbors(x, y, z, next);
    }
    this.flowOut(x, y, z, kind, desired, color, next);
  }

  /** Highest level this flowing cell can sustain from its neighbors (0 = none). */
  private computeSupport(x: number, y: number, z: number, kind: LiquidKind): number {
    let best = 0;
    // Liquid directly above => this is a falling column; it stays (nearly) full.
    if (this.supply(x, y + 1, z, kind) > 0) best = SOURCE_LEVEL - 1;
    const d = DECAY[kind];
    for (const [dx, dz] of HORIZ_4) {
      const s = this.supply(x + dx, y, z + dz, kind);
      if (s > 0) best = Math.max(best, s - d);
    }
    return best;
  }

  /** The feed level a neighbor offers (0 if it isn't the same liquid). */
  private supply(x: number, y: number, z: number, kind: LiquidKind): number {
    if (y < 0) return 0;
    const v = this.world.get(x, y, z);
    if (this.registry.liquidKind(v) !== kind) return 0;
    const lv = this.levels.get(LiquidSystem.key(x, y, z));
    // Untracked liquid (the ocean) counts as a full source for support.
    return lv ?? SOURCE_LEVEL;
  }

  private flowOut(
    x: number,
    y: number,
    z: number,
    kind: LiquidKind,
    level: number,
    color: number,
    next: Set<string>,
  ): void {
    // Fall first: a liquid over a free cell drops a (nearly) full column and
    // does NOT also spread sideways, so it seeks holes before pooling.
    if (y - 1 >= 0 && this.canFlowInto(x, y - 1, z, kind, SOURCE_LEVEL - 1)) {
      this.setLiquid(x, y - 1, z, SOURCE_LEVEL - 1, color, next);
      return;
    }
    const childLevel = level - DECAY[kind];
    if (childLevel < 1) return;
    for (const [dx, dz] of HORIZ_4) {
      if (this.canFlowInto(x + dx, y, z + dz, kind, childLevel)) {
        this.setLiquid(x + dx, y, z + dz, childLevel, color, next);
      }
    }
  }

  /** Whether `kind` liquid at `targetLevel` may enter this cell. */
  private canFlowInto(
    x: number,
    y: number,
    z: number,
    kind: LiquidKind,
    targetLevel: number,
  ): boolean {
    if (y < 0) return false;
    const v = this.world.get(x, y, z);
    if (v === 0) return true; // empty air
    const k = this.registry.liquidKind(v);
    if (k !== kind) return false; // solid or a different liquid blocks the flow
    // Same liquid: only flow in if we would actually raise its level.
    const lv = this.levels.get(LiquidSystem.key(x, y, z)) ?? SOURCE_LEVEL;
    return targetLevel > lv;
  }

  private setLiquid(
    x: number,
    y: number,
    z: number,
    level: number,
    color: number,
    next: Set<string>,
  ): void {
    const key = LiquidSystem.key(x, y, z);
    if (!this.levels.has(key) && this.levels.size >= MAX_MANAGED) return;
    this.applying = true;
    this.world.setColor(x, y, z, color);
    this.applying = false;
    this.levels.set(key, level);
    this.dirty = true;
    next.add(key);
  }

  private removeLiquid(x: number, y: number, z: number): void {
    this.applying = true;
    this.world.remove(x, y, z);
    this.applying = false;
    this.dirty = true;
  }

  private wakeManagedNeighbors(x: number, y: number, z: number, next: Set<string>): void {
    for (const [dx, dy, dz] of NEIGHBORS_6) {
      const k = LiquidSystem.key(x + dx, y + dy, z + dz);
      if (this.levels.has(k)) next.add(k);
    }
  }

  /** Diagnostics: how many cells the sim is currently tracking. */
  get managedCount(): number {
    return this.levels.size;
  }
}
