// ---------------------------------------------------------------------------
// ThreatSystem — bounded "aggro" tables.
// ---------------------------------------------------------------------------
// Framework-free. Each seeker keeps a small table of how much threat it holds
// toward each target id (the player id is a constant string). Threat builds when
// a target damages/provokes the seeker and decays exponentially over time, so
// attention naturally fades. Everything is bounded: a capped number of seekers,
// a capped table size per seeker, and a clamped per-entry value — a misbehaving
// caller can never make this grow without limit.
//
// The DirectorSystem layers target SELECTION on top of these numbers; this file
// only stores + ages them.
// ---------------------------------------------------------------------------

/** Most seekers tracked at once (older tables are evicted beyond this). */
const MAX_SEEKERS = 512;
/** Most targets a single seeker remembers. */
const MAX_TARGETS_PER_SEEKER = 16;
/** Hard ceiling on a single threat value. */
const MAX_THREAT = 1000;
/** Exponential decay rate (per second). Threat halves about every ~1.4s. */
const DECAY_PER_SEC = 0.5;
/** Below this a stale entry is dropped so tables stay small. */
const FORGET_BELOW = 0.5;

export class ThreatSystem {
  private tables = new Map<string, Map<string, number>>();

  /** Add `amount` threat from `seekerId` toward `targetId` (clamped, bounded). */
  add(seekerId: string, targetId: string, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    let table = this.tables.get(seekerId);
    if (!table) {
      if (this.tables.size >= MAX_SEEKERS) this.evictOldestSeeker();
      table = new Map();
      this.tables.set(seekerId, table);
    }
    const next = Math.min(MAX_THREAT, (table.get(targetId) ?? 0) + amount);
    if (!table.has(targetId) && table.size >= MAX_TARGETS_PER_SEEKER) {
      // Replace the seeker's weakest grudge rather than grow unbounded.
      this.dropWeakest(table);
    }
    table.set(targetId, next);
  }

  /** Current threat from `seekerId` toward `targetId` (0 if none). */
  get(seekerId: string, targetId: string): number {
    return this.tables.get(seekerId)?.get(targetId) ?? 0;
  }

  /** Age every table by `dt` seconds, pruning entries that fade to nothing. */
  decay(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || this.tables.size === 0) return;
    const factor = Math.exp(-DECAY_PER_SEC * dt);
    for (const [seeker, table] of this.tables) {
      for (const [target, value] of table) {
        const next = value * factor;
        if (next < FORGET_BELOW) table.delete(target);
        else table.set(target, next);
      }
      if (table.size === 0) this.tables.delete(seeker);
    }
  }

  /** Drop one entity from every table + its own table (e.g. on death). */
  forget(id: string): void {
    this.tables.delete(id);
    for (const table of this.tables.values()) table.delete(id);
  }

  clear(): void {
    this.tables.clear();
  }

  private dropWeakest(table: Map<string, number>): void {
    let weakestKey: string | null = null;
    let weakest = Infinity;
    for (const [k, v] of table) {
      if (v < weakest) {
        weakest = v;
        weakestKey = k;
      }
    }
    if (weakestKey !== null) table.delete(weakestKey);
  }

  private evictOldestSeeker(): void {
    // Map preserves insertion order, so the first key is the oldest table.
    const oldest = this.tables.keys().next().value;
    if (oldest !== undefined) this.tables.delete(oldest);
  }
}
