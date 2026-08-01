import * as THREE from "three";

// ---------------------------------------------------------------------------
// TargetingSystem — focus / soft-lock / hard-lock target selection for play
// mode. Framework-free (no Engine import): the Engine feeds it live candidates
// each frame and reads back the current focus.
//
// Three tiers:
//  - FOCUS (soft-lock): the best candidate near the camera's aim — closest to
//    the crosshair inside a generous cone + range. Recomputed every frame with
//    hysteresis so it doesn't flicker between two nearby enemies. Used for the
//    on-screen focus reticle and MELEE aim assist only — hitscan guns always
//    shoot exactly where the crosshair points (no bullet magnetism).
//  - HARD LOCK: an explicit player toggle that pins the current focus target.
//    While locked, the Engine gently steers the camera toward the target. The
//    lock breaks when the target dies, despawns, or leaves the break range.
//  - none: no candidate in the cone.
// ---------------------------------------------------------------------------

/** A live, targetable entity (creatures/NPCs), rebuilt by the owner each frame. */
export interface TargetCandidate {
  /** Stable entity identity (same `owner` as its Hittables). */
  owner: unknown;
  /** Live world position (entity center, feet-ish). */
  pos: THREE.Vector3;
  /** World-space height of the body (reticle + aim point offset). */
  height: number;
  /** Display name for the HUD plate. */
  name: string;
  /** Health fraction 0..1 for the HUD plate. */
  hp01: number;
}

/** The resolved focus for this frame (what the Engine/HUD consume). */
export interface TargetSnapshot {
  owner: unknown;
  name: string;
  hp01: number;
  dist: number;
  /** True when this is an explicit hard lock (steers the camera). */
  hard: boolean;
  /** World point to indicate/steer toward (upper chest of the target). */
  aimPoint: THREE.Vector3;
}

/** Soft-focus acquisition: generous cone + range around the crosshair. */
const SOFT_RANGE = 30;
const SOFT_CONE_COS = Math.cos(THREE.MathUtils.degToRad(32));
/** Sticky bonus so the current focus isn't stolen by a marginally better one. */
const STICKY_MUL = 0.72;
/** Hard locks hold to a longer leash before breaking. */
const HARD_BREAK_RANGE = 44;

export class TargetingSystem {
  private softOwner: unknown = null;
  private hardOwner: unknown = null;
  private snapshot: TargetSnapshot | null = null;

  private readonly _d = new THREE.Vector3();

  /** Re-evaluate focus/lock against this frame's live candidates. */
  update(origin: THREE.Vector3, forward: THREE.Vector3, candidates: TargetCandidate[]): void {
    // --- hard lock: validate it still holds -------------------------------
    if (this.hardOwner !== null) {
      const c = candidates.find((x) => x.owner === this.hardOwner);
      const dist = c ? c.pos.distanceTo(origin) : Infinity;
      if (!c || c.hp01 <= 0 || dist > HARD_BREAK_RANGE) {
        this.hardOwner = null; // broken: dead, despawned, or out of leash
      } else {
        this.snapshot = this.toSnapshot(c, dist, true);
        // Keep soft focus tracking underneath so releasing falls back sanely.
        this.softOwner = this.pickSoft(origin, forward, candidates)?.owner ?? null;
        return;
      }
    }

    // --- soft focus --------------------------------------------------------
    const best = this.pickSoft(origin, forward, candidates);
    this.softOwner = best?.owner ?? null;
    this.snapshot = best ? this.toSnapshot(best, best.pos.distanceTo(origin), false) : null;
  }

  /** Toggle a hard lock on the current focus. Returns true when now locked. */
  toggleLock(): boolean {
    if (this.hardOwner !== null) {
      this.hardOwner = null;
      return false;
    }
    if (this.softOwner !== null) {
      this.hardOwner = this.softOwner;
      return true;
    }
    return false;
  }

  /** The current focus/lock for this frame (null = nothing in the cone). */
  current(): TargetSnapshot | null {
    return this.snapshot;
  }

  get isHardLocked(): boolean {
    return this.hardOwner !== null;
  }

  /** Drop all state (mode exits, deaths, world rebuilds). */
  clear(): void {
    this.softOwner = null;
    this.hardOwner = null;
    this.snapshot = null;
  }

  // --------------------------------------------------------------- internals
  private pickSoft(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    candidates: TargetCandidate[],
  ): TargetCandidate | null {
    let best: TargetCandidate | null = null;
    let bestScore = Infinity;
    for (const c of candidates) {
      if (c.hp01 <= 0) continue;
      const d = this._d.copy(c.pos).sub(origin);
      d.y += c.height * 0.6; // aim at the chest, not the feet
      const dist = d.length();
      if (dist < 0.5 || dist > SOFT_RANGE) continue;
      d.divideScalar(dist);
      const cos = d.dot(forward);
      if (cos < SOFT_CONE_COS) continue;
      // Score: mostly angular offset from the crosshair, lightly distance.
      let score = (1 - cos) * 10 + dist * 0.03;
      if (c.owner === this.softOwner) score *= STICKY_MUL; // hysteresis
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  private toSnapshot(c: TargetCandidate, dist: number, hard: boolean): TargetSnapshot {
    return {
      owner: c.owner,
      name: c.name,
      hp01: c.hp01,
      dist,
      hard,
      aimPoint: c.pos.clone().add(new THREE.Vector3(0, c.height * 0.6, 0)),
    };
  }
}
