/* =====================================================
   WORLD CONTENT CONFIG
   The pre-game setup screen's content selections: which block categories,
   armor tiers, weapons and items are enabled, which NPC/boss types spawn,
   and AI/behavior options. Rides `SceneDoc.content` so it persists with the
   world save, flows through worldShare exports, and relays to co-op peers +
   lobby joiners exactly like Creator content does.

   Defaults = EVERYTHING ENABLED. The config stores only *disabled* ids, so an
   untouched world normalizes to `null` and old scenes stay byte-identical.

   Pure module (no engine/React imports) so gating rules are unit-testable.
===================================================== */

/** Foe aggression presets: scales the engagement (aggro) range in Play mode.
 *  "passive" = foes never initiate combat (they still fight back if hit). */
export type Aggression = "passive" | "normal" | "fierce";

export const AGGRESSION_LEVELS: {
  id: Aggression;
  name: string;
  blurb: string;
}[] = [
  {
    id: "passive",
    name: "Passive",
    blurb: "Enemies never attack first — explore in peace.",
  },
  {
    id: "normal",
    name: "Normal",
    blurb: "Enemies engage when you wander close.",
  },
  {
    id: "fierce",
    name: "Fierce",
    blurb: "Enemies spot you from much farther away.",
  },
];

export interface WorldContentConfig {
  /** Codex block categories whose blocks are disabled (no drops/placement). */
  disabledBlockCategories: string[];
  /** Armor tier ids disabled (leather/iron/gold/diamond → no drops/loot). */
  disabledArmorTiers: string[];
  /** Weapon item ids disabled (forge weapons + modeled swords/crossbow). */
  disabledWeapons: string[];
  /** Misc item ids disabled (tools etc. — never appear in loot). */
  disabledItems: string[];
  /** Villager NPCs spawn in villages. */
  villagers: boolean;
  /** Wild + domestic animals spawn. */
  animals: boolean;
  /** Hostile foes (zombies/heroes, surface + underground) spawn. */
  enemies: boolean;
  /** The oversized boss champion spawns. */
  bosses: boolean;
  /** Villager AI chat (the Villagers tab / NPC conversations). */
  villagerChat: boolean;
  /** Foe aggression level (engagement-range scale). */
  aggression: Aggression;
}

export function defaultWorldContent(): WorldContentConfig {
  return {
    disabledBlockCategories: [],
    disabledArmorTiers: [],
    disabledWeapons: [],
    disabledItems: [],
    villagers: true,
    animals: true,
    enemies: true,
    bosses: true,
    villagerChat: true,
    aggression: "normal",
  };
}

/* ------------------------------------------------------------------ */
/* Clamped normalization (untrusted JSON → safe config)                */
/* ------------------------------------------------------------------ */

const MAX_IDS = 400;
const MAX_ID_LEN = 64;

function strList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of raw.slice(0, MAX_IDS)) {
    if (typeof v !== "string") continue;
    const s = v.slice(0, MAX_ID_LEN);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function bool(v: unknown, d: boolean): boolean {
  return typeof v === "boolean" ? v : d;
}

/** True when the config equals the all-enabled defaults (nothing to store). */
export function isDefaultContent(cfg: WorldContentConfig): boolean {
  return (
    cfg.disabledBlockCategories.length === 0 &&
    cfg.disabledArmorTiers.length === 0 &&
    cfg.disabledWeapons.length === 0 &&
    cfg.disabledItems.length === 0 &&
    cfg.villagers &&
    cfg.animals &&
    cfg.enemies &&
    cfg.bosses &&
    cfg.villagerChat &&
    cfg.aggression === "normal"
  );
}

/** Normalize a possibly-partial/hostile content blob. Returns null when the
 *  config is default (everything enabled), keeping old scenes byte-identical. */
export function normalizeContent(raw: unknown): WorldContentConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<WorldContentConfig>;
  const aggr: Aggression =
    r.aggression === "passive" || r.aggression === "fierce"
      ? r.aggression
      : "normal";
  const cfg: WorldContentConfig = {
    disabledBlockCategories: strList(r.disabledBlockCategories),
    disabledArmorTiers: strList(r.disabledArmorTiers),
    disabledWeapons: strList(r.disabledWeapons),
    disabledItems: strList(r.disabledItems),
    villagers: bool(r.villagers, true),
    animals: bool(r.animals, true),
    enemies: bool(r.enemies, true),
    bosses: bool(r.bosses, true),
    villagerChat: bool(r.villagerChat, true),
    aggression: aggr,
  };
  return isDefaultContent(cfg) ? null : cfg;
}

/* ------------------------------------------------------------------ */
/* Gate helpers (engine + UI consult these; null config = all enabled) */
/* ------------------------------------------------------------------ */

export type ContentGate = WorldContentConfig | null | undefined;

/** Armor item ids look like `<slot>_<tier>` (helmet_iron, boots_diamond…). */
const ARMOR_ID_RE = /^(helmet|chest|legs|boots)_([a-z]+)$/;

/** Weapon-ish tool ids (modeled swords + crossbow) count as weapons too. */
const TOOL_WEAPON_RE = /^(sword_[a-z]+|crossbow)$/;

export function isBlockCategoryEnabled(
  cfg: ContentGate,
  category: string,
): boolean {
  return !cfg || !cfg.disabledBlockCategories.includes(category);
}

export function isArmorTierEnabled(cfg: ContentGate, tier: string): boolean {
  return !cfg || !cfg.disabledArmorTiers.includes(tier);
}

export function isWeaponEnabled(cfg: ContentGate, id: string): boolean {
  return !cfg || !cfg.disabledWeapons.includes(id);
}

/** Whether an inventory/loot item id is enabled under this config. Understands
 *  armor ids (`helmet_iron`), weapon ids (forge weapons, modeled swords,
 *  crossbow) and plain item ids; blueprints inherit their taught recipe's
 *  output gating (`blueprint:forge_saber` follows the `saber` weapon). */
export function isItemEnabled(cfg: ContentGate, id: string): boolean {
  if (!cfg) return true;
  const bp = id.startsWith("blueprint:") ? id.slice("blueprint:".length) : null;
  const target = bp?.startsWith("forge_") ? bp.slice("forge_".length) : bp ?? id;
  const armor = ARMOR_ID_RE.exec(target);
  if (armor) return isArmorTierEnabled(cfg, armor[2]);
  if (TOOL_WEAPON_RE.test(target) || cfg.disabledWeapons.includes(target))
    return isWeaponEnabled(cfg, target);
  return !cfg.disabledItems.includes(target);
}

/** Filter loot stacks (chest loot, block drops) down to the enabled set.
 *  `categoryOf` resolves a `cat:<id>` catalog block's Codex category so
 *  disabled block categories drop nothing (pass-through when omitted). */
export function filterLootStacks<T extends { id: string }>(
  cfg: ContentGate,
  stacks: T[],
  categoryOf?: (catBlockId: string) => string | undefined,
): T[] {
  if (!cfg) return stacks;
  return stacks.filter((s) => {
    if (s.id.startsWith("cat:")) {
      if (!categoryOf) return true;
      const cat = categoryOf(s.id.slice(4));
      return cat == null || isBlockCategoryEnabled(cfg, cat);
    }
    return isItemEnabled(cfg, s.id);
  });
}

/** Engagement-range multiplier for the foe aggro checks. 0 = never engage. */
export function aggressionScale(cfg: ContentGate): number {
  switch (cfg?.aggression ?? "normal") {
    case "passive":
      return 0;
    case "fierce":
      return 1.8;
    default:
      return 1;
  }
}
