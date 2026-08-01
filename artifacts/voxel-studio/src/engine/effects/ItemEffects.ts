import * as THREE from "three";
import type { EffectEvent, EffectTrigger } from "@workspace/items";
import { triggersForEvent } from "@workspace/items";
import type { EffectOptions, EffectsSystem } from "./EffectsSystem";

// ---------------------------------------------------------------------------
// ItemEffects — the bounded trigger processor.
// ---------------------------------------------------------------------------
// This is the single layer that maps an item/weapon/tool's declared
// EffectTriggers (data, from @workspace/items) onto EffectsSystem.spawn() calls.
// Combat, tools, and item-use all funnel through `fire()` instead of naming
// effects inline — so effect choice is DATA, not hardcoded per-weapon branches.
//
// It is deliberately tiny and engine-free of the orchestrator: it wraps ONE
// EffectsSystem and never imports Engine. The Engine constructs a single
// instance at the composition root and injects it where effects are spawned.
// ---------------------------------------------------------------------------

/** Hard cap on triggers processed per event, so a malformed/oversized trigger
 *  list can't spawn an unbounded burst of effects in one call. */
export const MAX_TRIGGERS_PER_EVENT = 8;

/** Runtime placement/styling for a fired trigger. Each trigger may override the
 *  color/scale/count; anything the trigger omits falls back to this context,
 *  then to the effect's own default. */
export interface TriggerContext {
  position?: THREE.Vector3;
  from?: THREE.Vector3;
  to?: THREE.Vector3;
  /** Fallback color when a trigger declares none. */
  color?: number;
  /** Fallback scale when a trigger declares none. */
  scale?: number;
  /** Fallback count when a trigger declares none. */
  count?: number;
  /** Text payload (e.g. floating damage number). */
  text?: string;
  /** Marks a critical hit (bigger/gold popup). */
  crit?: boolean;
  /** Swing direction for directional effects (melee slash trails). */
  dir?: string;
  /** World yaw (radians) the effect should face (melee slash trails). */
  yaw?: number;
}

export class ItemEffects {
  constructor(private effects: EffectsSystem) {}

  /**
   * Fire every trigger registered for `event` (capped). Trigger-declared
   * color/scale/count win over the context fallbacks. Returns how many effects
   * actually spawned (unknown effect names spawn nothing — EffectsSystem.spawn
   * returns false — so a typo'd trigger is a no-op, never a crash).
   */
  fire(
    triggers: EffectTrigger[] | undefined,
    event: EffectEvent,
    ctx: TriggerContext = {},
  ): number {
    const matched = triggersForEvent(triggers, event);
    if (matched.length === 0) return 0;
    let spawned = 0;
    const limit = Math.min(matched.length, MAX_TRIGGERS_PER_EVENT);
    for (let i = 0; i < limit; i++) {
      const t = matched[i];
      const opts: EffectOptions = {
        position: ctx.position,
        from: ctx.from,
        to: ctx.to,
        color: t.color ?? ctx.color,
        scale: t.scale ?? ctx.scale,
        count: t.count ?? ctx.count,
        text: ctx.text,
        crit: ctx.crit,
        dir: ctx.dir,
        yaw: ctx.yaw,
      };
      if (this.effects.spawn(t.effect, opts)) spawned++;
    }
    return spawned;
  }
}
