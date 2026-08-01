import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { CameraRig, Pose, RigContext } from "../types";

const FOV = 60;

// ---------------------------------------------------------------------------
// OrbitRig — the free-orbit editing camera. Wraps OrbitControls bound to the
// shared render camera. Disabled while another rig is active so its DOM
// listeners stay dormant.
// ---------------------------------------------------------------------------
export class OrbitRig implements CameraRig {
  readonly id = "orbit" as const;
  readonly wantsPointerLock = false;
  readonly controls: OrbitControls;

  private activatePose: Pose | null = null;

  constructor(
    private readonly cam: THREE.PerspectiveCamera,
    dom: HTMLElement,
  ) {
    this.controls = new OrbitControls(cam, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 4, 0);
    // Navigation is the default drag action so the user can move around the
    // world without editing: LEFT orbits, RIGHT pans, MIDDLE orbits, wheel
    // zooms. Editing happens on a *click* (handled in the Engine). While Shift
    // is held the LEFT/RIGHT buttons are released so a Shift-drag box-sweep
    // doesn't also move the camera — wired through setNavModifiers().
    this.applyButtons();
    this.controls.enabled = false;
  }

  /**
   * Re-map the orbit/pan camera buttons for the current keyboard modifiers.
   * Called by the Engine on Shift/Ctrl key changes while editing (Shift =
   * box sweep, Ctrl = selection sweep — both need LEFT freed).
   */
  setNavModifiers(modifier: boolean) {
    this.applyButtons(modifier);
  }

  private applyButtons(shift = false) {
    // Shift frees LEFT/RIGHT for the editor's box-sweep; otherwise both drag the
    // camera (LEFT orbit, RIGHT pan) alongside the MIDDLE-button orbit.
    this.controls.mouseButtons = shift
      ? { MIDDLE: THREE.MOUSE.ROTATE }
      : {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.ROTATE,
          RIGHT: THREE.MOUSE.PAN,
        };
  }

  /** Initial editor framing at startup (no transition). */
  initDefault() {
    this.cam.position.set(24, 22, 24);
    this.cam.fov = FOV;
    this.cam.updateProjectionMatrix();
    this.controls.target.set(0, 4, 0);
    this.cam.lookAt(this.controls.target);
    this.controls.enabled = true;
  }

  activate(from: Pose) {
    // Inherit the outgoing view; aim the orbit pivot a few units ahead so the
    // editor camera keeps a sensible focus to rotate around.
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(from.quat);
    this.controls.target.copy(from.pos).add(fwd.multiplyScalar(12));
    this.cam.position.copy(from.pos);
    this.cam.quaternion.copy(from.quat);
    this.cam.fov = FOV;
    this.cam.updateProjectionMatrix();
    this.activatePose = { pos: from.pos.clone(), quat: from.quat.clone(), fov: FOV };
    this.controls.enabled = true;
  }

  deactivate() {
    this.controls.enabled = false;
  }

  desiredPose(_ctx: RigContext): Pose {
    return (
      this.activatePose ?? {
        pos: this.cam.position.clone(),
        quat: this.cam.quaternion.clone(),
        fov: FOV,
      }
    );
  }

  update(_ctx: RigContext) {
    this.controls.update();
  }

  dispose() {
    this.controls.dispose();
  }
}
