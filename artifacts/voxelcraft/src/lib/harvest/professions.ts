/**
 * Player profession levels — gate harvest tools & scale rewards.
 * Pure data; persist on GameSave.professions.
 */

export type ProfessionId =
  | "mining"
  | "woodcutting"
  | "farming"
  | "herbalism"
  | "fishing"
  | "hunting"
  | "scavenging"
  | "building";

export interface ProfessionState {
  level: number;
  xp: number;
  /** XP required to reach next level (from current level). */
  xpToNext: number;
}

export type ProfessionBag = Partial<Record<ProfessionId, ProfessionState>>;

export const PROFESSION_LABELS: Record<ProfessionId, string> = {
  mining: "Mining",
  woodcutting: "Woodcutting",
  farming: "Farming",
  herbalism: "Herbalism",
  fishing: "Fishing",
  hunting: "Hunting",
  scavenging: "Scavenging",
  building: "Building",
};

export function xpToNextForLevel(level: number): number {
  const L = Math.max(1, Math.floor(level));
  return Math.round(40 + L * 25 + L * L * 4);
}

export function emptyProfession(): ProfessionState {
  return { level: 1, xp: 0, xpToNext: xpToNextForLevel(1) };
}

export function normalizeProfessions(raw: unknown): ProfessionBag {
  const out: ProfessionBag = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!PROFESSION_LABELS[k as ProfessionId]) continue;
    if (!v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    const level = Math.max(1, Math.min(99, Math.floor(Number(r.level) || 1)));
    const xp = Math.max(0, Math.floor(Number(r.xp) || 0));
    out[k as ProfessionId] = {
      level,
      xp,
      xpToNext: xpToNextForLevel(level),
    };
  }
  return out;
}

export function getProfession(
  bag: ProfessionBag | undefined,
  id: ProfessionId,
): ProfessionState {
  return bag?.[id] ?? emptyProfession();
}

/** Add profession XP; may level multiple times. Returns new bag + levels gained. */
export function grantProfessionXp(
  bag: ProfessionBag,
  id: ProfessionId,
  amount: number,
): { bag: ProfessionBag; levelsGained: number; state: ProfessionState } {
  const cur = { ...getProfession(bag, id) };
  let xp = cur.xp + Math.max(0, Math.floor(amount));
  let level = cur.level;
  let levelsGained = 0;
  let need = xpToNextForLevel(level);
  while (xp >= need && level < 99) {
    xp -= need;
    level += 1;
    levelsGained += 1;
    need = xpToNextForLevel(level);
  }
  const state: ProfessionState = { level, xp, xpToNext: need };
  return { bag: { ...bag, [id]: state }, levelsGained, state };
}

/**
 * Reward multiplier from profession vs required skill.
 * Below requirement: 0 (blocked). At requirement: 1.0. Above: +4% per level, cap 2.0.
 */
export function rewardMultiplier(
  professionLevel: number,
  requiredLevel: number,
): number {
  if (professionLevel < requiredLevel) return 0;
  const over = professionLevel - requiredLevel;
  return Math.min(2, 1 + over * 0.04);
}

/** Bonus drop chance from over-leveling (0..0.35). */
export function bonusDropChance(
  professionLevel: number,
  requiredLevel: number,
): number {
  if (professionLevel < requiredLevel) return 0;
  return Math.min(0.35, (professionLevel - requiredLevel) * 0.015);
}

export function canUseProfession(
  bag: ProfessionBag | undefined,
  id: ProfessionId,
  requiredLevel: number,
): boolean {
  return getProfession(bag, id).level >= requiredLevel;
}
