import * as THREE from "three";
import type { AssetManager } from "../assets/AssetManager";
import type { MeleeSwingState, SwingDir } from "../combat/MeleeSystem";

/**
 * First-person VIEWMODEL layer — the "item in hand" you see in first person.
 *
 * Renders the currently-held weapon GLB in a SEPARATE overlay scene with its own
 * camera, drawn as a second pass AFTER the world with the depth buffer cleared
 * (`renderer.clearDepth()`), exactly like Minecraft's held-item pass. That two-
 * pass overlay is what keeps the gun pinned to the screen and stops it from
 * clipping into nearby walls/voxels — the world's depth never occludes it.
 *
 * MUST NEVER import Engine.ts. The Engine owns it, feeds it the weapon URL +
 * per-frame motion (speed / look-delta / aim / recoil / melee swing), and calls
 * render() right after the main world render. The held mesh is an independent
 * AssetManager clone (shares GPU geometry/material — so this system only ever
 * transforms wrapper groups, never mutates materials).
 *
 * MELEE mode (setMeleeMode): the weapon is re-gripped as a two-handed blade
 * held low-right with the blade up, and the per-frame `swing` state from the
 * MeleeSystem FSM drives a DIRECTIONAL swing animation — windup pulls the
 * weapon back opposite the swing direction, the active window sweeps it across
 * the screen along the direction, recover eases back to rest. During the
 * active window a crescent slash trail is flashed across the screen oriented
 * to the same direction, so every attack visibly reads as right / left /
 * overhead / thrust.
 *
 * Coordinate space: the viewmodel camera sits at the origin looking down -Z, so
 * "into the screen" is -Z, right is +X, up is +Y. All the pose constants below
 * are tuned by eye (headless WebGL can't screenshot the 3D view) — nudge them
 * here if the weapon sits/points wrong in-app.
 */

/** Longest-axis size (camera-space units) the gun is normalized to. */
const FIT_SIZE = 0.52;
/** Melee weapons get a bigger fit — a sword at gun size reads like a toy. */
const MELEE_FIT_SIZE = 0.8;
/** Fixed viewmodel FOV — independent of the world camera's ADS zoom so the gun
 *  keeps a constant on-screen size while the world zooms. */
const VM_FOV = 62;
/** Near/far for the tiny overlay frustum. */
const VM_NEAR = 0.01;
const VM_FAR = 8;

/** Rest pose (hip-fire): gun parked lower-right, barrel angled into the screen. */
const REST_POS = new THREE.Vector3(0.22, -0.2, -0.5);
const REST_EULER = new THREE.Euler(0.05, -0.32, 0.06);
/** Aim-down-sights pose: pulled to screen-center and leveled. */
const ADS_POS = new THREE.Vector3(0.0, -0.135, -0.36);
const ADS_EULER = new THREE.Euler(0, 0, 0);
/** Melee rest pose: blade held low-right, tip up and slightly inward — a ready
 *  guard stance rather than a rifle hold. (Melee GLBs model the blade along +Y,
 *  so no extra base orientation is needed to point it up.) */
const MELEE_REST_POS = new THREE.Vector3(0.3, -0.32, -0.52);
const MELEE_REST_EULER = new THREE.Euler(-0.16, -0.22, 0.14);
/** Base orientation applied to the raw GLB so its barrel points -Z (into the
 *  screen). PER PACK: toon-shooter guns model the barrel along -X (yaw -90°
 *  brings it forward), while the voxel-arsenal equip guns model it along +Z
 *  (yaw 180°). Melee blades run along +Y, which every yaw leaves untouched. */
const MODEL_BASE_EULER = new THREE.Euler(0, -Math.PI / 2, 0);
const ARSENAL_BASE_EULER = new THREE.Euler(0, Math.PI, 0);
const baseEulerFor = (url: string): THREE.Euler =>
  url.includes("toon-shooter") ? MODEL_BASE_EULER : ARSENAL_BASE_EULER;

/** View-bob: cycles/sec scales with speed; amplitude clamps so a sprint doesn't
 *  swing the gun off-screen. */
