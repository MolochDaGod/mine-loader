// ---------------------------------------------------------------------------
// Effect-preset data model + persistence.
//
// An "effect preset" is a named bundle of parameters for the engine's
// data-driven EffectsSystem (kind + color + scale + count + text + crit). The
// Effects & Impacts editor authors these, the engine spawns them through the
// SAME `effects.spawn(name, opts)` path every other effect uses, and the AI ally
// can reference them by name. Presets are deliberately tiny + bounded so they
// are cheap to persist and safe to feed into the bounded AI op interpreter.
// ---------------------------------------------------------------------------

/** Max presets kept in the library (oldest dropped beyond this). */
export const FX_PRESET_LIMIT = 48;
/** Max characters in a preset name. */
export const FX_NAME_MAX = 40;
/** Max characters in a popup's floating text. */
export const FX_TEXT_MAX = 16;

export const FX_COUNT_MIN = 1;
export const FX_COUNT_MAX = 60;
export const FX_SCALE_MIN = 0.25;
export const FX_SCALE_MAX = 4;

/** A single registered EffectsSystem kind exposed in the editor + to the AI. */
export interface EffectKind {
  id: string;
  label: string;
  hint: string;
  /** Shows the floating-text field (only the "popup" damage-number effect). */
  hasText?: boolean;
  /** Shows the critical-hit toggle (bigger/gold variants). */
  hasCrit?: boolean;
}

/**
 * The effect kinds surfaced in the editor. Every id MUST be a name registered in
 * the engine's EffectsSystem (see engine/effects) — the editor never invents a
 * parallel effect, it only parameterises existing ones.
 */
export const EFFECT_KINDS: EffectKind[] = [
  { id: "impact", label: "Impact", hint: "Directional hit sparks" },
  { id: "hit", label: "Hit", hint: "Flash + sparks on a target", hasCrit: true },
  { id: "explode", label: "Explosion", hint: "Shockwave blast (uses scale)" },
  { id: "burst", label: "Burst", hint: "Radial particle burst" },
  { id: "muzzle", label: "Muzzle", hint: "Gun muzzle flash" },
  { id: "tracer", label: "Tracer", hint: "Bullet streak" },
  { id: "blockbreak", label: "Block Break", hint: "Voxel shatter debris" },
  {
    id: "popup",
    label: "Damage Number",
    hint: "Floating combat text",
    hasText: true,
    hasCrit: true,
  },
];

const VALID_KINDS = new Set(EFFECT_KINDS.map((k) => k.id));

/** The spawnable parameters of an effect (the live editor working set). */
export interface EffectConfig {
  effect: string;
  color: string;
  scale: number;
  count: number;
  text: string;
  crit: boolean;
}

/** A saved, named EffectConfig. */
export interface EffectPreset extends EffectConfig {
  id: string;
  name: string;
  updatedAt: number;
}

export const DEFAULT_EFFECT_CONFIG: EffectConfig = {
  effect: "impact",
  color: "#ffb020",
  scale: 1,
  count: 18,
  text: "",
  crit: false,
};

export function clampFxScale(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.max(FX_SCALE_MIN, Math.min(FX_SCALE_MAX, v));
}

export function clampFxCount(v: number): number {
  if (!Number.isFinite(v)) return 18;
  return Math.max(FX_COUNT_MIN, Math.min(FX_COUNT_MAX, Math.round(v)));
}

/** Normalise a #rrggbb string, falling back to the default config color. */
function normHex(v: unknown): string {
  if (typeof v !== "string") return DEFAULT_EFFECT_CONFIG.color;
  const s = v.trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : DEFAULT_EFFECT_CONFIG.color;
}

