import * as THREE from "three";

import type { CameraRig, Pose, RigContext } from "../types";

const FOV = 50;
const PITCH = THREE.MathUtils.degToRad(58); // tilt below horizontal
const PAN_SPEED = 24;
const ROT_SPEED = 1.6;
const EDGE = 0.94; // |ndc| beyond this triggers edge-pan
const MIN_DIST = 8;
const MAX_DIST = 70;
const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// StrategicRig — an RTS/MOBA-style angled top-down camera. Pans with WASD or
// screen-edge scrolling, rotates with Q/E, zooms with the wheel, and exposes a
// screen-to-ground helper so a click can be turned into a world position for
// selection or commands. It owns a ground-plane focus point plus yaw + zoom.
// ---------------------------------------------------------------------------
export class StrategicRig implements CameraRig {
  readonly id = "strategic" as const;
  readonly wantsPointerLock = false;

  private readonly focus = new THREE.Vector3(0, 0, 0);
  private yaw = 0;
  private distance = 34;

  constructor(private readonly cam: THREE.PerspectiveCamera) {}

  activate(from: Pose) {
    // Anchor the focus under the outgoing camera so the switch feels grounded.
    this.focus.set(from.pos.x, 0, from.pos.z);
    this.cam.fov = FOV;
    this.cam.updateProjectionMatrix();
  }

  deactivate() {}

  onWheel(deltaY: number) {
    this.distance = THREE.MathUtils.clamp(this.distance + Math.sign(deltaY) * 3, MIN_DIST, MAX_DIST);
  }

  /** Recenter the ground focus point on a world XZ (e.g. hero respawn). */
  setFocus(x: number, z: number) {
    this.focus.set(x, this.focus.y, z);
  }

  desiredPose(_ctx: RigContext): Pose {
    return this.pose();
  }

  update(ctx: RigContext) {
    this.applyInput(ctx);
    const p = this.pose();
    this.cam.position.copy(p.pos);
    this.cam.quaternion.copy(p.quat);
  }

  /** Convert a normalized-device pointer into a world point on the focus plane. */
  screenToGround(ndc: THREE.Vector2, cam: THREE.Camera): THREE.Vector3 | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, cam);
    const plane = new THREE.Plane(UP, -this.focus.y);
    const pt = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, pt) ? pt : null;
  }

  private applyInput(ctx: RigContext) {
    const { dt, keys, pointer, pointerInside } = ctx;

    if (keys.has("KeyQ")) this.yaw -= ROT_SPEED * dt;
    if (keys.has("KeyE")) this.yaw += ROT_SPEED * dt;

    // Ground basis: "forward" is the on-ground direction the camera looks along.
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const pan = new THREE.Vector3();
    if (keys.has("KeyW") || (pointerInside && pointer.y > EDGE)) pan.add(forward);
    if (keys.has("KeyS") || (pointerInside && pointer.y < -EDGE)) pan.sub(forward);
    if (keys.has("KeyD") || (pointerInside && pointer.x > EDGE)) pan.add(right);
    if (keys.has("KeyA") || (pointerInside && pointer.x < -EDGE)) pan.sub(right);

    if (pan.lengthSq() > 0) {
      // Pan faster when zoomed out so traversal stays comfortable.
      const speed = PAN_SPEED * dt * (this.distance / 34);
      this.focus.add(pan.normalize().multiplyScalar(speed));
    }
  }

  private pose(): Pose {
    const horiz = Math.cos(PITCH) * this.distance;
    const height = Math.sin(PITCH) * this.distance;
    const pos = new THREE.Vector3(
      this.focus.x + Math.sin(this.yaw) * horiz,
      this.focus.y + height,
      this.focus.z + Math.cos(this.yaw) * horiz,
    );
    const m = new THREE.Matrix4().lookAt(pos, this.focus, UP);
    const quat = new THREE.Quaternion().setFromRotationMatrix(m);
    return { pos, quat, fov: FOV };
  }
}
