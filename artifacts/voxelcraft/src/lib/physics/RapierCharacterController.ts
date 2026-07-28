/**
 * RapierCharacterController — thin wrapper around Rapier CCT.
 *
 * Usage (position-based kinematic — recommended):
 *   const ctrl = phys.createPlayerController(feetPos);
 *   // each fixed step:
 *   const feet = phys.movePlayer(ctrl, wishVelX, wishVelZ, jumpPressed, dt);
 *
 * Avoids common mistakes:
 *   - Does not use dynamic body for player (immune to gravity forces by design)
 *   - Applies gravity in desired translation
 *   - setNextKinematicTranslation (not raw setTranslation on kinematic)
 *   - SI capsule sizes from characterControllerConfig
 */
import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import {
  HUMAN_CCT,
  VOXEL_CCT,
  applyCharacterControllerTuning,
  capsuleCenterFromFeet,
  feetFromCapsuleCenter,
  desiredMovementForStep,
  type CharacterControllerTuning,
  PHYSICS_FIXED_DT,
} from "./characterControllerConfig";

export type { CharacterControllerTuning };
export { HUMAN_CCT, VOXEL_CCT, PHYSICS_FIXED_DT };

export interface PlayerControllerHandle {
  id: string;
  rigidBody: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller: RAPIER.KinematicCharacterController;
  tuning: CharacterControllerTuning;
  /** vertical velocity m/s (we own gravity) */
  verticalVel: number;
  grounded: boolean;
}

export interface MovePlayerResult {
  feet: THREE.Vector3;
  center: THREE.Vector3;
  grounded: boolean;
  /** corrected movement this step */
  corrected: THREE.Vector3;
  collisionCount: number;
}

/**
 * Create player capsule + CCT on a Rapier world.
 * Body is kinematic position-based — do NOT apply forces to it.
 */
export function createPlayerController(
  world: RAPIER.World,
  RAPIER_NS: typeof RAPIER,
  feet: THREE.Vector3,
  tuning: CharacterControllerTuning = HUMAN_CCT,
  id = "player",
): PlayerControllerHandle {
  const center = capsuleCenterFromFeet(
    feet.x,
    feet.y,
    feet.z,
    tuning.radius,
    tuning.halfHeight,
  );

  const rigidBody = world.createRigidBody(
    RAPIER_NS.RigidBodyDesc.kinematicPositionBased().setTranslation(
      center.x,
      center.y,
      center.z,
    ),
  );

  // Density unused for kinematic, but set for consistency if switched
  const collider = world.createCollider(
    RAPIER_NS.ColliderDesc.capsule(tuning.halfHeight, tuning.radius)
      .setFriction(0.0) // CCT handles sliding; high friction fights CCT
      .setRestitution(0)
      .setDensity(1),
    rigidBody,
  );

  const controller = world.createCharacterController(tuning.offset);
  applyCharacterControllerTuning(controller, tuning);

  return {
    id,
    rigidBody,
    collider,
    controller,
    tuning,
    verticalVel: 0,
    grounded: false,
  };
}

/**
 * One simulation step of CCT movement.
 * @param wishDirXZ unit-ish horizontal wish (world XZ), scaled by walk speed inside
 * @param sprint whether sprint multiplier applies
 * @param jump if true and grounded, set jump vertical vel
 * @param dt fixed step — prefer PHYSICS_FIXED_DT
 */
export function movePlayerController(
  handle: PlayerControllerHandle,
  wishDirXZ: { x: number; z: number },
  opts: {
    sprint?: boolean;
    jump?: boolean;
    dt?: number;
    /** optional custom horizontal speed override m/s */
    speed?: number;
  } = {},
): MovePlayerResult {
  const dt = opts.dt ?? PHYSICS_FIXED_DT;
  const t = handle.tuning;

  if (handle.grounded && opts.jump) {
    handle.verticalVel = t.jumpSpeed;
    handle.grounded = false;
  }

  const spd =
    (opts.speed ?? t.maxWalkSpeed) * (opts.sprint ? t.sprintMult : 1);
  // Normalize wish on XZ only
  let wx = wishDirXZ.x;
  let wz = wishDirXZ.z;
  const len = Math.hypot(wx, wz);
  if (len > 1e-6) {
    wx = (wx / len) * spd;
    wz = (wz / len) * spd;
  } else {
    wx = 0;
    wz = 0;
  }

  const desired = desiredMovementForStep(
    wx,
    wz,
    handle.verticalVel,
    dt,
    t.gravityY,
  );
  handle.verticalVel = desired.nextVerticalVel;

  handle.controller.computeColliderMovement(handle.collider, {
    x: desired.dx,
    y: desired.dy,
    z: desired.dz,
  });

  const corr = handle.controller.computedMovement();
  const pos = handle.rigidBody.translation();
  const next = {
    x: pos.x + corr.x,
    y: pos.y + corr.y,
    z: pos.z + corr.z,
  };

  // Position-based kinematic: use next kinematic translation (Rapier docs)
  handle.rigidBody.setNextKinematicTranslation(next);

  handle.grounded = handle.controller.computedGrounded();
  if (handle.grounded && handle.verticalVel < 0) {
    handle.verticalVel = 0;
  }

  const feet = feetFromCapsuleCenter(
    next.x,
    next.y,
    next.z,
    t.radius,
    t.halfHeight,
  );

  return {
    feet: new THREE.Vector3(feet.x, feet.y, feet.z),
    center: new THREE.Vector3(next.x, next.y, next.z),
    grounded: handle.grounded,
    corrected: new THREE.Vector3(corr.x, corr.y, corr.z),
    collisionCount: handle.controller.numComputedCollisions(),
  };
}

/** Teleport feet (e.g. respawn) — resets vertical vel. */
export function teleportPlayerController(
  handle: PlayerControllerHandle,
  feet: THREE.Vector3,
): void {
  const c = capsuleCenterFromFeet(
    feet.x,
    feet.y,
    feet.z,
    handle.tuning.radius,
    handle.tuning.halfHeight,
  );
  handle.rigidBody.setNextKinematicTranslation(c);
  handle.rigidBody.setTranslation(c, true);
  handle.verticalVel = 0;
  handle.grounded = false;
}

export function disposePlayerController(
  world: RAPIER.World,
  handle: PlayerControllerHandle,
): void {
  try {
    world.removeCharacterController(handle.controller);
  } catch {
    /* already freed */
  }
  try {
    world.removeCollider(handle.collider, true);
    world.removeRigidBody(handle.rigidBody);
  } catch {
    /* already freed */
  }
}
