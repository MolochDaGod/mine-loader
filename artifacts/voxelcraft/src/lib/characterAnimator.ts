import * as THREE from "three";
import { resolveClipName, clipCandidates } from "./animRetarget";
import {
  isCombatOneShotNoClampEnd,
  reGroundAfterAnimSample,
} from "./animGrounding";

/* =====================================================
   CHARACTER ANIMATOR
   A small crossfade state machine wrapped around a THREE.AnimationMixer.
   Owns one looping "base" action (locomotion: Idle/Walk/Run/SwordIdle...) and
   can overlay a clamped one-shot action (Attack/Hit/Death/Cast) that fades back
   to the base when it finishes. Built for the rigged "box" humanoid GLB whose
   clips were baked in modelLibrary's animated-character pipeline.

   Clip lookup goes through animRetarget aliases so explorer, box_hero, and
   Grudge Bip001 packs share one animation library (retarget-friendly names).

   Grounding: after base/one-shot, optional holder re-grounds feet so weapon
   skill packs never leave the character floating (grudge-character-correctness).
===================================================== */
export class CharacterAnimator {
  readonly mixer: THREE.AnimationMixer;
  private actions: Record<string, THREE.AnimationAction>;
  private base: THREE.AnimationAction | null = null;
  private baseName = "";
  private oneShot: THREE.AnimationAction | null = null;
  private onOneShotEnd: (() => void) | null = null;
  // when true, the current one-shot keeps its clamped final pose after finishing
  // (Death) instead of fading the base back in — cleared by forceBase()
  private oneShotHold = false;
  private frozen = false;
  /** Holder group for feet re-ground after combat one-shots */
  private groundHolder: THREE.Object3D | null = null;
  private groundY = 0;

  constructor(
    mixer: THREE.AnimationMixer,
    actions: Record<string, THREE.AnimationAction>,
    opts?: { groundHolder?: THREE.Object3D | null; groundY?: number },
  ) {
    this.mixer = mixer;
    this.actions = actions;
    this.groundHolder = opts?.groundHolder ?? null;
    this.groundY = opts?.groundY ?? 0;
    this.mixer.addEventListener("finished", this.handleFinished);
  }

  /** Bind the scene holder so skill/attack clips re-ground feet when they end. */
  setGroundHolder(holder: THREE.Object3D | null, groundY = 0): void {
    this.groundHolder = holder;
    this.groundY = groundY;
  }

  private reGround(): void {
    if (!this.groundHolder) return;
    reGroundAfterAnimSample(this.groundHolder, this.groundY);
  }

  has(name: string): boolean {
    if (this.actions[name]) return true;
    return resolveClipName(this.actions, name) != null;
  }

  /** Pick the first clip that exists from an ordered candidate list (+ aliases). */
  private resolve(names: string[]): string | null {
    return resolveClipName(this.actions, names);
  }

  /** Expose alias expansion for debug / retarget audits. */
  static candidatesFor(name: string): string[] {
    return clipCandidates(name);
  }

  /** Crossfade the looping base (locomotion) state. Accepts a single name or an
   *  ordered list of fallbacks (e.g. ["SwordRun","Run"]). Always alias-resolves
   *  so renamed clips still play (Idle→idle→Bip001_Idle). */
  setBase(name: string | string[], fade = 0.25): void {
    const resolved =
      typeof name === "string"
        ? this.resolve([name])
        : this.resolve(name);
    if (!resolved || resolved === this.baseName) return;
    const next = this.actions[resolved];
    const prev = this.base;
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    // Only crossfade visibly when no one-shot is masking the base right now.
    if (this.oneShot) {
      next.setEffectiveWeight(0);
    } else if (prev) {
      prev.crossFadeTo(next, fade, false);
    } else {
      next.fadeIn(fade);
    }
    this.base = next;
    this.baseName = resolved;
    // Do NOT re-ground on every loco swap (walk/run feet bob is intentional).
  }

