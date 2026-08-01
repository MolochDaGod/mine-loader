// ---------------------------------------------------------------------------
// Combat stats — the pure, data-driven foundation for damage resolution.
// ---------------------------------------------------------------------------
// This module is deliberately framework-free: it imports NOTHING (no THREE, no
// Engine, no React) so it can be unit-reasoned about and reused by any layer
// (combat, creatures, modes, UI). It defines the full combat-stat vocabulary
// (health, block, armour, attack, cast) and the bounded math that turns an
// attacker's stats into a DamageInstance and resolves that instance against a
// defender's stats — applying crit, then block, then armour, then health.
//
// Every value is clamped/bounded so malformed or adversarial input can never
// produce NaN/Infinity damage or runaway pools.
// ---------------------------------------------------------------------------

/** The kind of damage dealt. `true` damage ignores block and armour entirely. */
export type DamageType = "physical" | "fire" | "ice" | "poison" | "arcane" | "true";

/**
 * The complete combat-stat sheet for any entity (player, creature, target).
 *
 * Defensive layers are modelled as a POOL + a TOUGHNESS fraction:
 *   - `*Health` is how much raw damage that layer can soak before it breaks.
 *   - `*Toughness` (0..0.9) is the fraction of each incoming hit that layer cuts
 *     while it still has pool left. Block is consumed first, then armour, then
 *     the remainder hits `health`.
 */
export interface CombatStats {
  /** Hit points. `health` is current, `maxHealth` the ceiling. */
  maxHealth: number;
  health: number;
  /** Shield/block pool absorbed before the shield breaks. */
  blockHealth: number;
  /** Fraction (0..0.9) of an incoming hit cut while the block holds. */
  blockToughness: number;
  /** Armour durability pool absorbed before the armour breaks. */
  armourHealth: number;
  /** Fraction (0..0.9) of an incoming hit cut while the armour holds. */
  armourToughness: number;
  /** Base damage per attack before crit. */
  attackDamage: number;
  /** Crit chance, 0..1. */
  attackCrit: number;
  /** Crit damage multiplier (>= 1). */
  critMult: number;
  /** Attacks per second (informational; weapons own their own cadence gate). */
  attackSpeed: number;
  /** Splash radius (voxels) for area attacks; 0 = single target. */
  attackArea: number;
  /** Seconds to charge a cast (spell/ability). */
  castTimer: number;
  /** Area-of-effect radius (voxels) for casts. */
  castArea: number;
}

/** Hard caps so no single stat can blow up the simulation. */
export const STAT_CAPS = {
  health: 1_000_000,
  pool: 1_000_000,
  toughness: 0.9,
  attackDamage: 1_000_000,
  critMult: 100,
  attackSpeed: 100,
  area: 256,
  castTimer: 600,
} as const;

const clamp = (v: number, lo: number, hi: number): number =>
  !Number.isFinite(v) ? lo : v < lo ? lo : v > hi ? hi : v;

/** Clamp every field of a stat sheet into its legal, finite range. */
export function clampStats(s: CombatStats): CombatStats {
  const maxHealth = clamp(s.maxHealth, 0, STAT_CAPS.health);
  return {
    maxHealth,
    health: clamp(s.health, 0, maxHealth),
    blockHealth: clamp(s.blockHealth, 0, STAT_CAPS.pool),
    blockToughness: clamp(s.blockToughness, 0, STAT_CAPS.toughness),
    armourHealth: clamp(s.armourHealth, 0, STAT_CAPS.pool),
    armourToughness: clamp(s.armourToughness, 0, STAT_CAPS.toughness),
    attackDamage: clamp(s.attackDamage, 0, STAT_CAPS.attackDamage),
    attackCrit: clamp(s.attackCrit, 0, 1),
    critMult: clamp(s.critMult, 1, STAT_CAPS.critMult),
    attackSpeed: clamp(s.attackSpeed, 0, STAT_CAPS.attackSpeed),
    attackArea: clamp(s.attackArea, 0, STAT_CAPS.area),
    castTimer: clamp(s.castTimer, 0, STAT_CAPS.castTimer),
    castArea: clamp(s.castArea, 0, STAT_CAPS.area),
  };
}

/** A neutral stat sheet (100 hp, no defence, no offence) plus overrides. */
export function defaultCombatStats(overrides?: Partial<CombatStats>): CombatStats {
  const base: CombatStats = {
    maxHealth: 100,
    health: 100,
    blockHealth: 0,
    blockToughness: 0,
    armourHealth: 0,
    armourToughness: 0,
    attackDamage: 0,
    attackCrit: 0,
    critMult: 1.5,
    attackSpeed: 1,
    attackArea: 0,
    castTimer: 0,
    castArea: 0,
  };
  return clampStats({ ...base, ...overrides });
}

