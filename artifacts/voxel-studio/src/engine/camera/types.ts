import * as THREE from "three";

// ---------------------------------------------------------------------------
// Camera rig contracts. The CameraManager owns ONE shared render camera; each
// rig knows how to drive it for a particular view (edit orbit, first/third
// person follow, strategic top-down, cinematic playback). Rigs expose both a
// pure `desiredPose` (used to blend during transitions) and an imperative
// `update` (used once a rig is fully active).
// ---------------------------------------------------------------------------

export type CameraRigId =
  | "orbit"
  | "fly"
  | "firstPerson"
  | "thirdPerson"
  | "strategic"
  | "cinematic";

/** A camera pose snapshot: position, orientation and field of view. */
export interface Pose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  fov: number;
}

/** A world-space ray test (provided by physics) used for collision-aware framing. */
export type WorldRaycast = (
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
) => { distance: number; point: THREE.Vector3 } | null;

/** Per-frame inputs handed to the active rig. */
export interface RigContext {
  dt: number;
  keys: Set<string>;
  /** Physics player capsule CENTER (follow rigs track this), or null in edit. */
  target: THREE.Vector3 | null;
  /** Pointer position in normalized device coords ([-1,1], y up). */
  pointer: THREE.Vector2;
  /** Whether the pointer is currently inside the viewport (for edge-pan). */
  pointerInside: boolean;
  /** World ray test for collision-aware framing, or null before physics boots. */
  raycast: WorldRaycast | null;
}

export interface CameraRig {
  readonly id: CameraRigId;
  /** True if this rig should hold pointer lock (mouse-look) while active. */
  readonly wantsPointerLock: boolean;
  /** Called when the rig becomes active; `from` is the outgoing camera pose. */
  activate(from: Pose): void;
  /** Called when the rig is replaced. */
  deactivate(): void;
  /** Pure target pose for this frame (used to blend during transitions). */
  desiredPose(ctx: RigContext): Pose;
  /** Imperatively drive the shared camera (called once the rig is settled). */
  update(ctx: RigContext): void;
  /** Optional mouse-wheel handler (e.g. strategic zoom). */
  onWheel?(deltaY: number): void;
}

export function poseFromCamera(cam: THREE.PerspectiveCamera): Pose {
  return { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
}
