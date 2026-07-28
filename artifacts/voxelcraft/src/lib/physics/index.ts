export { WorldPhysics, type WorldPhysicsConfig } from "./WorldPhysics";
export { RapierHelper, wantPhysicsDebug } from "./RapierHelper";
export {
  HUMAN_CCT,
  VOXEL_CCT,
  PHYSICS_FIXED_DT,
  PHYSICS_GRAVITY_Y,
  CCT_OFFSET_M,
  RAPIER_CCT_CHECKLIST,
  applyCharacterControllerTuning,
  capsuleCenterFromFeet,
  feetFromCapsuleCenter,
  desiredMovementForStep,
  type CharacterControllerTuning,
} from "./characterControllerConfig";
export {
  createPlayerController,
  movePlayerController,
  teleportPlayerController,
  disposePlayerController,
  type PlayerControllerHandle,
  type MovePlayerResult,
} from "./RapierCharacterController";
export {
  RIGID_BODY_PRESETS,
  RIGID_BODY_USE,
  RIGID_BODY_RULES,
  type FleetRigidBodyRole,
  type RigidBodyPreset,
} from "./rigidBodyPresets";
export {
  COLLIDER_PRESETS,
  COLLIDER_USE,
  COLLIDER_RULES,
  COLLIDER_SHAPE_RULES,
  COLLISION_MEMBER,
  FILTER_ALL_FLEET,
  FILTER_SOLIDS,
  packCollisionGroups,
  unpackCollisionGroups,
  collisionGroupsInteract,
  applyColliderMaterial,
  type FleetColliderRole,
  type ColliderMaterialPreset,
  type ColliderShapeKind,
} from "./colliderPresets";
