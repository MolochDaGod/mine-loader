// ---------------------------------------------------------------------------
// Skill book — pure data layer for the MMO-style skill bar.
//
// Maps each spell in the VFX library to gameplay metadata (mana cost, cooldown,
// delivery style, display color/category) and provides the digit-row → slot
// mapping the engine dispatches on. The engine consumes this to gate casts;
// the React HUD consumes the same rows (via the EngineState snapshot) to draw
// the bar — one source of truth, no drift.
//
// This module must NEVER import Engine.ts (one-way dependency).
// ---------------------------------------------------------------------------

/** How a cast is delivered when fired from the skill bar. */
export type SkillDelivery =
  /** Lobbed like a grenade/bomb: travels from the muzzle and detonates at the
   *  aimed location after a distance-scaled flight time. */
  | "lob"
  /** Instant bolt: streaks from the muzzle and lands at the aim point now. */
  | "bolt"
  /** Cast on the player themself (buffs/heals). */
  | "self";

export interface SkillMeta {
  /** Spell-library id this skill casts (lowercase). */
  spell: string;
  /** Short display label for the HUD slot. */
  label: string;
  /** Preset category (fire/lightning/ice/holy/arcane) — drives the slot icon. */
  category: string;
  /** Accent color for the slot glyph (the preset's primary color). */
  color: string;
  manaCost: number;
  /** Cooldown in seconds. */
  cooldown: number;
  delivery: SkillDelivery;
  /** Health restored on a self-cast (heals only). */
  selfHeal?: number;
  /** Base damage the cast deals at the impact point (0 = utility/heal). The
   *  engine layers the equipped weapon's power on top so skills fire as real
   *  weapon-deployed attacks, not cosmetic VFX. */
  damage: number;
  /** Area-of-effect radius in voxels around the impact (0 = single point). */
  aoe: number;
}

/** Number of slots on the skill bar (keys 1–9, 0, -, =). */
export const SKILL_BAR_SIZE = 12;

/** Hand-tuned metadata for the built-in spell library. Unknown spells (e.g.
 *  future additions) fall back to `fallbackMeta` so the bar never breaks. */
const SKILL_META: Record<string, Omit<SkillMeta, "spell">> = {
  fireball: {
    label: "Fireball",
    category: "fire",
    color: "#ff5a1e",
    manaCost: 15,
    cooldown: 3,
    delivery: "lob",
    damage: 22,
    aoe: 3,
  },
  inferno: {
    label: "Inferno",
    category: "fire",
    color: "#ff4400",
    manaCost: 35,
    cooldown: 10,
    delivery: "lob",
    damage: 34,
    aoe: 5,
  },
  chain_lightning: {
    label: "Chain Lightning",
    category: "lightning",
    color: "#ffe14a",
    manaCost: 25,
    cooldown: 6,
    delivery: "bolt",
    damage: 26,
    aoe: 4,
  },
  lightning_bolt: {
    label: "Lightning Bolt",
    category: "lightning",
    color: "#cfe8ff",
    manaCost: 12,
    cooldown: 2.5,
    delivery: "bolt",
    damage: 18,
    aoe: 0,
  },
  frost_nova: {
    label: "Frost Nova",
    category: "ice",
    color: "#9fe8ff",
    manaCost: 20,
    cooldown: 8,
    delivery: "lob",
    damage: 14,
    aoe: 4.5,
  },
  heal: {
    label: "Healing Burst",
    category: "holy",
    color: "#9affc0",
    manaCost: 30,
    cooldown: 12,
    delivery: "self",
    selfHeal: 25,
    damage: 0,
    aoe: 0,
  },
  arcane_nova: {
    label: "Arcane Nova",
    category: "arcane",
    color: "#c77dff",
    manaCost: 22,
    cooldown: 7,
    delivery: "lob",
    damage: 20,
    aoe: 4,
  },
};

/** Preferred display order for the default bar (known spells first). */
const PREFERRED_ORDER = [
  "fireball",
  "lightning_bolt",
  "frost_nova",
  "chain_lightning",
  "arcane_nova",
  "inferno",
  "heal",
];

function fallbackMeta(spell: string): Omit<SkillMeta, "spell"> {
  // Title-case the id for a readable label ("meteor_storm" → "Meteor Storm").
  const label = spell
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
  return {
    label: label || spell,
    category: "arcane",
    color: "#8ab4ff",
    manaCost: 20,
    cooldown: 5,
    delivery: "bolt",
    damage: 16,
    aoe: 2,
  };
}

/**
 * Map a skill's preset category to the combat damage type it deals, so fire
 * spells burn, ice spells chill, and everything else resolves as arcane.
 * Kept here (pure data) so the engine and any future UI agree on the mapping.
 */
export function skillDamageType(
  category: string,
): "fire" | "ice" | "arcane" {
  const c = category.toLowerCase();
  if (c === "fire") return "fire";
  if (c === "ice") return "ice";
  return "arcane";
}

/** Resolve the full skill metadata for a spell id (always succeeds). */
export function skillMeta(spell: string): SkillMeta {
  const key = spell.toLowerCase();
  const meta = SKILL_META[key] ?? fallbackMeta(key);
  return { spell: key, ...meta };
}

/**
 * Build the default 12-slot skill bar from the spell library's names: known
 * spells in the tuned order first, then any unknown extras, padded with nulls.
 */
export function defaultSkillBar(spellNames: string[]): (string | null)[] {
  const available = new Set(spellNames.map((n) => n.toLowerCase()));
  const bar: (string | null)[] = [];
  for (const id of PREFERRED_ORDER) {
    if (available.has(id) && bar.length < SKILL_BAR_SIZE) {
      bar.push(id);
      available.delete(id);
    }
  }
  for (const id of available) {
    if (bar.length >= SKILL_BAR_SIZE) break;
    bar.push(id);
  }
  while (bar.length < SKILL_BAR_SIZE) bar.push(null);
  return bar;
}

/**
 * Map a canonical KeyboardEvent.code from the digit row to a skill-bar slot:
 * Digit1..Digit9 → 0..8, Digit0 → 9, Minus → 10, Equal → 11. Anything else
 * (including numpad keys) returns null.
 */
export function digitCodeToSlot(code: string): number | null {
  if (code === "Digit0") return 9;
  if (code === "Minus") return 10;
  if (code === "Equal") return 11;
  const m = /^Digit([1-9])$/.exec(code);
  if (m) return parseInt(m[1], 10) - 1;
  return null;
}

/** Display label for a slot's hotkey (slot 0 → "1", 9 → "0", 10 → "-", 11 → "="). */
export function slotKeyLabel(slot: number): string {
  if (slot >= 0 && slot <= 8) return String(slot + 1);
  if (slot === 9) return "0";
  if (slot === 10) return "-";
  if (slot === 11) return "=";
  return "";
}
