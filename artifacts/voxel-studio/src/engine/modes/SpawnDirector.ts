import type { CreatureSystem } from "../creatures/CreatureSystem";

// ---------------------------------------------------------------------------
// Spawn director — bounded wave/rule-based spawning on top of CreatureSystem.
// ---------------------------------------------------------------------------
// Modes describe *what* to spawn (kinds + counts); the director decides *how
// much* actually hits the world after difficulty scaling and hard caps. It
// never spawns past `maxAlive`, never spawns more than MAX_WAVE_SPAWN per entry,
// and tracks a cumulative `spawnedTotal` so modes can reason about progress.
// CreatureSystem owns its own caps (individuals/flock) too, so this stays a
// thin, safe orchestration layer — exactly the "bounded at the edge" shape the
// AI op interpreter uses.
// ---------------------------------------------------------------------------

export interface WaveSpawn {
  /** Registered creature kind id (e.g. "stalker", "swarmling"). */
  kind: string;
  count: number;
  cx?: number;
  cz?: number;
  spread?: number;
}

const MAX_WAVE_SPAWN = 80; // per single spawn entry, after scaling
const DEFAULT_MAX_ALIVE = 140; // director won't push the live count past this

function clampInt(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export class SpawnDirector {
  readonly maxAlive: number;
  private spawnedTotalCount = 0;

  constructor(
    private readonly creatures: CreatureSystem,
    maxAlive = DEFAULT_MAX_ALIVE,
  ) {
    this.maxAlive = Math.max(1, Math.floor(maxAlive));
  }

  /** Cumulative number of creatures this director has spawned since the last reset. */
  get spawnedTotal(): number {
    return this.spawnedTotalCount;
  }

  aliveCount(): number {
    return this.creatures.count;
  }

  /** Clear all creatures and reset the cumulative spawn counter. */
  reset(): void {
    this.spawnedTotalCount = 0;
    this.creatures.clear();
  }

  /** Spawn a wave; each entry's count is scaled by difficulty and hard-capped. */
  spawnWave(spawns: WaveSpawn[], difficulty = 0): number {
    const d = clamp01(difficulty);
    let made = 0;
    for (const s of spawns) {
      if (this.creatures.count >= this.maxAlive) break;
      const base = clampInt(s.count, 0, MAX_WAVE_SPAWN);
      if (base <= 0) continue;
      const scaled = clampInt(Math.round(base * (1 + d)), 1, MAX_WAVE_SPAWN);
      const room = this.maxAlive - this.creatures.count;
      const n = Math.min(scaled, room);
      if (n <= 0) break;
      const m = this.creatures.spawnMany(s.kind, n, s.cx ?? 0, s.cz ?? 0, s.spread ?? 16);
      made += m;
      this.spawnedTotalCount += m;
    }
    return made;
  }

  /** Spawn a single kind around a point (rule-based reinforcement). */
  spawnAround(
    kind: string,
    count: number,
    cx = 0,
    cz = 0,
    spread = 14,
    difficulty = 0,
  ): number {
    if (this.creatures.count >= this.maxAlive) return 0;
    const d = clamp01(difficulty);
    const base = clampInt(count, 0, MAX_WAVE_SPAWN);
    if (base <= 0) return 0;
    const scaled = clampInt(Math.round(base * (1 + d)), 1, MAX_WAVE_SPAWN);
    const room = this.maxAlive - this.creatures.count;
    const n = Math.min(scaled, room);
    if (n <= 0) return 0;
    const m = this.creatures.spawnMany(kind, n, cx, cz, spread);
    this.spawnedTotalCount += m;
    return m;
  }
}
