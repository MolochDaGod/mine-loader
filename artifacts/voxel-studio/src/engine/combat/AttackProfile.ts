// ---------------------------------------------------------------------------
// AttackProfile — the shared, data-driven description of HOW an entity attacks.
// ---------------------------------------------------------------------------
// Framework-free (imports only the pure stats module). Every living entity that
// can deal damage — creatures, hostile NPCs, allies, bosses — carries an
// AttackProfile describing the DELIVERY of a strike (melee reach vs ranged bolt,
// reach, cadence, splash, and which effects to play). The NUMBERS that vary per
// hit (crit roll, crit multiplier) come from the attacker's CombatStats, so a
// single profile scales with whatever stat sheet the entity was spawned with.
//
// This keeps the "what" (stats) separate from the "how" (profile): tuning an
// entity's damage is a stats change; changing its attack STYLE is a profile
// change. The DirectorSystem brokers the actual hit (faction-gated friendly
// fire); the profile only shapes the packet + visuals.
// ---------------------------------------------------------------------------

import { basicInstance, type CombatStats, type DamageInstance, type DamageType } from "./stats";

export type AttackKind = "melee" | "ranged";

export interface AttackProfile {
  kind: AttackKind;
  /** Distance (voxels) at which the attacker can land/launch a strike. */
  range: number;
  /** Base damage per hit, before crit + the defender's mitigation. */
  damage: number;
  /** Seconds between attacks (the attacker's strike cadence). */
  cooldown: number;
  /** Damage school. `true` ignores block + armour. Default "physical". */
  damageType?: DamageType;
  /** Splash radius (voxels); 0 = single target. */
  area?: number;
  /** Ranged only: bolt travel speed (voxels/s). The hit resolves instantly
   *  (hitscan); the speed only informs the visual tracer's read. */
  projectileSpeed?: number;
  /** Effect spawned at the attacker on the swing/shot. Defaults: melee "swing",
   *  ranged "muzzle". */
  swingEffect?: string;
  /** Effect spawned at the impact point. Default "hit". */
  impactEffect?: string;
}

const clamp01 = (v: number): number => (!Number.isFinite(v) ? 0 : v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Build the DamageInstance for one swing of `profile`, rolling crit from the
 * attacker's CombatStats with the supplied RNG (defaults to Math.random) so
 * callers can stay deterministic. All magnitudes are clamped inside
 * `basicInstance`, so a malformed profile can never produce NaN/Infinity damage.
 */
export function attackInstance(
  profile: AttackProfile,
  attacker: CombatStats,
  rng: () => number = Math.random,
): DamageInstance {
  const crit = rng() < clamp01(attacker.attackCrit);
  const amount = crit ? profile.damage * Math.max(1, attacker.critMult) : profile.damage;
  return basicInstance(amount, {
    type: profile.damageType ?? "physical",
    crit,
    area: profile.area ?? 0,
    source: "attack",
  });
}
