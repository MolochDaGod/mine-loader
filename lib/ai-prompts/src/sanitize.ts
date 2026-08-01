// ---------------------------------------------------------------------------
// Pure, dependency-free sanitization for every AI op contract — the SINGLE
// implementation shared by the api-server routes (the primary path) and the
// browser Puter backup (artifacts/voxel-studio/src/ai/fallback.ts).
//
// Both paths parse untrusted model JSON; both must clamp identically so the
// backup can never sneak an unsanitized action past the game. This layer drops
// unknown fields, rejects non-finite numbers, clamps every free-text field and
// caps every list before anything reaches the live editor / game-UI reducer.
// The client interpreters clamp again on apply (defense in depth).
//
// This module is framework-free on purpose — it must be importable from both
// Node (Express routes) and the browser (Vite bundle).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// World Builder actions ({message, actions})
// ---------------------------------------------------------------------------

/** Hard cap on world-builder actions per reply (mirrored in the prompt). */
export const MAX_WORLD_ACTIONS = 120;
export const MAX_OP = 32;

// Numeric fields an action may carry. Anything else numeric is dropped, and any
// non-finite value (NaN/Infinity) is stripped even on a known field.
export const ACTION_NUM_FIELDS = [
  "x",
  "y",
  "z",
  "x2",
  "y2",
  "z2",
  "radius",
  "height",
  "seed",
  "scale",
  "count",
  "xp",
] as const;

// Free-text fields and their per-field length caps. A hallucinated/adversarial
// giant string can never escape this clamp.
export const ACTION_STR_MAX: Record<string, number> = {
  color: 16,
  color2: 16,
  effect: 32,
  spell: 32,
  kind: 32,
  text: 24,
  note: 200,
  behavior: 16,
  title: 60,
  goal: 8,
  faction: 8,
  // "effect" may reference a saved preset by name; "savefx" carries the
  // preset's name. Both are resolved client-side by AiAlly before the engine
  // interpreter runs, but they must survive this boundary or the AI's saved
  // effect features silently do nothing.
  preset: 60,
  name: 60,
};

export type RawAction = Record<string, unknown>;

/**
 * Sanitize a single raw action. Returns a cleaned action containing only known
 * fields, or `null` if the action has no usable string `op`.
 */
export function sanitizeAction(raw: unknown): RawAction | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as RawAction;
  if (typeof rec.op !== "string") return null;
  const out: RawAction = { op: rec.op.slice(0, MAX_OP) };
  for (const f of ACTION_NUM_FIELDS) {
    const v = rec[f];
    if (typeof v === "number" && Number.isFinite(v)) out[f] = v;
  }
  for (const [f, max] of Object.entries(ACTION_STR_MAX)) {
    const v = rec[f];
    if (typeof v === "string") out[f] = v.slice(0, max);
  }
  if (typeof rec.crit === "boolean") out.crit = rec.crit;
  return out;
}

/**
 * Sanitize the action list from a raw model payload: drop anything that is not
 * an array, drop actions with no usable op, and cap the list at
 * {@link MAX_WORLD_ACTIONS}.
 */
export function sanitizeActions(rawActions: unknown): RawAction[] {
  if (!Array.isArray(rawActions)) return [];
  return rawActions
    .map(sanitizeAction)
    .filter((a): a is RawAction => a !== null)
    .slice(0, MAX_WORLD_ACTIONS);
}

// ---------------------------------------------------------------------------
// Game UX Architect ops ({message, ops})
// ---------------------------------------------------------------------------

/** Hard cap on game-UI ops per reply (mirrored in the prompt). */
export const MAX_GAME_UI_OPS = 80;
export const MAX_GAME_UI_OP = 32;

// Per-field length caps for untrusted model output. Free strings are clamped
// so a hallucinated/adversarial giant string can never flow to the client.
export const GAME_UI_STR_MAX: Record<string, number> = {
  genre: 32,
  theme: 32,
  id: 48,
  name: 64,
  text: 80,
  color: 16,
  icon: 32,
  slot: 24,
  rarity: 24,
  description: 240,
  key: 48,
  label: 64,
  bind: 48,
  position: 24,
  widgetType: 24,
  settingType: 24,
  kind: 24,
};
export const GAME_UI_NUM_FIELDS = [
  "qty",
  "value",
  "min",
  "max",
  "maxStack",
] as const;
export const MAX_OPTIONS = 16;
export const MAX_BUTTONS = 12;
export const MAX_STATS = 16;

export type RawOp = Record<string, unknown>;

/**
 * Sanitize a single raw game-UI op. Returns a cleaned op containing only known
 * fields, or `null` if the op has no usable string `op`.
 */
