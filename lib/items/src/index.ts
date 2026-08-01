// ---------------------------------------------------------------------------
// @workspace/items — the shared, framework-free item & effect-trigger spec.
// ---------------------------------------------------------------------------
// This is the single source of truth for "what an item is and which effects it
// fires." It deliberately depends on NOTHING (no THREE, no React, no engine) so
// both the engine (combat/tools) and the React game-ui can share one vocabulary
// without a bad dependency direction — mirroring the @workspace/arsenal lib.
//
// An item (weapon, consumable, tool, …) declares a small list of EffectTriggers.
// Each trigger says "on this EVENT, spawn this named EFFECT (with these optional
// visual overrides)." The engine's bounded trigger processor (ItemEffects) maps
// each trigger to EffectsSystem.spawn() — so effects are DATA, not hardcoded
// per-weapon branches scattered through combat code.
// ---------------------------------------------------------------------------

/** The lifecycle moments at which an item can fire an effect. */
export type EffectEvent =
  | "onUse" // an active/consumable item is used
  | "onEquip" // an item is equipped into a slot
  | "onFire" // a ranged weapon discharges (muzzle flash)
  | "onShot" // a single projectile/pellet leaves the muzzle (tracer)
  | "onImpact" // a shot/strike reaches a surface or target
  | "onHit" // a strike lands damage on an entity (feedback)
  | "onMelee" // a melee weapon is swung
  | "onBreak"; // a block is removed by a tool

const EFFECT_EVENTS: readonly EffectEvent[] = [
  "onUse",
  "onEquip",
  "onFire",
  "onShot",
  "onImpact",
  "onHit",
  "onMelee",
  "onBreak",
];

export function isEffectEvent(v: unknown): v is EffectEvent {
  return typeof v === "string" && (EFFECT_EVENTS as readonly string[]).includes(v);
}

/**
 * One declarative "fire effect X on event Y" rule. The `effect` is a named
 * effect the engine knows how to spawn (e.g. "muzzle", "tracer", "impact",
 * "swing", or a registered spell). The optional fields override the effect's
 * defaults; anything omitted falls back to the effect's own default or the
 * runtime context (position, etc.).
 */
export interface EffectTrigger {
  event: EffectEvent;
  /** Named effect to spawn (resolved by the engine's EffectsSystem registry). */
  effect: string;
  /** 24-bit RGB color override (0xRRGGBB). */
  color?: number;
  /** Visual scale multiplier. */
  scale?: number;
  /** Particle/element count. */
  count?: number;
}

/**
 * The consolidated, documented item definition. Every item — weapon,
 * consumable, tool, material — is described by one of these. The engine's
 * WeaponDef and the game-ui ItemDef both layer their own extra fields on top of
 * this shared shape, but the identity + effect-trigger contract lives here.
 */
export interface ItemSpec {
  /** Stable unique id. */
  id: string;
  /** Display name. */
  name: string;
  /** UI icon key (lucide name or baked icon slug). */
  icon?: string;
  /** Semantic model name resolved by the engine asset catalog. */
  model?: string;
  /** Display/material color (#rrggbb string or 24-bit number). */
  color?: string | number;
  /** Equip slot id, or null for a non-equippable item. */
  slot?: string | null;
  /** Free-form numeric stats (damage, healing, armour, …). */
  stats?: Record<string, number>;
  /** Vendor value in gold. */
  value?: number;
  /** The effects this item fires, tagged by event. */
  triggers?: EffectTrigger[];
}

/** Filter an item/weapon's triggers down to a single event (empty if none). */
export function triggersForEvent(
  triggers: EffectTrigger[] | undefined,
  event: EffectEvent,
): EffectTrigger[] {
  if (!triggers || triggers.length === 0) return [];
  return triggers.filter((t) => t.event === event);
}

function toRgb(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) {
    return Math.max(0, Math.min(0xffffff, Math.floor(v)));
  }
  if (typeof v === "string") {
    const hex = v.replace("#", "");
    if (/^[0-9a-fA-F]{6}$/.test(hex)) return parseInt(hex, 16);
  }
  return undefined;
}

function toClamped(v: unknown, lo: number, hi: number): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Validate + clamp a raw (e.g. AI- or user-supplied) trigger into a safe
 * EffectTrigger, or null if it is malformed. Bounds everything so untrusted op
 * data can never request an oversized/garbage effect.
 */
export function sanitizeTrigger(raw: unknown): EffectTrigger | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isEffectEvent(r.event)) return null;
  if (typeof r.effect !== "string" || r.effect.length === 0 || r.effect.length > 48) return null;
  const out: EffectTrigger = { event: r.event, effect: r.effect.toLowerCase() };
  const color = toRgb(r.color);
  if (color !== undefined) out.color = color;
  const scale = toClamped(r.scale, 0.05, 8);
  if (scale !== undefined) out.scale = scale;
  const count = toClamped(r.count, 1, 64);
  if (count !== undefined) out.count = Math.floor(count);
  return out;
}
