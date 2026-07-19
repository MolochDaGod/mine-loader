/**
 * Gun combat SSOT — seeker bombs + charged barrel beams.
 *
 * Mesh: projectilebomb.glb (smaller clones from the barrel).
 * Seeker: stronger homing than flat spline bolts, low damage, high push.
 * Beam: 1s charge orb grows on muzzle, then fires a colored energy beam.
 */

/** Homing strength (1/s toward target velocity direction). Flat bolts use ~0. */
export const SEEKER_HOMING = 9.5;
/** Flat bolt / arrow “spline” steer strength for comparison. */
export const SPLINE_HOMING = 2.2;
/** Seeker launch speed (world units / s). */
export const SEEKER_SPEED = 28;
/** Seeker direct hit damage (low). */
export const SEEKER_DMG = 4;
/** Seeker knockback impulse (world units / s) — large push unless blocked. */
export const SEEKER_PUSH = 22;
/** Seeker lifetime (s). */
export const SEEKER_LIFE = 3.2;
/** Uniform scale of seeker bomb mesh (projectilebomb is large authored). */
export const SEEKER_MESH_SCALE = 0.045;
/** Seconds of full charge before a beam can fire. */
export const BEAM_CHARGE_DUR = 1.0;
/** Beam max travel length (world units). */
export const BEAM_RANGE = 42;
/** Beam cylinder radius at full charge. */
export const BEAM_RADIUS = 0.42;
/** Beam damage along path (still modest; push is the gun fantasy). */
export const BEAM_DMG = 10;
/** Beam knockback. */
export const BEAM_PUSH = 14;
/** Beam visual lifetime after fire (s). */
export const BEAM_FLASH = 0.22;
/** Gun fire cooldown for seeker taps (s). */
export const GUN_SEEKER_CD = 0.38;
/** Charge orb starts at this radius, grows to BEAM_RADIUS. */
export const CHARGE_ORB_MIN = 0.04;

/** Explorer / grudge character beam palette (role or class id → color). */
export const BEAM_COLORS: Record<string, number> = {
  explorer: 0x44e0ff,
  hero: 0x6ad0ff,
  ranger: 0x7dff6a,
  mage: 0xc06aff,
  warrior: 0xff7a4a,
  tank: 0x5a8cff,
  support: 0xffe066,
  default: 0x66ddff,
};

export function beamColorForCharacter(opts: {
  classId?: string | null;
  raceId?: string | null;
  role?: string | null;
}): number {
  const keys = [opts.classId, opts.raceId, opts.role, "explorer"]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
  for (const k of keys) {
    if (BEAM_COLORS[k] != null) return BEAM_COLORS[k];
    for (const [id, col] of Object.entries(BEAM_COLORS)) {
      if (k.includes(id)) return col;
    }
  }
  return BEAM_COLORS.default;
}

/**
 * Steer velocity toward a target position (stronger seeker vs soft spline).
 * Returns new velocity components (does not mutate inputs).
 */
export function seekVelocity(
  px: number,
  py: number,
  pz: number,
  vx: number,
  vy: number,
  vz: number,
  tx: number,
  ty: number,
  tz: number,
  dt: number,
  homing: number,
  maxSpeed: number,
): { vx: number; vy: number; vz: number } {
  const dx = tx - px;
  const dy = ty - py;
  const dz = tz - pz;
  const len = Math.hypot(dx, dy, dz) || 1;
  const wantX = (dx / len) * maxSpeed;
  const wantY = (dy / len) * maxSpeed;
  const wantZ = (dz / len) * maxSpeed;
  const k = 1 - Math.exp(-homing * dt);
  let nvx = vx + (wantX - vx) * k;
  let nvy = vy + (wantY - vy) * k;
  let nvz = vz + (wantZ - vz) * k;
  const sp = Math.hypot(nvx, nvy, nvz) || 1;
  if (sp > maxSpeed) {
    const s = maxSpeed / sp;
    nvx *= s;
    nvy *= s;
    nvz *= s;
  }
  return { vx: nvx, vy: nvy, vz: nvz };
}

/** Charge progress 0..1 for a hold duration. */
export function chargeProgress(heldS: number, dur = BEAM_CHARGE_DUR): number {
  if (dur <= 0) return 1;
  return Math.max(0, Math.min(1, heldS / dur));
}

/** Orb visual radius while charging. */
export function chargeOrbRadius(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return CHARGE_ORB_MIN + (BEAM_RADIUS - CHARGE_ORB_MIN) * t;
}

/** True when a push should be suppressed (blocked / invuln). */
export function isPushBlocked(opts: {
  targetBlocking?: boolean;
  targetIFrames?: boolean;
  bossSlamWindup?: boolean;
}): boolean {
  return !!(opts.targetBlocking || opts.targetIFrames || opts.bossSlamWindup);
}

/** Extra jump height in meters requested for locomotion polish. */
export const EXTRA_JUMP_HEIGHT_M = 0.5;

/**
 * Solve launch velocity for desired apex height under constant gravity.
 * h = v² / (2g) → v = sqrt(2 g h)
 */
export function jumpPowerForHeight(heightM: number, gravity: number): number {
  const g = Math.max(0.01, gravity);
  const h = Math.max(0.05, heightM);
  return Math.sqrt(2 * g * h);
}

/** Raise existing jump power so apex gains `extraHeightM` meters. */
export function boostJumpPower(
  currentPower: number,
  gravity: number,
  extraHeightM = EXTRA_JUMP_HEIGHT_M,
): number {
  const h0 = (currentPower * currentPower) / (2 * Math.max(0.01, gravity));
  return jumpPowerForHeight(h0 + extraHeightM, gravity);
}

/** World drops magnet into inventory within this Chebyshev-ish sphere radius. */
export const BLOCK_ITEM_ABSORB_RANGE = 4;

/** Double-jump: air jumps granted on landing (1 mid-air press). */
export const MAX_AIR_JUMPS = 1;

/** Mid-air jump allowed while air-jump charges remain. */
export function canAirJump(airJumpsLeft: number, onGround: boolean): boolean {
  return !onGround && airJumpsLeft > 0;
}

/** @deprecated use canAirJump — kept for call-site clarity in tests */
export function canDoubleJump(airJumpsLeft: number, onGround: boolean): boolean {
  return canAirJump(airJumpsLeft, onGround);
}