const BOB_FREQ = 9;
const BOB_POS_AMP = 0.014;
const BOB_ROLL_AMP = 0.02;
/** Idle breathing when standing still. */
const IDLE_FREQ = 1.6;
const IDLE_AMP = 0.004;
/** Look-sway: the gun lags a touch behind fast turns, then eases back. */
const SWAY_POS = 0.05;
const SWAY_ROT = 0.06;
const SWAY_CLAMP = 0.05;
const SWAY_EASE = 8;
/** Recoil kick on fire (back along +Z + muzzle-up pitch), decays each frame. */
const RECOIL_KICK = 0.55;
const RECOIL_BACK = 0.06;
const RECOIL_PITCH = 0.18;
const RECOIL_DECAY = 9;

/** How fast the current swing offsets chase their phase target (per second).
 *  High enough to keep a ~100ms active window snappy, low enough to smooth the
 *  windup→active→recover keyframe jumps into one continuous motion. */
const SWING_EASE = 26;

/** Per-direction swing keyframes: the WINDUP pose the weapon pulls back to and
 *  the FOLLOW-THROUGH pose the active sweep lands on. Both are OFFSETS from the
 *  melee rest pose (position in camera units, rotation in radians), eye-tuned.
 *  "right" = swing travels right→left across the screen, "left" the mirror,
 *  "overhead" chops top→down, "thrust" stabs straight into the screen. */
const SWING_KEYS: Record<
  SwingDir,
  { wPos: THREE.Vector3; wRot: THREE.Euler; fPos: THREE.Vector3; fRot: THREE.Euler }
> = {
  right: {
    wPos: new THREE.Vector3(0.22, 0.1, 0.08),
    wRot: new THREE.Euler(-0.35, -0.55, -0.85),
    fPos: new THREE.Vector3(-0.36, -0.16, -0.14),
    fRot: new THREE.Euler(0.35, 0.6, 0.95),
  },
  left: {
    wPos: new THREE.Vector3(-0.3, 0.1, 0.08),
    wRot: new THREE.Euler(-0.35, 0.55, 0.85),
    fPos: new THREE.Vector3(0.32, -0.16, -0.14),
    fRot: new THREE.Euler(0.35, -0.6, -0.95),
  },
  overhead: {
    wPos: new THREE.Vector3(0.02, 0.32, 0.16),
    wRot: new THREE.Euler(-1.1, 0, 0.18),
    fPos: new THREE.Vector3(-0.02, -0.36, -0.32),
    fRot: new THREE.Euler(1.2, 0, -0.12),
  },
  thrust: {
    wPos: new THREE.Vector3(0.06, -0.06, 0.18),
    wRot: new THREE.Euler(0.24, 0, 0.06),
    fPos: new THREE.Vector3(-0.02, 0.04, -0.52),
    fRot: new THREE.Euler(-0.14, 0, -0.06),
  },
};

export interface ViewModelUpdate {
  dt: number;
  /** Horizontal player speed (world units/sec). */
  speed: number;
  /** Whether the player is on the ground (no bob while airborne). */
  grounded: boolean;
  /** Aim progress 0 (hip) → 1 (fully ADS). */
  ads: number;
  /** Look yaw/pitch deltas this frame (radians) for sway. */
  lookDX: number;
  lookDY: number;
  /** In-progress melee swing snapshot (null when idle / not melee). Drives the
   *  directional swing animation + on-screen slash trail in melee mode. */
  swing?: MeleeSwingState | null;
}

export class ViewModelSystem {
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  /** Animated wrapper (bob/sway/recoil) — reset and rebuilt every frame. */
  private readonly pivot = new THREE.Group();
  /** ADS-blended rest pose, parent of the normalized model. */
  private readonly fit = new THREE.Group();
  /** Holds the normalization (center + scale + base orient) of the raw GLB. */
  private readonly modelHolder = new THREE.Group();
  /** Barrel-tip anchor (child of `fit`, so it tracks the ADS blend + all pivot
   *  motion). Its world position in this overlay scene equals the world camera's
   *  LOCAL space, so the engine can map it to a world muzzle for tracers. */
  private readonly muzzle = new THREE.Object3D();
  /** Voxel first-person hands gripping the weapon (built once, parented to
   *  `fit`; repositioned between the gun grip and the two-handed melee grip). */
  private hands: THREE.Group | null = null;
  private handRight: THREE.Group | null = null;
  private handLeft: THREE.Group | null = null;
  /** Owned hand resources, freed on dispose (the gun GLB is AssetManager-owned). */
  private readonly handGeometries: THREE.BufferGeometry[] = [];
  private readonly handMaterials: THREE.Material[] = [];
  /** On-screen crescent slash trail flashed during a melee active window. */
  private readonly slashMesh: THREE.Mesh;
  private readonly slashGeo: THREE.RingGeometry;
  private readonly slashMat: THREE.MeshBasicMaterial;

