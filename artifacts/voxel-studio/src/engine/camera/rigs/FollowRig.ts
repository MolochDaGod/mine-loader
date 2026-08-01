import * as THREE from "three";

import type { CameraRig, CameraRigId, Pose, RigContext } from "../types";
import type { LookController } from "../LookController";

export interface FollowOptions {
  /** Vertical offset from capsule center to the eye / focus point. */
  eyeOffset: number;
  fov: number;
  /** Boom distance for third-person (ignored for first-person). */
  distance?: number;
  /** Lateral over-shoulder offset for third-person. */
  shoulder?: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Default duration (seconds) of the over-shoulder swap when the player taps B.
 *  Kept short so it feels snappy but polished. Players can override this via the
 *  third-person camera settings (0 = instant snap, up to MAX_SHOULDER_SWAP). */
const DEFAULT_SHOULDER_SWAP_SECONDS = 0.2;

/** Upper clamp for the configurable swap duration so an absurd value can't make
 *  the camera crawl across the screen for seconds. */
const MAX_SHOULDER_SWAP_SECONDS = 0.4;

// ---------------------------------------------------------------------------
// FollowRig — drives the shared camera to track the physics player. One class
// covers both first-person (eye at the capsule) and third-person/over-shoulder
// (an orbiting boom, collision-aware so it never clips through terrain). Both
// modes read yaw/pitch from a shared LookController so toggling between them
// preserves facing.
// ---------------------------------------------------------------------------
export class FollowRig implements CameraRig {
  readonly wantsPointerLock = true;

  /** Smoothed third-person boom length (eased so wall-collision pull-in doesn't
   *  pop the camera). <0 until the first frame seeds it. */
  private curDist = -1;

  /** Which shoulder the over-shoulder camera sits over: +1 = right, -1 = left.
   *  Players flip this on the fly (and via settings); the lateral focus offset
   *  honours the sign so the avatar sits in the opposite screen corner. */
  shoulderSide: 1 | -1 = 1;

  /** Continuously-eased shoulder side actually applied to the lateral offset.
   *  Eases toward `shoulderSide` over `swapSeconds` so tapping B glides the
   *  camera to the other shoulder instead of snapping the offset's sign.
   *  Seeded to `shoulderSide` on activate so entering the mode never animates. */
  private curShoulderSide = 1;

  /** Configurable duration (seconds) of the shoulder swap easing. 0 = instant
   *  snap to the other shoulder; clamped to MAX_SHOULDER_SWAP_SECONDS. */
  private swapSeconds = DEFAULT_SHOULDER_SWAP_SECONDS;

  constructor(
    readonly id: CameraRigId, // "firstPerson" | "thirdPerson"
    private readonly cam: THREE.PerspectiveCamera,
    private readonly look: LookController,
    private readonly opts: FollowOptions,
  ) {}

  /** Boom distance for the over-shoulder framing (world units). */
  setDistance(d: number) {
    this.opts.distance = THREE.MathUtils.clamp(d, 1.5, 8);
  }

  /** Lateral over-shoulder offset magnitude (world units). */
  setShoulder(s: number) {
    this.opts.shoulder = THREE.MathUtils.clamp(s, 0, 2);
  }

  /** Pick which shoulder the camera sits over (true = left). */
  setShoulderSide(left: boolean) {
    this.shoulderSide = left ? -1 : 1;
  }

  /** How long (seconds) the B-tap shoulder swap eases for. 0 = instant snap. */
  setSwapSeconds(seconds: number) {
    this.swapSeconds = THREE.MathUtils.clamp(seconds, 0, MAX_SHOULDER_SWAP_SECONDS);
  }

  /** Flip to the opposite shoulder (runtime hotkey). */
  flipShoulder() {
    this.shoulderSide = this.shoulderSide === 1 ? -1 : 1;
  }

  activate(from: Pose) {
    this.look.setFromQuaternion(from.quat);
    this.cam.fov = this.opts.fov;
    this.cam.updateProjectionMatrix();
    // Snap the eased side to the target so re-entering the mode never animates.
    this.curShoulderSide = this.shoulderSide;
  }

