import * as THREE from "three";
import { Vector3 as YukaVec3 } from "yuka";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { TargetRef } from "../director/DirectorSystem";

// ---------------------------------------------------------------------------
// Perception — Yuka-vector line-of-sight "recognition" over the voxel world.
// ---------------------------------------------------------------------------
// The DirectorSystem still owns *who* is targetable (faction + threat + range);
// this module adds the missing sense: can the agent actually SEE the candidate,
// or is a wall in the way? It walks the segment between two points sampling
// ChunkWorld.isSolid (a bounded DDA-style march, capped step count) using Yuka's
// Vector3 for the math so identity/positions stay in the shared Yuka space.
//
// `recognize()` is deliberately permissive to avoid behavior regressions in the
// game modes: a *new* target must be in line of sight to be acquired (no more
// aggro through solid walls — the quality win), but an agent already locked onto
// a foe keeps it even when sight is briefly broken (so it can pursue around
// cover), and a very close foe is always recognized (contact range). The cost is
// one bounded LOS march per think tick, preserving the AI's per-frame budget.
//
// Imports are type-only from the engine (ChunkWorld/TargetRef), so no value
// dependency on the engine is introduced.
// ---------------------------------------------------------------------------

/** Max voxel steps an LOS march will sample before giving up (bounded cost).
 *  Comfortably covers the largest sight radius (guard sight 16, creature sights
 *  up to ~28) at one sample per voxel. */
const MAX_LOS_STEPS = 48;

/** Below this distance a target is always recognized regardless of occlusion
 *  (point-blank contact — matches how melee/contact damage already works). */
const CONTACT_DIST = 2.5;

const a = new YukaVec3();
const b = new YukaVec3();
const step = new YukaVec3();
const cursor = new YukaVec3();

/**
 * True when nothing solid blocks the straight segment from `from` to `to`.
 * Samples at roughly one voxel per step (bounded to MAX_LOS_STEPS) and treats a
 * solid, non-target voxel along the way as an occluder. The endpoints
 * themselves are not tested (the shooter and target voxels may be "inside" the
 * bodies). Eyes are lifted slightly so ground-level feet positions sight over
 * one-block lips rather than being blocked by their own standing voxel.
 */
export function hasLineOfSight(
  world: ChunkWorld,
  from: THREE.Vector3,
  to: THREE.Vector3,
  eyeHeight = 1.2,
): boolean {
  a.set(from.x, from.y + eyeHeight, from.z);
  b.set(to.x, to.y + eyeHeight, to.z);
  step.subVectors(b, a);
  const dist = step.length();
  if (dist < 1e-3) return true;
  const steps = Math.min(MAX_LOS_STEPS, Math.max(1, Math.ceil(dist)));
  step.multiplyScalar(1 / steps);
  cursor.copy(a);
  // Skip the first and last sample (endpoints sit inside the two bodies).
  for (let i = 1; i < steps; i++) {
    cursor.add(step);
    if (world.isSolid(Math.floor(cursor.x), Math.floor(cursor.y), Math.floor(cursor.z))) {
      return false;
    }
  }
  return true;
}

/**
 * Gate a director-acquired candidate through line-of-sight "recognition".
 *
 * - `null` candidate → `null` (nothing to recognize).
 * - Candidate is the SAME entity the agent already tracks → keep it (pursuit
 *   through brief cover; no LOS needed).
 * - Candidate within CONTACT_DIST → recognized (point-blank).
 * - Otherwise it must be in line of sight to be acquired.
 *
 * Returns the recognized target, or `null` when a fresh candidate is occluded.
 */
export function recognize(
  world: ChunkWorld,
  selfPos: THREE.Vector3,
  candidate: TargetRef | null,
  currentTargetId: string | null,
): TargetRef | null {
  if (!candidate) return null;
  if (currentTargetId && candidate.id === currentTargetId) return candidate;
  if (selfPos.distanceTo(candidate.pos) <= CONTACT_DIST) return candidate;
  return hasLineOfSight(world, selfPos, candidate.pos) ? candidate : null;
}

/**
 * Does the agent ACTUALLY see this point right now? Point-blank contact or a
 * clear line of sight — WITHOUT the sticky same-target exception `recognize`
 * grants. Use this to gate "last-seen" sight memory: `recognize` keeps an
 * ID-tracked foe through brief cover, so writing memory off `recognize`'s result
 * alone would let an occluded foe keep refreshing the remembered position (i.e.
 * track through walls). `canSee` is the strict "is it visible this instant" test.
 */
export function canSee(world: ChunkWorld, selfPos: THREE.Vector3, to: THREE.Vector3): boolean {
  if (selfPos.distanceTo(to) <= CONTACT_DIST) return true;
  return hasLineOfSight(world, selfPos, to);
}