/** Coerce an arbitrary value into a valid EffectConfig (used by editor + AI). */
export function coerceConfig(v: unknown): EffectConfig {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const kind =
    typeof o.effect === "string" && VALID_KINDS.has(o.effect.toLowerCase())
      ? o.effect.toLowerCase()
      : DEFAULT_EFFECT_CONFIG.effect;
  return {
    effect: kind,
    color: normHex(o.color),
    scale: clampFxScale(Number(o.scale)),
    count: clampFxCount(Number(o.count)),
    text:
      typeof o.text === "string" ? o.text.slice(0, FX_TEXT_MAX) : DEFAULT_EFFECT_CONFIG.text,
    crit: o.crit === true || o.crit === 1 || o.crit === "true",
  };
}

const KEY = "voxelforge.fxpresets.v1";

/**
 * Curated starter presets seeded on the very first load so the library isn't
 * empty — they showcase the editor and give the AI ally something to reference.
 * Defined as plain configs (id/updatedAt are stamped at seed time) and run
 * through `coerceConfig` so they stay bounded like any user preset. Users can
 * edit or delete these freely; they are only seeded once (when no library
 * exists), never re-added.
 */
const STARTER_PRESETS: Array<{ name: string } & EffectConfig> = [
  {
    name: "Blood Splatter",
    effect: "burst",
    color: "#9b1212",
    scale: 1.2,
    count: 34,
    text: "",
    crit: false,
  },
  {
    name: "Gold Crit Number",
    effect: "popup",
    color: "#ffd54a",
    scale: 1.6,
    count: 1,
    text: "CRIT!",
    crit: true,
  },
  {
    name: "Big Explosion",
    effect: "explode",
    color: "#ff7a18",
    scale: 3.2,
    count: 48,
    text: "",
    crit: false,
  },
  {
    name: "Frost Shatter",
    effect: "blockbreak",
    color: "#8fd3ff",
    scale: 1.4,
    count: 30,
    text: "",
    crit: false,
  },
  {
    name: "Muzzle Flash",
    effect: "muzzle",
    color: "#fff1a8",
    scale: 1,
    count: 14,
    text: "",
    crit: false,
  },
];

/** Build the starter library as fully-formed, sanitised presets. */
function seedStarterPresets(): EffectPreset[] {
  const now = Date.now();
  return STARTER_PRESETS.map((p, i) => ({
    ...coerceConfig(p),
    id: `starter-${i}`,
    name: p.name.slice(0, FX_NAME_MAX),
    updatedAt: now - i,
  })).slice(0, FX_PRESET_LIMIT);
}

/**
 * Return fully-formed starter presets that are NOT already present in `existing`
 * (matched by name, case-insensitive). Used by "Restore defaults" so deleted or
 * never-seeded starters can be re-added without duplicating ones the user kept.
 */
export function missingStarterPresets(existing: EffectPreset[]): EffectPreset[] {
  const have = new Set(existing.map((p) => p.name.trim().toLowerCase()));
  const now = Date.now();
  return STARTER_PRESETS.filter((p) => !have.has(p.name.trim().toLowerCase())).map((p, i) => ({
    ...coerceConfig(p),
    id: `starter-${now}-${i}`,
    name: p.name.slice(0, FX_NAME_MAX),
    updatedAt: now - i,
  }));
}

/**
 * Load all saved presets, sanitising + clamping every record. On the very first
 * load (no stored library at all) it seeds + persists the curated starter set;
 * once a library exists (even an empty one the user cleared) it is respected.
 * Fails safe to [].
 */
export function loadPresets(): EffectPreset[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      const starters = seedStarterPresets();
      savePresets(starters);
      return starters;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((p): p is EffectPreset => p !== null)
      .slice(0, FX_PRESET_LIMIT);
  } catch {
    return [];
  }
}

/** Persist the preset library (bounded). Silently ignores quota/availability errors. */
export function savePresets(list: EffectPreset[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, FX_PRESET_LIMIT)));
  } catch {
    /* quota or unavailable */
  }
}

function sanitize(v: unknown): EffectPreset | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.name !== "string") return null;
  return {
    ...coerceConfig(o),
    id: o.id,
    name: o.name.slice(0, FX_NAME_MAX) || "Unnamed",
    updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : Date.now(),
  };
}