  private mesh: THREE.Object3D | null = null;
  private currentUrl: string | null = null;
  private loadToken = 0;
  private loading = false;

  private bobPhase = 0;
  private idlePhase = 0;
  private swayX = 0;
  private swayY = 0;
  private recoil = 0;

  /** Melee hold + swing state. Current swing offsets chase the phase target so
   *  the keyframed windup/sweep/recover reads as one continuous motion. */
  private meleeMode = false;
  private readonly swingPos = new THREE.Vector3();
  private readonly swingRot = new THREE.Vector3();
  private readonly swingPosTarget = new THREE.Vector3();
  private readonly swingRotTarget = new THREE.Vector3();

  private _visible = false;

  constructor(
    private readonly assets: AssetManager,
    aspect: number,
  ) {
    this.camera = new THREE.PerspectiveCamera(VM_FOV, aspect, VM_NEAR, VM_FAR);
    // Dedicated lighting so the gun reads the same regardless of world time-of-day.
    const hemi = new THREE.HemisphereLight("#ffffff", "#5b6072", 1.1);
    const key = new THREE.DirectionalLight("#ffffff", 1.4);
    key.position.set(0.6, 1, 0.8);
    this.scene.add(hemi, key);
    this.modelHolder.rotation.copy(MODEL_BASE_EULER);
    this.fit.add(this.modelHolder);
    // Muzzle tip a touch past the normalized gun's front (barrel points -Z in
    // fit space). Tuned by eye (headless WebGL can't screenshot the 3D view).
    this.muzzle.position.set(0, -0.02, -0.34);
    this.fit.add(this.muzzle);
    this.buildHands();
    this.pivot.add(this.fit);
    this.scene.add(this.pivot);
    this.pivot.visible = false;

    // Slash trail: a thin crescent flashed across the screen during a melee
    // active window, oriented by the swing direction. Additive so it reads as
    // a light streak over any scene.
    this.slashGeo = new THREE.RingGeometry(0.34, 0.46, 32, 1, 0, Math.PI * 0.8);
    this.slashMat = new THREE.MeshBasicMaterial({
      color: 0xeaf2ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.slashMesh = new THREE.Mesh(this.slashGeo, this.slashMat);
    this.slashMesh.position.set(0, -0.05, -0.85);
    this.slashMesh.visible = false;
    this.scene.add(this.slashMesh);
  }

  /** Build blocky voxel arms/hands gripping the weapon. Parented to `fit` so
   *  they blend with the weapon pose and inherit every pivot motion (bob/sway/
   *  recoil/swing) — i.e. they animate with the weapon. All offsets are
   *  eye-tuned (no WebGL screenshots): nudge them in applyHandLayout if the
   *  hands sit/grip wrong in-app. */
  private buildHands(): void {
    const skin = new THREE.MeshStandardMaterial({
      color: "#c98a5e",
      roughness: 0.95,
      metalness: 0,
    });
    const sleeve = new THREE.MeshStandardMaterial({
      color: "#3b4a2f",
      roughness: 1,
      metalness: 0,
    });
    this.handMaterials.push(skin, sleeve);

    const box = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ): THREE.Mesh => {
      const g = new THREE.BoxGeometry(w, h, d);
      this.handGeometries.push(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      return m;
    };

    const hands = new THREE.Group();

    // Right (trigger/dominant) hand — forearm + fist.
    const right = new THREE.Group();
    right.add(box(0.07, 0.07, 0.18, sleeve, 0, 0, 0.08, 0.55, 0, 0));
    right.add(box(0.08, 0.07, 0.09, skin, 0, -0.03, -0.03, 0.2, 0, 0));
    hands.add(right);

    // Left (support) hand — forearm + fist.
    const left = new THREE.Group();
    left.add(box(0.07, 0.07, 0.18, sleeve, 0, 0, 0.09, 0.75, 0, 0));
    left.add(box(0.08, 0.07, 0.09, skin, 0, -0.02, -0.03, 0.3, 0, 0));
    hands.add(left);

    this.hands = hands;
    this.handRight = right;
    this.handLeft = left;
    this.fit.add(hands);
    this.applyHandLayout();
  }

  /** Position the hands for the current hold: gun grip (trigger hand at the
   *  grip, support hand at the foregrip) or the two-handed melee grip (both
   *  fists stacked on the hilt below the blade, which points up +Y). */
  private applyHandLayout(): void {
    const right = this.handRight;
    const left = this.handLeft;
    if (!right || !left) return;
    if (this.meleeMode) {
      // Stacked two-handed hilt grip: dominant fist on top, support fist below.
      right.position.set(0.025, -0.14, -0.01);
      right.rotation.set(0.35, -0.12, 0.1);
      left.position.set(-0.015, -0.23, 0.015);
      left.rotation.set(0.5, 0.16, -0.12);
    } else {
      right.position.set(0.06, -0.12, -0.02);
      right.rotation.set(0, -0.25, 0.18);
      left.position.set(-0.05, -0.1, -0.2);
      left.rotation.set(0, 0.25, -0.18);
    }
  }

  /** World-space muzzle-tip position of the held gun, expressed in the WORLD
   *  CAMERA's local space (the overlay camera sits at the origin looking -Z, so
   *  overlay scene coords equal world-camera-local coords). Writes into `out`
   *  and returns true when a weapon is held + visible; false otherwise so the
   *  caller can fall back to a camera-relative muzzle. Map to a world point with
   *  `worldCamera.localToWorld(out)`. */
  getMuzzleLocal(out: THREE.Vector3): boolean {
    if (!this._visible || !this.mesh) return false;
    this.muzzle.getWorldPosition(out);
    return true;
  }

  get visible(): boolean {
    return this._visible;
  }
  setVisible(on: boolean): void {
    // Reset transient motion on SHOW so stale recoil/sway/swing (frozen while
    // hidden, since update() early-returns) can't snap in when first-person
    // resumes.
    if (on && !this._visible) {
      this.recoil = 0;
      this.swayX = 0;
      this.swayY = 0;
      this.swingPos.set(0, 0, 0);
      this.swingRot.set(0, 0, 0);
    }
    this._visible = on;
    this.pivot.visible = on && this.mesh !== null;
    if (!on) this.slashMesh.visible = false;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Switch between the gun hold and the two-handed melee hold. Re-normalizes
   *  a loaded model to the melee fit size and swaps the hand grip. Idempotent
   *  and cheap to call every frame. */
  setMeleeMode(on: boolean): void {
    if (on === this.meleeMode) return;
    this.meleeMode = on;
    this.applyHandLayout();
    if (this.mesh) this.normalizeInto(this.mesh);
    if (!on) {
      this.swingPos.set(0, 0, 0);
      this.swingRot.set(0, 0, 0);
      this.slashMesh.visible = false;
    }
  }

  /** Tint of the on-screen slash trail (the weapon's effect color). */
  setSlashColor(hex: number): void {
    this.slashMat.color.setHex(hex);
  }

  /** Recoil kick on fire — call once per shot. Ignored while hidden so recoil
   *  can't accumulate without update()'s decay running (it early-returns when
   *  not visible), which would otherwise snap in on the next first-person show. */
  onFire(): void {
    if (!this._visible) return;
    this.recoil = Math.min(1, this.recoil + RECOIL_KICK);
  }

  /**
   * Swap the held weapon GLB (idempotent — a repeat URL is a no-op). `null`
   * clears to empty hands. Loads async; a swap mid-load is guarded by a token so
   * a stale load can't overwrite a newer weapon.
   */
  setWeaponUrl(url: string | null): void {
    if (url === this.currentUrl) return;
    this.currentUrl = url;
    const token = ++this.loadToken;
    if (url === null) {
      this.clearMesh();
      return;
    }
    this.loading = true;
    void this.assets
      .loadModel(url)
      .then((mesh) => {
        if (token !== this.loadToken) {
          this.assets.release(mesh);
          return;
        }
        this.clearMesh();
        this.normalizeInto(mesh);
        this.modelHolder.rotation.copy(baseEulerFor(url));
        this.modelHolder.add(mesh);
        this.mesh = mesh;
        this.pivot.visible = this._visible;
      })
      .catch(() => {
        /* missing weapon mesh is non-fatal — hands stay empty */
      })
      .finally(() => {
        if (token === this.loadToken) this.loading = false;
      });
  }

  /** Center + scale the raw GLB so its longest axis is the current fit size,
   *  centered at the holder origin (base orientation lives on `modelHolder`).
   *  Resets the mesh transform first so it can safely re-run on a mode switch. */
  private normalizeInto(mesh: THREE.Object3D): void {
    mesh.position.set(0, 0, 0);
    mesh.scale.setScalar(1);
    mesh.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = (this.meleeMode ? MELEE_FIT_SIZE : FIT_SIZE) / maxDim;
    mesh.position.copy(center).multiplyScalar(-scale);
    mesh.scale.setScalar(scale);
  }

  private clearMesh(): void {
    if (this.mesh) {
      this.assets.release(this.mesh);
      this.mesh = null;
    }
    this.pivot.visible = false;
  }

  update(u: ViewModelUpdate): void {
    if (!this._visible || !this.mesh) return;
    const { dt } = u;
    const ads = THREE.MathUtils.clamp(u.ads, 0, 1);

    // 1) Base pose. Guns lerp rest → ADS; melee keeps its guard stance (there
    //    are no sights to aim down).
    if (this.meleeMode) {
      this.fit.position.copy(MELEE_REST_POS);
      this.fit.rotation.copy(MELEE_REST_EULER);
    } else {
      this.fit.position.lerpVectors(REST_POS, ADS_POS, ads);
      this.fit.rotation.set(
        THREE.MathUtils.lerp(REST_EULER.x, ADS_EULER.x, ads),
        THREE.MathUtils.lerp(REST_EULER.y, ADS_EULER.y, ads),
        THREE.MathUtils.lerp(REST_EULER.z, ADS_EULER.z, ads),
      );
    }

    // 1b) Melee swing: chase the current phase's keyframe target, then add the
    //     offsets on top of the guard stance. Windup pulls back opposite the
    //     swing direction, active sweeps to the follow-through, recover eases
    //     home. When idle the offsets decay to zero (handles dodge-cancels).
    const swing = this.meleeMode ? (u.swing ?? null) : null;
    this.swingPosTarget.set(0, 0, 0);
    this.swingRotTarget.set(0, 0, 0);
    if (swing) {
      const key = SWING_KEYS[swing.dir] ?? SWING_KEYS.right;
      const p = THREE.MathUtils.clamp(swing.progress, 0, 1);
      if (swing.phase === "windup") {
        // Ease out into the windup pose (anticipation).
        const t = p * (2 - p);
        this.swingPosTarget.copy(key.wPos).multiplyScalar(t);
        this.swingRotTarget.set(key.wRot.x * t, key.wRot.y * t, key.wRot.z * t);
      } else if (swing.phase === "active") {
        // Fast ease-out sweep from windup to follow-through.
        const t = 1 - Math.pow(1 - p, 3);
        this.swingPosTarget.lerpVectors(key.wPos, key.fPos, t);
        this.swingRotTarget.set(
          THREE.MathUtils.lerp(key.wRot.x, key.fRot.x, t),
          THREE.MathUtils.lerp(key.wRot.y, key.fRot.y, t),
          THREE.MathUtils.lerp(key.wRot.z, key.fRot.z, t),
        );
      } else {
        // Recover: smooth-step from follow-through back to rest.
        const t = p * p * (3 - 2 * p);
        this.swingPosTarget.copy(key.fPos).multiplyScalar(1 - t);
        this.swingRotTarget.set(
          key.fRot.x * (1 - t),
          key.fRot.y * (1 - t),
          key.fRot.z * (1 - t),
        );
      }
    }
    const ks = 1 - Math.exp(-dt * SWING_EASE);
    this.swingPos.lerp(this.swingPosTarget, ks);
    this.swingRot.lerp(this.swingRotTarget, ks);
    if (this.meleeMode) {
      this.fit.position.add(this.swingPos);
      this.fit.rotation.x += this.swingRot.x;
      this.fit.rotation.y += this.swingRot.y;
      this.fit.rotation.z += this.swingRot.z;
    }

    // 1c) Slash trail: flash the crescent during the active window, oriented
    //     and swept along the swing direction so the attack reads on screen.
    this.updateSlash(swing);

    // Motion overlays are suppressed while aiming (steady sights).
    const motion = 1 - ads * 0.85;

    // 2) View-bob (grounded movement) or idle breathing.
    const moving = u.grounded && u.speed > 0.4;
    let bobX = 0;
    let bobY = 0;
    let roll = 0;
    if (moving) {
      this.bobPhase += dt * BOB_FREQ * THREE.MathUtils.clamp(u.speed / 4, 0.5, 1.6);
      const amp = BOB_POS_AMP * THREE.MathUtils.clamp(u.speed / 4, 0.5, 1.4);
      bobX = Math.cos(this.bobPhase) * amp;
      bobY = -Math.abs(Math.sin(this.bobPhase)) * amp;
      roll = Math.cos(this.bobPhase) * BOB_ROLL_AMP;
    } else {
      this.idlePhase += dt * IDLE_FREQ;
      bobY = Math.sin(this.idlePhase) * IDLE_AMP;
    }

    // 3) Look-sway: ease toward clamped look delta, applied as inverse lag.
    const tgtX = THREE.MathUtils.clamp(-u.lookDX, -SWAY_CLAMP, SWAY_CLAMP);
    const tgtY = THREE.MathUtils.clamp(u.lookDY, -SWAY_CLAMP, SWAY_CLAMP);
    const k = 1 - Math.exp(-dt * SWAY_EASE);
    this.swayX += (tgtX - this.swayX) * k;
    this.swayY += (tgtY - this.swayY) * k;

    // 4) Recoil decay.
    this.recoil = Math.max(0, this.recoil - dt * RECOIL_DECAY);

    // Compose onto the animated pivot (on top of the ADS-blended fit pose).
    this.pivot.position.set(
      (bobX + this.swayX * SWAY_POS) * motion,
      (bobY + this.swayY * SWAY_POS) * motion,
      this.recoil * RECOIL_BACK,
    );
    this.pivot.rotation.set(
      (this.swayY * SWAY_ROT) * motion - this.recoil * RECOIL_PITCH,
      (-this.swayX * SWAY_ROT) * motion,
      roll * motion,
    );
  }

  /** Orient + fade the on-screen crescent for the current swing frame. Visible
   *  ONLY during the active window; every branch that doesn't show it hides it,
   *  so a stale trail can never linger (update() early-returns while hidden but
   *  setVisible(false) also force-hides the mesh). */
  private updateSlash(swing: MeleeSwingState | null): void {
    if (!swing || swing.phase !== "active") {
      this.slashMesh.visible = false;
      return;
    }
    const p = THREE.MathUtils.clamp(swing.progress, 0, 1);
    this.slashMesh.visible = true;
    this.slashMat.opacity = 0.85 * (1 - p * 0.75);
    this.slashMesh.scale.set(1, 1, 1);
    switch (swing.dir) {
      case "left":
        // Mirror of "right": arc flipped, roll runs the opposite way.
        this.slashMesh.scale.x = -1;
        this.slashMesh.rotation.set(0.2, 0, -(1.9 - p * 3.2));
        break;
      case "overhead":
        // Taller arc falling from the top of the screen.
        this.slashMesh.scale.y = 1.25;
        this.slashMesh.rotation.set(0, 0, 0.4 - p * 2.6);
        break;
      case "thrust":
        // Forward stab: a ring that punches outward from the center.
        this.slashMesh.scale.setScalar(0.45 + p * 0.9);
        this.slashMesh.rotation.set(0, 0, p * 1.2);
        this.slashMat.opacity = 0.8 * (1 - p);
        break;
      case "right":
      default:
        this.slashMesh.rotation.set(0.2, 0, 1.9 - p * 3.2);
        break;
    }
  }

  /** Overlay pass: draw the viewmodel on top of the world with depth cleared. */
  render(renderer: THREE.WebGLRenderer): void {
    if (!this._visible || !this.mesh) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.loadToken++;
    this.clearMesh();
    // Free the owned voxel-hand + slash resources (the gun GLB clone is
    // AssetManager-owned and already released by clearMesh()).
    for (const g of this.handGeometries) g.dispose();
    for (const m of this.handMaterials) m.dispose();
    this.slashGeo.dispose();
    this.slashMat.dispose();
    this.scene.traverse((obj) => {
      const light = obj as Partial<THREE.Light> & { dispose?: () => void };
      if ((obj as THREE.Light).isLight) light.dispose?.();
    });
    this.scene.clear();
  }
}