export function sanitizeGameUiOp(raw: unknown): RawOp | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as RawOp;
  if (typeof rec.op !== "string") return null;
  const out: RawOp = { op: rec.op.slice(0, MAX_GAME_UI_OP) };
  for (const [f, max] of Object.entries(GAME_UI_STR_MAX)) {
    const v = rec[f];
    if (typeof v === "string") out[f] = v.slice(0, max);
  }
  for (const f of GAME_UI_NUM_FIELDS) {
    if (typeof rec[f] === "number" && Number.isFinite(rec[f])) out[f] = rec[f];
  }
  if (typeof rec.stackable === "boolean") out.stackable = rec.stackable;
  if (rec.stats && typeof rec.stats === "object" && !Array.isArray(rec.stats)) {
    const stats: Record<string, number> = {};
    for (const [k, v] of Object.entries(rec.stats as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v) && k.length <= 32) {
        stats[k.slice(0, 32)] = v;
        if (Object.keys(stats).length >= MAX_STATS) break;
      }
    }
    if (Object.keys(stats).length > 0) out.stats = stats;
  }
  if (Array.isArray(rec.options)) {
    const opts = rec.options
      .filter((o): o is string => typeof o === "string")
      .slice(0, MAX_OPTIONS)
      .map((o) => o.slice(0, 48));
    if (opts.length > 0) out.options = opts;
  }
  if (Array.isArray(rec.buttons)) {
    const btns = (rec.buttons as RawOp[])
      .filter(
        (b) => b && typeof b.id === "string" && typeof b.label === "string",
      )
      .slice(0, MAX_BUTTONS)
      .map((b) => ({
        id: (b.id as string).slice(0, 48),
        label: (b.label as string).slice(0, 64),
      }));
    if (btns.length > 0) out.buttons = btns;
  }
  return out;
}

/**
 * Sanitize the op list from a raw model payload: drop anything that is not an
 * array, drop ops with no usable op field, and cap the list at
 * {@link MAX_GAME_UI_OPS}.
 */
export function sanitizeGameUiOps(rawOps: unknown): RawOp[] {
  if (!Array.isArray(rawOps)) return [];
  return rawOps
    .map(sanitizeGameUiOp)
    .filter((o): o is RawOp => o !== null)
    .slice(0, MAX_GAME_UI_OPS);
}

// ---------------------------------------------------------------------------
// World Orchestrator directives ({message, directives})
// ---------------------------------------------------------------------------

/** Hard cap on director directives per reply (mirrored in the prompt). */
export const MAX_DIRECTOR_DIRECTIVES = 6;

/** The closed set of director ops. Anything else must be dropped on apply. */
export const DIRECTOR_OPS = [
  "raid",
  "merchant",
  "reinforce",
  "escalate",
  "calm",
] as const;

export const SAFE_DIRECTOR_OPS = new Set<string>(DIRECTOR_OPS);
export const SAFE_DIRECTOR_FACTIONS = new Set(["monster", "boss"]);

export const MAX_DIRECTOR_MESSAGE = 240;

export type RawDirective = Record<string, unknown>;

/**
 * Sanitize a single raw directive. Returns a cleaned directive containing only
 * known fields, or `null` if the directive has no recognised op.
 */
export function sanitizeDirective(raw: unknown): RawDirective | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as RawDirective;
  if (typeof rec.op !== "string") return null;
  const op = rec.op.trim().toLowerCase();
  if (!SAFE_DIRECTOR_OPS.has(op)) return null;
  const out: RawDirective = { op };
  if (typeof rec.strength === "number" && Number.isFinite(rec.strength)) {
    out.strength = rec.strength;
  }
  if (typeof rec.count === "number" && Number.isFinite(rec.count)) {
    out.count = rec.count;
  }
  if (
    typeof rec.faction === "string" &&
    SAFE_DIRECTOR_FACTIONS.has(rec.faction.toLowerCase())
  ) {
    out.faction = rec.faction.toLowerCase();
  }
  return out;
}

/**
 * Sanitize the directive list from a raw model payload: drop anything that is
 * not an array, drop unrecognised ops, and cap the list at
 * {@link MAX_DIRECTOR_DIRECTIVES}.
 */
export function sanitizeDirectives(rawDirectives: unknown): RawDirective[] {
  if (!Array.isArray(rawDirectives)) return [];
  return rawDirectives
    .map(sanitizeDirective)
    .filter((d): d is RawDirective => d !== null)
    .slice(0, MAX_DIRECTOR_DIRECTIVES);
}

/**
 * Sanitize the director's narrative message: trim, fall back to a default when
 * empty or non-string, and cap the length so a giant hallucinated string can't
 * escape.
 */
export function sanitizeDirectorMessage(rawMessage: unknown): string {
  return typeof rawMessage === "string" && rawMessage.trim().length > 0
    ? rawMessage.trim().slice(0, MAX_DIRECTOR_MESSAGE)
    : "The world shifts.";
}
