// ---------------------------------------------------------------------------
// Melee system — a framework-free combo/stamina/dodge state machine.
// ---------------------------------------------------------------------------
// EpicFight-INSPIRED (not a port): a melee swing runs through windup → active →
// recover phases; pressing attack again during a swing buffers the next combo
// step so chains flow. Each swing costs stamina (which regenerates), and a dodge
// also spends stamina. This module owns ONLY the timing/combo/stamina logic and
// emits a serializable strike event when the active (damage) window opens — it
// has NO dependency on THREE, the Engine, or the CombatSystem, so the Engine can
// own all the world/physics side-effects (arc hit test, dodge dash, i-frames,
// playing the attack clip). Everything is bounded/capped so malformed weapon
// data can't run the FSM away.
// ---------------------------------------------------------------------------

import type { SwingDir } from "@workspace/arsenal";

export type { SwingDir };

/** One step in a weapon's combo chain. Timings are in milliseconds. */
export interface MeleeMove {
  /** Anticipation before the hit window opens. */
  windupMs: number;
  /** The live hit window — the arc is dangerous for this long. */
  activeMs: number;
  /** Recovery after the hit window before the swing can chain/return to idle. */
  recoverMs: number;
  /** Damage multiplier applied to the weapon's base melee damage. */
  damageMul: number;
  /** Optional reach extension for lunges/thrusts (multiplies profile reach). */
  reachMul?: number;
  /** Optional arc widening for spins/sweeps (multiplies profile arc). */
  arcMul?: number;
  /** Optional explicit swing direction (see defaultSwingDir for the fallback). */
  dir?: SwingDir;
}

/** A weapon's full melee profile (shape of every melee WeaponDef.melee). */
export interface MeleeProfile {
  /** Base reach of the swing in voxels. */
  reach: number;
  /** Base half-angle of the swing cone, in degrees. */
  arcDeg: number;
  /** Knockback impulse applied to struck simple targets. */
  knockback: number;
  /** Stamina spent per swing. */
  staminaCost: number;
  /** Ordered combo chain (cycled if pressed past the end). */
  combo: MeleeMove[];
  /** How long (ms) a buffered input stays valid to chain the next step. */
  comboWindowMs: number;
}

export type MeleePhase = "idle" | "windup" | "active" | "recover";

/** Emitted on the frame a swing's active window opens — the Engine turns this
 *  into a world-space arc hit test + swing VFX. */
export interface MeleeStrikeEvent {
  comboIndex: number;
  /** Resolved reach in voxels (profile.reach * move.reachMul). */
  reach: number;
  /** Resolved half-angle in radians (profile.arcDeg * move.arcMul). */
  arcRad: number;
  damageMul: number;
  knockback: number;
  /** True for the last (finisher) step of the chain. */
  finisher: boolean;
  /** Swing direction of this step — orients the world slash trail. */
  dir: SwingDir;
}

/** Direction fallback when a combo step doesn't annotate one: steps alternate
 *  right/left (starting right), and the FINISHER of a multi-step chain is an
 *  overhead chop — the classic slash-slash-chop rhythm. */
export function defaultSwingDir(index: number, comboLength: number): SwingDir {
  if (comboLength > 1 && index === comboLength - 1) return "overhead";
  return index % 2 === 0 ? "right" : "left";
}

/** Per-frame snapshot of the in-progress swing for the first-person viewmodel:
 *  which phase we're in, how far through it (0..1), and the swing direction. */
export interface MeleeSwingState {
  phase: Exclude<MeleePhase, "idle">;
  /** Progress through the current phase, 0..1 (clamped). */
  progress: number;
  dir: SwingDir;
  comboIndex: number;
}

export const MELEE_MAX_STAMINA = 100;
const STAMINA_REGEN_PER_S = 30;
const DODGE_COST = 35;
const DEG2RAD = Math.PI / 180;

/** Drives one melee weapon at a time. Call setProfile() on weapon switch, feed
 *  requestAttack()/requestDodge() from input, and update(dtMs) once per frame. */
export class MeleeSystem {
  private profile: MeleeProfile | null = null;
  private phase: MeleePhase = "idle";
  private timer = 0; // ms elapsed in the current phase
  private comboIndex = -1;
  private queued = false; // a buffered next-attack input
  private struck = false; // strike already emitted for the active move
  private stamina = MELEE_MAX_STAMINA;