  deactivate() {}

  desiredPose(ctx: RigContext): Pose {
    return this.computePose(ctx);
  }

  update(ctx: RigContext) {
    // Ease the applied shoulder side toward the target so a B-tap glides the
    // camera across to the other shoulder over the configurable swapSeconds
    // instead of snapping the lateral offset's sign. Linear step gives a precise
    // duration; swapSeconds == 0 snaps instantly.
    if (this.id === "thirdPerson" && this.curShoulderSide !== this.shoulderSide) {
      if (this.swapSeconds <= 0) {
        // Instant snap to the other shoulder — no easing.
        this.curShoulderSide = this.shoulderSide;
      } else {
        const max = (2 / this.swapSeconds) * ctx.dt;
        const delta = this.shoulderSide - this.curShoulderSide;
        this.curShoulderSide += THREE.MathUtils.clamp(delta, -max, max);
      }
    }
    const p = this.computePose(ctx);
    if (this.id === "thirdPerson") {
      // Frame-rate-independent exponential smoothing (time-constant based) so
      // the boom eases into place snappily without lagging behind the player.
      const kp = 1 - Math.exp(-ctx.dt / 0.07);
      const kr = 1 - Math.exp(-ctx.dt / 0.05);
      this.cam.position.lerp(p.pos, kp);
      this.cam.quaternion.slerp(p.quat, kr);
    } else {
      this.cam.position.copy(p.pos);
      this.cam.quaternion.copy(p.quat);
    }
  }

  private computePose(ctx: RigContext): Pose {
    const target = ctx.target ?? new THREE.Vector3();
    const fov = this.opts.fov;

    if (this.id === "firstPerson") {
      const pos = new THREE.Vector3(target.x, target.y + this.opts.eyeOffset, target.z);
      return { pos, quat: this.look.quaternion(), fov };
    }

    // Third-person: a TIGHT over-the-shoulder ("shoulder surf") boom. The focus
    // sits at eye level (not mid-torso) and is pushed laterally toward the
    // chosen shoulder, so the avatar occupies a screen corner and never blocks
    // the centre reticle.
    //
    // Aim alignment: the camera is oriented with lookAt(pos -> focus), and pos =
    // focus + dir*dist where dir is the look's backward vector, so camera-forward
    // == look-forward EXACTLY regardless of the lateral shoulder offset. The
    // hitscan (combat) fires from the camera position along camera-forward, so
    // the screen-centre crosshair always lands where shots go — the shoulder
    // offset only translates the camera sideways, it never tilts the aim.
    const euler = new THREE.Euler(this.look.pitch, this.look.yaw, 0, "YXZ");
    const focus = new THREE.Vector3(target.x, target.y + this.opts.eyeOffset, target.z);
    if (this.opts.shoulder) {
      const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, this.look.yaw, 0, "YXZ"));
      focus.add(right.multiplyScalar(this.opts.shoulder * this.curShoulderSide));
    }

    const dist = this.opts.distance ?? 3;
    // Behind = opposite of the look direction.
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(euler);

    // Collision-aware framing: if a wall sits between focus and the boom end,
    // pull the camera in so it never clips into terrain.
    let targetDist = dist;
    if (ctx.raycast) {
      const hit = ctx.raycast(focus, dir, dist);
      if (hit && hit.distance < dist) {
        targetDist = Math.max(0.7, hit.distance - 0.25);
      }
    }

    // Ease the boom length: snap OUT slowly but pull IN immediately so the
    // camera never momentarily clips through a wall it just hit.
    if (this.curDist < 0 || targetDist < this.curDist) {
      this.curDist = targetDist;
    } else {
      this.curDist += (targetDist - this.curDist) * (1 - Math.exp(-ctx.dt / 0.18));
    }

    const pos = focus.clone().add(dir.multiplyScalar(this.curDist));
    const m = new THREE.Matrix4().lookAt(pos, focus, UP);
    const quat = new THREE.Quaternion().setFromRotationMatrix(m);
    return { pos, quat, fov };
  }
}
