import * as THREE from "three";

import { LookController } from "./LookController";
import { OrbitRig } from "./rigs/OrbitRig";
import { FlyRig } from "./rigs/FlyRig";
import { FollowRig } from "./rigs/FollowRig";
import { StrategicRig } from "./rigs/StrategicRig";
import { CinematicRig, type SerializedKeyframe } from "./rigs/CinematicRig";
import { poseFromCamera, type CameraRig, type CameraRigId, type Pose, type RigContext } from "./types";

const TRANSITION = 0.5;
const easeInOut = (x: number) => x * x * (3 - 2 * x);

// Scratch object reused to derive a look-at orientation without allocating.
const _kfHelper = new THREE.Object3D();

// ---------------------------------------------------------------------------
// CameraManager — owns a single shared render camera and a set of named rigs,
// and blends smoothly between them. Switching captures the outgoing pose and
// eases (position lerp + quaternion slerp + fov) toward the incoming rig's
// desired pose over a short window, after which the rig drives the camera
// directly. Pointer lock is engaged/released to match the active rig.
// ---------------------------------------------------------------------------
export class CameraManager {
  readonly camera: THREE.PerspectiveCamera;
  readonly look: LookController;
  readonly orbit: OrbitRig;
  readonly fly: FlyRig;
  readonly firstPerson: FollowRig;
  readonly thirdPerson: FollowRig;
  readonly strategic: StrategicRig;
  readonly cinematic: CinematicRig;

  private readonly rigs: Record<CameraRigId, CameraRig>;
  private active: CameraRig;
  private transition: { t: number; from: Pose; dur: number } | null = null;
  private readonly dom: HTMLElement;
  private readonly onChange: (() => void) | null;

  constructor(
    dom: HTMLElement,
    aspect: number,
    opts: { eyeOffset: number },
    onChange?: () => void,
  ) {
    this.dom = dom;
    this.onChange = onChange ?? null;

    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.05, 1000);
    this.look = new LookController(dom);
    this.look.onChange = () => this.onChange?.();

    this.orbit = new OrbitRig(this.camera, dom);
    this.fly = new FlyRig(this.camera, this.look);
    this.firstPerson = new FollowRig("firstPerson", this.camera, this.look, {
      eyeOffset: opts.eyeOffset,
      fov: 72,
    });
    this.thirdPerson = new FollowRig("thirdPerson", this.camera, this.look, {
      eyeOffset: opts.eyeOffset,
      fov: 66,
      // Tight "shoulder surf" defaults (overridden live by game-ui settings):
      // a close boom with a strong lateral offset to one shoulder.
      distance: 3,
      shoulder: 0.7,
    });
    this.strategic = new StrategicRig(this.camera);
    this.cinematic = new CinematicRig(this.camera);
    this.cinematic.onComplete = () => this.setRig("orbit", { instant: true });

    this.rigs = {
      orbit: this.orbit,
      fly: this.fly,
      firstPerson: this.firstPerson,
      thirdPerson: this.thirdPerson,
      strategic: this.strategic,
      cinematic: this.cinematic,
    };

    this.active = this.orbit;
    this.orbit.initDefault();

    dom.addEventListener("wheel", this.onWheel, { passive: true });
  }

  get activeId(): CameraRigId {
    return this.active.id;
  }

  get isPointerLocked(): boolean {
    return this.look.locked;
  }

  get isFollowActive(): boolean {
    return this.active.id === "firstPerson" || this.active.id === "thirdPerson";
  }

  setRig(id: CameraRigId, opts: { instant?: boolean; blendSeconds?: number } = {}) {
    if (id === this.active.id) return;
    const from = poseFromCamera(this.camera);
    this.active.deactivate();
    this.active = this.rigs[id];
    this.active.activate(from);

    if (this.active.wantsPointerLock) this.look.lock();
    else this.look.unlock();

    this.transition = opts.instant
      ? null
      : { t: 0, from, dur: Math.max(0.05, opts.blendSeconds ?? TRANSITION) };
    this.onChange?.();
  }

  requestPointerLock() {
    if (this.active.wantsPointerLock) this.look.lock();
  }

  /** Release pointer lock so the cursor is free (e.g. for an overlay/chat UI). */
  exitPointerLock() {
    this.look.unlock();
  }

  update(ctx: RigContext) {
    if (this.transition) {
      this.transition.t += ctx.dt / this.transition.dur;
      const k = easeInOut(Math.min(1, this.transition.t));
      const to = this.active.desiredPose(ctx);
      this.camera.position.lerpVectors(this.transition.from.pos, to.pos, k);
      this.camera.quaternion.copy(this.transition.from.quat).slerp(to.quat, k);
      const fov = this.transition.from.fov + (to.fov - this.transition.from.fov) * k;
      if (Math.abs(this.camera.fov - fov) > 0.01) {
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
      }
      if (this.transition.t >= 1) this.transition = null;
    } else {
      this.active.update(ctx);
    }
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Drive the camera FOV directly (for ADS zoom). No-ops during a rig
   *  transition so it doesn't fight the pose-blend fov lerp. */
  applyFov(fov: number) {
    if (this.transition) return;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // -------------------------------------------------------------- cinematic
  addKeyframe() {
    this.cinematic.addKeyframe();
  }
  /**
   * Author a keyframe from an explicit camera position + look-at target
   * (no dependence on the live camera). Used by AI-generated fly-throughs.
   */
  addKeyframeLookAt(
    px: number,
    py: number,
    pz: number,
    tx: number,
    ty: number,
    tz: number,
    fov?: number,
  ) {
    _kfHelper.position.set(px, py, pz);
    _kfHelper.up.set(0, 1, 0);
    _kfHelper.lookAt(tx, ty, tz);
    this.cinematic.addKeyframePose(_kfHelper.position, _kfHelper.quaternion, fov);
  }
  clearKeyframes() {
    this.cinematic.clear();
  }
  exportKeyframes(): SerializedKeyframe[] {
    return this.cinematic.exportKeyframes();
  }
  loadKeyframes(data: SerializedKeyframe[]) {
    this.cinematic.loadKeyframes(data);
  }
  get keyframeCount() {
    return this.cinematic.count;
  }
  playCinematic(duration: number, opts: { loop?: boolean } = {}) {
    if (this.cinematic.count < 2) return;
    this.setRig("cinematic", { instant: true });
    this.cinematic.play(duration, opts);
  }
  stopCinematic(opts: { blendSeconds?: number } = {}) {
    if (this.active.id !== "cinematic") return;
    if (opts.blendSeconds !== undefined) {
      this.setRig("orbit", { blendSeconds: opts.blendSeconds });
    } else {
      this.setRig("orbit", { instant: true });
    }
  }

  /** Screen (NDC) -> world point on the strategic focus plane. */
  screenToGround(ndc: THREE.Vector2): THREE.Vector3 | null {
    return this.strategic.screenToGround(ndc, this.camera);
  }

  /** Recenter the strategic camera focus on a world XZ point. */
  centerStrategic(x: number, z: number): void {
    this.strategic.setFocus(x, z);
  }

  private onWheel = (e: WheelEvent) => {
    this.active.onWheel?.(e.deltaY);
  };

  dispose() {
    this.dom.removeEventListener("wheel", this.onWheel);
    this.orbit.dispose();
    this.look.dispose();
  }
}
