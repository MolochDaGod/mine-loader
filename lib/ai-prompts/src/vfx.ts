// ---------------------------------------------------------------------------
// Effect & spell vocabulary — the single source of truth for the VFX names the
// AI world builder may reference in "effect" and "spell" ops.
//
// These lists MUST stay in lockstep with the engine registries
// (artifacts/voxel-studio/src/engine/effects/EffectsSystem.ts built-ins and
// SpellLibrary/spellPresets BUILTIN_SPELLS). The lib cannot import from the
// artifact, so a vitest in the studio
// (src/engine/ai/promptVocabulary.test.ts) asserts the two never drift:
// every registered name is either advertised here or explicitly excluded
// below, and every advertised name actually exists in the registry.
//
// When you register a new built-in effect or spell preset, add it here (or to
// NON_PROMPT_EFFECT_NAMES with a reason) — the test fails until you do.
// ---------------------------------------------------------------------------

/** Every name valid for the "effect" op, in the order the prompt lists them. */
export const PROMPT_EFFECT_NAMES: readonly string[] = [
  "burst",
  "impact",
  "hit",
  "explode",
  "blockbreak",
  "tracer",
  "muzzle",
  "flash",
  "popup",
  "swing",
];

/**
 * Registered effect names deliberately KEPT OUT of the AI vocabulary.
 * Each entry needs a reason — the drift test requires every registered
 * built-in effect to be in exactly one of the two lists.
 */
export const NON_PROMPT_EFFECT_NAMES: Readonly<Record<string, string>> = {
  alert:
    "engine-internal alarm ping spawned by the creature alert-spread system; not a general-purpose VFX",
};

/** Pipe-separated effect list for the effect op line. */
export const EFFECT_NAME_LIST = PROMPT_EFFECT_NAMES.join("|");

/** Every name valid for the "spell" op (SpellLibrary built-in preset ids). */
export const PROMPT_SPELL_NAMES: readonly string[] = [
  "fireball",
  "inferno",
  "chain_lightning",
  "lightning_bolt",
  "frost_nova",
  "heal",
  "arcane_nova",
];

/** Pipe-separated spell list for the spell op line. */
export const SPELL_NAME_LIST = PROMPT_SPELL_NAMES.join("|");