  /** Swap the active weapon's melee profile (null = a ranged weapon). Resets the
   *  swing FSM but preserves the stamina pool. */
  setProfile(profile: MeleeProfile | null): void {
    if (profile === this.profile) return;
    this.profile = profile;
    this.phase = "idle";
    this.timer = 0;
    this.comboIndex = -1;
    this.queued = false;
    this.struck = false;
  }

  /** Whether the active weapon is a melee weapon. */
  get isMelee(): boolean {
    return this.profile !== null;
  }
  get currentPhase(): MeleePhase {
    return this.phase;
  }
  /** True while a swing is in progress (windup/active/recover). */
  get attacking(): boolean {
    return this.phase !== "idle";
  }
  /** Stamina as a 0..1 fraction (for the HUD). */
  get stamina01(): number {
    return this.stamina / MELEE_MAX_STAMINA;
  }

  /** Snapshot of the in-progress swing for the first-person viewmodel animation
   *  (null when idle or no melee weapon). Progress is clamped 0..1 so malformed
   *  zero-duration phases can't emit NaN/overshoot. */
  swingState(): MeleeSwingState | null {
    const p = this.profile;
    if (!p || this.phase === "idle") return null;
    const move = p.combo[this.comboIndex];
    if (!move) return null;
    const durMs =
      this.phase === "windup"
        ? move.windupMs
        : this.phase === "active"
          ? move.activeMs
          : move.recoverMs;
    const progress = durMs > 0 ? Math.min(1, Math.max(0, this.timer / durMs)) : 1;
    return {
      phase: this.phase,
      progress,
      dir: move.dir ?? defaultSwingDir(this.comboIndex, p.combo.length),
      comboIndex: this.comboIndex,
    };
  }

  /** Attack input. Starts a swing when idle, or buffers the next combo step.
   *  Returns true when accepted (started or buffered). */
  requestAttack(): boolean {
    if (!this.profile) return false;
    if (this.phase === "idle") return this.startMove(0);
    if (this.phase === "recover") return this.startMove(this.comboIndex + 1);
    // mid-windup/active: buffer the chain.
    this.queued = true;
    return true;
  }

  /** Dodge input. Spends stamina and cancels any in-progress swing. Returns true
   *  when allowed (the Engine then applies the dash + i-frames). */
  requestDodge(): boolean {
    if (this.stamina < DODGE_COST) return false;
    this.stamina -= DODGE_COST;
    if (this.phase !== "idle") {
      this.phase = "idle";
      this.timer = 0;
      this.struck = false;
      this.queued = false;
      this.comboIndex = -1;
    }
    return true;
  }

  private startMove(index: number): boolean {
    const p = this.profile;
    if (!p || p.combo.length === 0) return false;
    if (this.stamina < p.staminaCost) return false;
    this.stamina -= p.staminaCost;
    this.comboIndex = ((index % p.combo.length) + p.combo.length) % p.combo.length;
    this.phase = "windup";
    this.timer = 0;
    this.struck = false;
    this.queued = false;
    return true;
  }

  /** Advance the FSM by dtMs. Returns a strike event on the frame the active
   *  window opens, else null. Stamina regenerates every frame regardless. */
  update(dtMs: number): MeleeStrikeEvent | null {
    this.stamina = Math.min(
      MELEE_MAX_STAMINA,
      this.stamina + (STAMINA_REGEN_PER_S * dtMs) / 1000,
    );
    const p = this.profile;
    if (!p || this.phase === "idle") return null;

    const move = p.combo[this.comboIndex];
    this.timer += dtMs;
    let event: MeleeStrikeEvent | null = null;

    if (this.phase === "windup") {
      if (this.timer >= move.windupMs) {
        this.phase = "active";
        this.timer = 0;
      }
    }
    if (this.phase === "active") {
      if (!this.struck) {
        this.struck = true;
        event = {
          comboIndex: this.comboIndex,
          reach: p.reach * (move.reachMul ?? 1),
          arcRad: p.arcDeg * (move.arcMul ?? 1) * DEG2RAD,
          damageMul: move.damageMul,
          knockback: p.knockback,
          finisher: this.comboIndex === p.combo.length - 1,
          dir: move.dir ?? defaultSwingDir(this.comboIndex, p.combo.length),
        };
      }
      if (this.timer >= move.activeMs) {
        this.phase = "recover";
        this.timer = 0;
      }
    } else if (this.phase === "recover") {
      if (this.timer >= move.recoverMs) {
        if (this.queued && this.startMove(this.comboIndex + 1)) {
          // chained into the next step
        } else {
          this.phase = "idle";
          this.timer = 0;
          this.comboIndex = -1;
        }
      }
    }
    return event;
  }
}
