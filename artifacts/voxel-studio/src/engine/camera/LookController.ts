import * as THREE from "three";

// ---------------------------------------------------------------------------
// LookController — a small, framework-free mouse-look helper that owns pointer
// lock and a yaw/pitch pair. Shared by the first- and third-person rigs so that
// toggling between them keeps the player's facing continuous (unlike binding a
// PointerLockControls instance to one camera). It never positions the camera
// itself; rigs read `yaw`/`pitch` and decide how to frame the shot.
// ---------------------------------------------------------------------------

const SENS = 0.002;
// Favor eye-level framing: ~72° up/down instead of nearly-vertical, so the look
// stays comfortable and never flips past straight up/down.
const PITCH_LIMIT = Math.PI / 2.5;
// The recoil kick is a transient VISUAL offset layered on top of the (already
// clamped) aim pitch. It is allowed to push the view a little past PITCH_LIMIT —
// up to near-vertical — so a shot fired while looking steeply up/down still
// shows its kick instead of being silently swallowed by the input clamp.
const PITCH_RECOIL_LIMIT = (Math.PI / 2) * 0.98;
/** How fast recoil offsets recover toward zero (per second, exponential).
 *  Snappy so the view returns to the crosshair quickly after each shot
 *  (reinforces "you shoot where you aim" rather than a drifting camera). */
const RECOIL_RECOVER = 11;
// Clamp absurd per-event mouse deltas. Pointer lock can emit a huge `movement*`
// spike on (re)acquire, alt-tab/refocus, or an OS pointer warp; those land in the
// thousands and "blast" the view to an extreme in a single frame. The cap is set
// well above a normal fast flick (a few hundred px) so only the pathological
// spikes are clipped — everyday looking is untouched.
const MAX_MOVE_DELTA = 300;

export class LookController {
  yaw = 0;
  pitch = 0;
  locked = false;
  onChange: (() => void) | null = null;

  // --- FPS tuning (driven by the engine from the settings menu) ---
  /** User sensitivity multiplier (1 = default). */
  sensScale = 1;
  /** Sensitivity multiplier applied while aiming down sights. */
  adsSensMul = 0.6;
  /** Live ADS zoom ratio (current FOV / base FOV), pushed by the engine each
   *  first-person frame. <1 while zoomed in. Folded into aiming sensitivity so
   *  the on-screen aim speed stays consistent as the scope zooms (a high-zoom
   *  scope slows the look proportionally — "shoot where you aim"). 1 = no zoom. */
  aimZoomRatio = 1;
  /** Invert vertical look. */
  invertY = false;
  /** Whether the player is currently aiming (affects effective sensitivity). */
  aiming = false;

  // Transient weapon-recoil offsets, folded into the look orientation and
  // recovered smoothly each frame.
  private recoilP = 0;
  private recoilY = 0;
  // Active recovery rate (exponential decay constant per second). Set per shot
  // from the firing weapon so a heavy gun settles slower than a light one;
  // resets to the default whenever a weapon omits its own value.
  private recoilRecover = RECOIL_RECOVER;

  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    document.addEventListener("mousemove", this.onMouseMove);
  }

  /** Kick the view (pitch up + horizontal jitter) when a shot is fired. The
   *  optional `recover` sets the recovery rate for this and subsequent kicks
   *  until changed; omit to fall back to the engine default (so switching to a
   *  weapon without a custom rate resets cleanly). */
  addRecoil(pitch: number, yaw: number, recover?: number) {
    this.recoilP += pitch;
    this.recoilY += yaw;
    this.recoilRecover = recover ?? RECOIL_RECOVER;
  }

  /** Set the active recoil recovery rate (e.g. on a weapon switch, before any
   *  new shot). Omit to fall back to the engine default. */
  setRecoilRecover(recover?: number) {
    this.recoilRecover = recover ?? RECOIL_RECOVER;
  }

  /** Recover recoil offsets toward zero. Call once per frame. */
  updateRecoil(dt: number) {
    const decay = Math.exp(-dt * this.recoilRecover);
    this.recoilP *= decay;
    this.recoilY *= decay;
    if (Math.abs(this.recoilP) < 1e-4) this.recoilP = 0;
    if (Math.abs(this.recoilY) < 1e-4) this.recoilY = 0;
  }

  lock() {
    this.el.requestPointerLock?.();
  }

  unlock() {
    if (document.pointerLockElement === this.el) document.exitPointerLock();
  }

  /** Ease the look toward a world-space direction (hard lock-on steering).
   *  Blends rather than snaps, so the player's own mouse input still layers on
   *  top — the camera "magnetizes" to the target instead of being seized.
   *  `rate` is the exponential approach speed per second. */
  steerTowards(dir: THREE.Vector3, dt: number, rate = 7) {
    const len = dir.length();
    if (len < 1e-5) return;
    const targetYaw = Math.atan2(-dir.x, -dir.z);
    const targetPitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(dir.y / len, -1, 1)),
      -PITCH_LIMIT,
      PITCH_LIMIT,
    );
    const k = 1 - Math.exp(-dt * rate);
    // Shortest-path yaw wrap so locking across the ±π seam doesn't spin.
    let dy = targetYaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * k;
    this.pitch += (targetPitch - this.pitch) * k;
  }

  /** Seed yaw/pitch from an existing orientation so a switch is seamless. */
  setFromQuaternion(q: THREE.Quaternion) {
    const e = new THREE.Euler().setFromQuaternion(q, "YXZ");
    this.yaw = e.y;
    this.pitch = THREE.MathUtils.clamp(e.x, -PITCH_LIMIT, PITCH_LIMIT);
  }

  /** Orientation as a quaternion (first-person look direction), recoil folded in.
   *  The base pitch is already clamped to PITCH_LIMIT on input; recoil is added
   *  here against the wider PITCH_RECOIL_LIMIT so the kick survives even when the
   *  player is aiming near straight up/down (the old shared clamp swallowed it). */
  quaternion(out = new THREE.Quaternion()): THREE.Quaternion {
    const pitch = THREE.MathUtils.clamp(
      this.pitch + this.recoilP,
      -PITCH_RECOIL_LIMIT,
      PITCH_RECOIL_LIMIT,
    );
    return out.setFromEuler(new THREE.Euler(pitch, this.yaw + this.recoilY, 0, "YXZ"));
  }

  private onPointerLockChange = () => {
    this.locked = document.pointerLockElement === this.el;
    this.onChange?.();
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked) return;
    const sens =
      SENS * this.sensScale * (this.aiming ? this.adsSensMul * this.aimZoomRatio : 1);
    const mx = THREE.MathUtils.clamp(e.movementX, -MAX_MOVE_DELTA, MAX_MOVE_DELTA);
    const my = THREE.MathUtils.clamp(e.movementY, -MAX_MOVE_DELTA, MAX_MOVE_DELTA);
    this.yaw -= mx * sens;
    const dy = my * sens * (this.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -PITCH_LIMIT, PITCH_LIMIT);
  };

  dispose() {
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    document.removeEventListener("mousemove", this.onMouseMove);
  }
}
