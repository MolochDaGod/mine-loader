import * as THREE from "three";

import type { CameraRig, Pose, RigContext } from "../types";
import type { LookController } from "../LookController";

const FOV = 60;
/** Default flight speed in world units / second. */
const DEFAULT_SPEED = 24;
const MIN_SPEED = 3;
const MAX_SPEED = 120;
/** Sprint multiplier while a Control key is held. */
const SPRINT_MUL = 2.5;
/** Velocity smoothing time-constant (seconds) — small = snappy, still glides. */
const ACCEL_TAU = 0.11;

// ---------------------------------------------------------------------------
// FlyRig — a free-fly ("spectator") editor camera. Pointer-locked mouse look
// via the shared LookController plus WASD flight along the view direction,
// Space to rise and Shift to sink (Minecraft-creative style). The scroll
// wheel scales the flight speed; Ctrl sprints. Toggled from the editor with
// the fly-camera hotkey (default Y). Never imports Engine.ts.
// ---------------------------------------------------------------------------
export class FlyRig implements CameraRig {
  readonly id = "fly" as const;
  readonly wantsPointerLock = true;

  /** Persisted between activations so the user's tuned speed sticks. */
  private speed = DEFAULT_SPEED;
  private readonly vel = new THREE.Vector3();

  // Scratch vectors (no per-frame allocation).
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();

  constructor(
    private readonly cam: THREE.PerspectiveCamera,
    private readonly look: LookController,
  ) {}

  activate(from: Pose) {
    // Seed the mouse-look from the outgoing view so the switch is seamless.
    this.look.setFromQuaternion(from.quat);
    this.cam.position.copy(from.pos);
    this.cam.fov = FOV;
    this.cam.updateProjectionMatrix();
    this.vel.set(0, 0, 0);
  }

  deactivate() {
    this.vel.set(0, 0, 0);
  }

  desiredPose(_ctx: RigContext): Pose {
    return {
      pos: this.cam.position.clone(),
      quat: this.look.quaternion(new THREE.Quaternion()),
      fov: FOV,
    };
  }

  update(ctx: RigContext) {
    const q = this.look.quaternion(this.quat);

    // Flight basis: forward follows the full look direction (pitch included)
    // so W flies where you're looking; right = forward x up for strafing.
    this.fwd.set(0, 0, -1).applyQuaternion(q);
    this.right.crossVectors(this.fwd, UP);
    if (this.right.lengthSq() > 1e-8) this.right.normalize();

    const k = ctx.keys;
    this.want.set(0, 0, 0);
    if (k.has("KeyW")) this.want.add(this.fwd);
    if (k.has("KeyS")) this.want.sub(this.fwd);
    if (k.has("KeyD")) this.want.add(this.right);
    if (k.has("KeyA")) this.want.sub(this.right);
    if (k.has("Space")) this.want.y += 1;
    if (k.has("ShiftLeft") || k.has("ShiftRight")) this.want.y -= 1;

    if (this.want.lengthSq() > 1e-8) this.want.normalize();
    const sprint = k.has("ControlLeft") || k.has("ControlRight") ? SPRINT_MUL : 1;
    this.want.multiplyScalar(this.speed * sprint);

    // Frame-rate-independent exponential ease toward the wanted velocity so
    // flight starts/stops with a short glide instead of hard steps.
    const blend = 1 - Math.exp(-ctx.dt / ACCEL_TAU);
    this.vel.lerp(this.want, blend);

    this.cam.position.addScaledVector(this.vel, ctx.dt);
    this.cam.quaternion.copy(q);
  }

  /** Scroll wheel scales flight speed (up = faster). */
  onWheel(deltaY: number) {
    const factor = Math.pow(1.15, -deltaY / 100);
    this.speed = THREE.MathUtils.clamp(this.speed * factor, MIN_SPEED, MAX_SPEED);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