  /** Play a clamped one-shot overlay (attack/hit/cast/death). Fades the base out,
   *  fades it back in when the clip finishes (unless `hold` keeps the last pose). */
  playOnce(
    name: string | string[],
    opts: {
      fade?: number;
      timeScale?: number;
      /** stretch the clip to play over this many seconds (overrides timeScale) */
      fit?: number;
      hold?: boolean;
      onEnd?: () => void;
      /** skip feet re-ground (rare) */
      skipReground?: boolean;
    } = {},
  ): void {
    // Always alias-resolve (single string used to skip aliases → silent T-pose)
    const resolved =
      typeof name === "string" ? this.resolve([name]) : this.resolve(name);
    if (!resolved) {
      opts.onEnd?.();
      return;
    }
    const { fade = 0.12, timeScale = 1, fit, hold = false, onEnd, skipReground } =
      opts;
    const a = this.actions[resolved];
    const ts = fit && fit > 0 ? a.getClip().duration / fit : timeScale;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    // GreatSword / 2H / Headbutt end in deep poses — do NOT clamp last frame
    // or we freeze "looking at ground / sword through terrain" until idle wins.
    a.clampWhenFinished = hold
      ? true
      : !isCombatOneShotNoClampEnd(resolved);
    a.setEffectiveTimeScale(ts);
    a.setEffectiveWeight(1);
    a.enabled = true;
    a.fadeIn(fade);
    a.play();
    if (this.base) this.base.fadeOut(fade);
    this.oneShot = a;
    this.oneShotHold = hold;
    this.onOneShotEnd = () => {
      onEnd?.();
    };
    // Immediate sample + feet fix (start of swing, not end pose)
    this.mixer.update(1 / 60);
    if (!skipReground) this.reGround();
  }

  /**
   * Recover upright idle after a combat one-shot.
   * Order matters: kill end pose → sample Idle → THEN re-ground feet.
   * (Re-grounding while still in GreatSword end frame uses a bent AABB and
   * shoves the body through / above terrain.)
   */
  private recoverFromOneShot(
    finished: THREE.AnimationAction | null,
    hold: boolean,
    skipReground: boolean,
  ): void {
    if (hold) return;
    // Fully stop attack so last keyframe (look-down) has zero weight
    if (finished) {
      finished.fadeOut(0.08);
      finished.setEffectiveWeight(0);
      finished.stop();
      finished.enabled = false;
    }
    if (this.base) {
      this.base.enabled = true;
      this.base.setEffectiveWeight(1);
      this.base.setEffectiveTimeScale(1);
      this.base.fadeIn(0.12);
      this.base.play();
    }
    // Sample idle standing pose, then feet on local ground
    this.mixer.update(0);
    if (!skipReground) this.reGround();
  }

  private handleFinished = (e: { action: THREE.AnimationAction }) => {
    if (e.action !== this.oneShot) return;
    const cb = this.onOneShotEnd;
    const finished = this.oneShot;
    const hold = this.oneShotHold;
    this.oneShot = null;
    this.onOneShotEnd = null;
    this.oneShotHold = false;
    // hold (Death): leave the clamped final pose until forceBase()
    if (!hold) {
      this.recoverFromOneShot(finished, false, false);
    }
    cb?.();
  };

  /** True while a one-shot overlay is still playing. */
  get busy(): boolean {
    return this.oneShot !== null;
  }

  /** Scale the looping base clip's playback rate (used to match locomotion
   *  playback to real ground speed so feet don't skate). No-op while a one-shot
   *  is masking the base, and reset to 1 whenever setBase swaps clips. */
  setBaseTimeScale(ts: number): void {
    if (this.base && !this.oneShot) this.base.setEffectiveTimeScale(ts);
  }

  /** Hard-reset to a looping base, clearing any one-shot/clamp/freeze. Used on
   *  enter/exit Play so a clamped Death pose returns cleanly to standing. */
  forceBase(name: string | string[], fade = 0.15): void {
    this.oneShot = null;
    this.onOneShotEnd = null;
    this.oneShotHold = false;
    this.frozen = false;
    const resolved =
      typeof name === "string" ? this.resolve([name]) : this.resolve(name);
    if (!resolved) return;
    const next = this.actions[resolved];
    for (const k in this.actions) {
      if (this.actions[k] !== next) this.actions[k].fadeOut(fade);
    }
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(1);
    next.fadeIn(fade);
    next.play();
    this.base = next;
    this.baseName = resolved;
    this.mixer.update(0);
    this.reGround();
  }

  /** Freeze on the current pose (used when a foe dies after its Death clip). */
  freeze(): void {
    this.frozen = true;
  }

  update(dt: number): void {
    if (this.frozen) return;
    this.mixer.update(dt);
    this.reGround();
  }

  dispose(): void {
    this.mixer.removeEventListener("finished", this.handleFinished);
    this.mixer.stopAllAction();
  }
}