/** One discrete packet of incoming damage, produced by an attacker. */
export interface DamageInstance {
  /** Raw amount before the defender's mitigation. */
  amount: number;
  type: DamageType;
  /** Whether this packet rolled a critical hit (for VFX + popups). */
  crit: boolean;
  /** Splash radius (voxels) carried so the hit site can explode/splash. */
  area: number;
  /** Optional tag describing where the damage came from (weapon/spell id). */
  source?: string;
}

/** The result of resolving a DamageInstance against a defender. */
export interface DamageOutcome {
  /** Post-crit amount before mitigation. */
  raw: number;
  /** Amount removed by the block layer. */
  blocked: number;
  /** Amount removed by the armour layer. */
  absorbed: number;
  /** Amount that actually reached health. */
  final: number;
  crit: boolean;
  type: DamageType;
  /** True when this hit dropped the defender to 0 health. */
  lethal: boolean;
  /** Defender health remaining after the hit. */
  remaining: number;
}

/**
 * Roll a fresh DamageInstance from an attacker's stats. The crit roll uses the
 * supplied RNG (defaults to Math.random) so callers can stay deterministic.
 */
export function rollDamage(
  attacker: CombatStats,
  rng: () => number = Math.random,
  opts?: { type?: DamageType; amountMul?: number; source?: string; bonus?: number },
): DamageInstance {
  const crit = rng() < clamp(attacker.attackCrit, 0, 1);
  let amount = (attacker.attackDamage + (opts?.bonus ?? 0)) * (opts?.amountMul ?? 1);
  if (crit) amount *= clamp(attacker.critMult, 1, STAT_CAPS.critMult);
  return {
    amount: clamp(amount, 0, STAT_CAPS.attackDamage),
    type: opts?.type ?? "physical",
    crit,
    area: clamp(attacker.attackArea, 0, STAT_CAPS.area),
    source: opts?.source,
  };
}

/** Build a plain physical DamageInstance from a flat number (no crit/area). */
export function basicInstance(
  amount: number,
  opts?: { type?: DamageType; crit?: boolean; area?: number; source?: string },
): DamageInstance {
  return {
    amount: clamp(amount, 0, STAT_CAPS.attackDamage),
    type: opts?.type ?? "physical",
    crit: opts?.crit ?? false,
    area: clamp(opts?.area ?? 0, 0, STAT_CAPS.area),
    source: opts?.source,
  };
}

/**
 * Resolve an incoming DamageInstance against a defender, MUTATING the defender's
 * pools (blockHealth, armourHealth, health). Order: block → armour → health.
 * `true` damage skips both defensive layers. Returns a full breakdown so the
 * caller can drive popups/effects. All arithmetic is clamped to >= 0.
 */
export function resolveDamage(defender: CombatStats, dmg: DamageInstance): DamageOutcome {
  const raw = clamp(dmg.amount, 0, STAT_CAPS.attackDamage);
  let remaining = raw;
  let blocked = 0;
  let absorbed = 0;

  if (dmg.type !== "true") {
    // Block layer (shield): cut a fraction, but never more than its pool.
    if (defender.blockHealth > 0 && defender.blockToughness > 0 && remaining > 0) {
      const cut = remaining * clamp(defender.blockToughness, 0, STAT_CAPS.toughness);
      blocked = Math.min(cut, defender.blockHealth);
      defender.blockHealth = clamp(defender.blockHealth - blocked, 0, STAT_CAPS.pool);
      remaining -= blocked;
    }
    // Armour layer: same shape, applied to what the block let through.
    if (defender.armourHealth > 0 && defender.armourToughness > 0 && remaining > 0) {
      const cut = remaining * clamp(defender.armourToughness, 0, STAT_CAPS.toughness);
      absorbed = Math.min(cut, defender.armourHealth);
      defender.armourHealth = clamp(defender.armourHealth - absorbed, 0, STAT_CAPS.pool);
      remaining -= absorbed;
    }
  }

  const final = Math.max(0, remaining);
  defender.health = clamp(defender.health - final, 0, STAT_CAPS.health);
  const lethal = defender.health <= 0;

  return {
    raw,
    blocked,
    absorbed,
    final,
    crit: dmg.crit,
    type: dmg.type,
    lethal,
    remaining: defender.health,
  };
}
