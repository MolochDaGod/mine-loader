import * as THREE from "three";

import type { CameraRig, Pose, RigContext } from "../types";

const FOV = 60;

/** Upper bound on stored keyframes (guards persistence + AI authoring). */
export const MAX_KEYFRAMES = 64;

/** Flat, JSON-safe form of a keyframe pose for persistence. */
export interface SerializedKeyframe {
  px: number;
  py: number;
  pz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  fov: number;
}

// ---------------------------------------------------------------------------
// CinematicRig — plays back captured keyframes as a smooth fly-through. Each
// keyframe stores a full pose (position + orientation + fov); playback eases
// position with smoothstep and slerps orientation. When playback finishes it
// fires `onComplete` so the manager can hand control back to the editor camera.
// ---------------------------------------------------------------------------
export class CinematicRig implements CameraRig {
  readonly id = "cinematic" as const;
  readonly wantsPointerLock = false;
  onComplete: (() => void) | null = null;

  private keys: Pose[] = [];
  private t = 0;
  private duration = 8;
  private playing = false;
  private looping = false;

  constructor(private readonly cam: THREE.PerspectiveCamera) {}

  get count() {
    return this.keys.length;
  }

  addKeyframe() {
    if (this.keys.length >= MAX_KEYFRAMES) return;
    this.keys.push({
      pos: this.cam.position.clone(),
      quat: this.cam.quaternion.clone(),
      fov: this.cam.fov,
    });
  }

  /** Add a keyframe from an explicit pose (used by AI-authored fly-throughs). */
  addKeyframePose(pos: THREE.Vector3, quat: THREE.Quaternion, fov = FOV) {
    if (this.keys.length >= MAX_KEYFRAMES) return;
    this.keys.push({ pos: pos.clone(), quat: quat.clone(), fov });
  }

  exportKeyframes(): SerializedKeyframe[] {
    return this.keys.map((k) => ({
      px: k.pos.x,
      py: k.pos.y,
      pz: k.pos.z,
      qx: k.quat.x,
      qy: k.quat.y,
      qz: k.quat.z,
      qw: k.quat.w,
      fov: k.fov,
    }));
  }

  loadKeyframes(data: SerializedKeyframe[]) {
    this.playing = false;
    this.t = 0;
    this.keys = (Array.isArray(data) ? data : [])
      .slice(0, MAX_KEYFRAMES)
      .filter(
        (d) =>
          d &&
          Number.isFinite(d.px) &&
          Number.isFinite(d.py) &&
          Number.isFinite(d.pz) &&
          Number.isFinite(d.qx) &&
          Number.isFinite(d.qy) &&
          Number.isFinite(d.qz) &&
          Number.isFinite(d.qw) &&
          // Reject degenerate (near-zero-length) quaternions that can't normalize.
          d.qx * d.qx + d.qy * d.qy + d.qz * d.qz + d.qw * d.qw > 1e-6,
      )
      .map((d) => ({
        pos: new THREE.Vector3(d.px, d.py, d.pz),
        // normalize() guards against drifted/denormalized stored quaternions.
        quat: new THREE.Quaternion(d.qx, d.qy, d.qz, d.qw).normalize(),
        fov: Number.isFinite(d.fov) ? THREE.MathUtils.clamp(d.fov, 10, 120) : FOV,
      }));
  }

  clear() {
    this.keys = [];
    this.playing = false;
  }

  play(duration: number, opts: { loop?: boolean } = {}): boolean {
    if (this.keys.length < 2) return false;
    this.duration = Math.max(1, duration);
    this.t = 0;
    this.playing = true;
    this.looping = opts.loop === true;
    return true;
  }

  activate(_from: Pose) {}

  deactivate() {
    this.playing = false;
    this.looping = false;
  }

  desiredPose(_ctx: RigContext): Pose {
    return this.sample();
  }

  update(ctx: RigContext) {
    if (!this.playing) return;
    this.t += ctx.dt / this.duration;
    if (this.t >= 1) {
      if (this.looping) {
        // Seamless wrap — authored loops repeat their closing keyframe at the
        // start, so t=1 and t=0 are the same pose.
        this.t -= Math.floor(this.t);
      } else {
        this.t = 1;
        this.playing = false;
      }
    }
    const p = this.sample();
    this.cam.position.copy(p.pos);
    this.cam.quaternion.copy(p.quat);
    if (Math.abs(this.cam.fov - p.fov) > 0.01) {
      this.cam.fov = p.fov;
      this.cam.updateProjectionMatrix();
    }
    if (!this.playing) this.onComplete?.();
  }

  private sample(): Pose {
    if (this.keys.length === 0) {
      return { pos: this.cam.position.clone(), quat: this.cam.quaternion.clone(), fov: this.cam.fov };
    }
    if (this.keys.length === 1) {
      const k = this.keys[0];
      return { pos: k.pos.clone(), quat: k.quat.clone(), fov: k.fov };
    }
    const seg = this.t * (this.keys.length - 1);
    const i = Math.min(this.keys.length - 2, Math.floor(seg));
    const f = seg - i;
    const ease = f * f * (3 - 2 * f);
    const a = this.keys[i];
    const b = this.keys[i + 1];
    return {
      pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, ease),
      quat: a.quat.clone().slerp(b.quat, ease),
      fov: a.fov + (b.fov - a.fov) * ease,
    };
  }
}
