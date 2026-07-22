/**
 * Ally "brain": derives a combat ROLE (and its stats) from an NPC ally's
 * loadout — its weapon and skills. This is the data layer behind the team
 * system (player + NPC allies). It is intentionally pure (no THREE, no engine
 * state) so it can be unit-tested headlessly and reused anywhere.
 *
 * The engine (`voxelEngine.ts`) reads `loadoutToStats()` when it builds an ally
 * combat agent, and uses the role/flags to pick behaviour (tank taunts + soaks,
 * melee chases, ranged kites + fires bolts, support heals the team, all can
 * block/dodge by role).
 *
 * Default 4-man party = player + {@link DEFAULT_PARTY_CREW} (tank, ranged, healer).
 */

export type AllyRole = "tank" | "melee" | "ranged" | "support";

/** What an ally carries — the inputs the brain reasons over. */
export interface AllyLoadout {
  name: string;
  /** Primary weapon, e.g. "Iron Sword", "Crossbow", "War Hammer", "Oak Staff". */
  weapon: string;
  /** Learned skills, e.g. ["guard"], ["heal","bless"], ["volley"]. */
  skills: string[];
  /** Optional model scale (presence). */
  scale?: number;
}

/** Resolved combat profile for a role — the single source of truth the engine
 *  reads so behaviour and tuning live in one place. */
export interface AllyRoleStats {
  role: AllyRole;
  /** Max health. Tanks are beefy; ranged/support are fragile. */
  hp: number;
  /** Damage per landed hit (melee) or per bolt (ranged). */
  dmg: number;
  /** Engagement reach — melee swing distance, or firing range for ranged. */
  reach: number;
  /** Move speed (blocks/s). */
  speed: number;
  /** How close a foe must be before this ally breaks off to engage it. */
  aggro: number;
  /** Attack telegraph / wind-up seconds. */
  windup: number;
  /** Fires projectiles at range instead of meleeing. */
  ranged: boolean;
  /** Periodically heals the player + wounded allies instead of pure DPS. */
  heals: boolean;
  /** Pulls foe aggro toward itself (front-line protector). */
  taunts: boolean;
  /** Can raise guard to mitigate incoming damage. */
  blocks: boolean;
  /** Fraction of damage blocked while guard is up (0..1). */
  blockMitigation: number;
  /** Can roll/strafe to fully avoid a hit. */
  dodges: boolean;
  /** Leash radius — how far from the player it will roam to fight. */
  followDist: number;
  /** Friendly body tint so the team reads as allied at a glance. */
  tint: number;
}

const STATS: Record<AllyRole, AllyRoleStats> = {
  // Front-line protector: high HP, draws aggro, blocks hard, modest dodge.
  tank: {
    role: "tank",
    hp: 170,
    dmg: 8,
    reach: 2.4,
    speed: 2.5,
    aggro: 22,
    windup: 0.6,
    ranged: false,
    heals: false,
    taunts: true,
    blocks: true,
    blockMitigation: 0.65,
    dodges: true,
    followDist: 9,
    tint: 0x3f6fb0,
  },
  // Bruiser DPS: fast, hits hard, dodge-first, light block.
  melee: {
    role: "melee",
    hp: 95,
    dmg: 15,
    reach: 2.2,
    speed: 3.1,
    aggro: 26,
    windup: 0.42,
    ranged: false,
    heals: false,
    taunts: false,
    blocks: true,
    blockMitigation: 0.35,
    dodges: true,
    followDist: 13,
    tint: 0x6fa8dc,
  },
  // Kiter: fragile, keeps distance, fires bolts — dodge, no shield.
  ranged: {
    role: "ranged",
    hp: 70,
    dmg: 12,
    reach: 22,
    speed: 2.8,
    aggro: 34,
    windup: 0.5,
    ranged: true,
    heals: false,
    taunts: false,
    blocks: false,
    blockMitigation: 0,
    dodges: true,
    followDist: 15,
    tint: 0x46b39d,
  },
  // Healer: hangs near the team, mends, weak poke — dodge out of AoE.
  support: {
    role: "support",
    hp: 78,
    dmg: 6,
    reach: 16,
    speed: 2.7,
    aggro: 22,
    windup: 0.6,
    ranged: false,
    heals: true,
    taunts: false,
    blocks: false,
    blockMitigation: 0,
    dodges: true,
    followDist: 9,
    tint: 0xd9c25a,
  },
};

/**
 * Canonical 3-crew for 4-man party (player + these).
 * Order: F1 tank/taunt · F2 ranged · F3 healer.
 */
export const DEFAULT_PARTY_CREW: AllyLoadout[] = [
  {
    name: "Bulwark",
    weapon: "War Hammer",
    skills: ["guard", "taunt", "block"],
  },
  {
    name: "Marksman",
    weapon: "Crossbow",
    skills: ["marksman", "snipe", "volley"],
  },
  {
    name: "Mender",
    weapon: "Oak Staff",
    skills: ["heal", "bless", "mend"],
  },
];

/** Place default crew relative to a camp/spawn (x,z) facing +Z toward roost. */
export function placePartyCrew(
  cx: number,
  cz: number,
  spacing = 4,
): Array<AllyLoadout & { x: number; z: number }> {
  // Left tank · right archer · mid-back healer
  const offsets = [
    { x: -spacing, z: 0 },
    { x: spacing, z: 0 },
    { x: 0, z: -spacing * 0.75 },
  ];
  return DEFAULT_PARTY_CREW.map((loadout, i) => {
    const o = offsets[i] ?? { x: 0, z: 0 };
    return { ...loadout, x: cx + o.x, z: cz + o.z };
  });
}

const includesAny = (hay: string, needles: string[]) =>
  needles.some((k) => hay.includes(k));

/** The brain: map weapon + skills onto a combat role. Skills take priority over
 *  the weapon (a sword-carrying medic with a "heal" skill is still a healer),
 *  then the weapon class decides. Falls back to a melee bruiser. */
export function roleFromLoadout(
  weapon: string | undefined,
  skills: string[] | undefined,
): AllyRole {
  const w = (weapon ?? "").toLowerCase();
  const tokens = [w, ...(skills ?? []).map((s) => (s ?? "").toLowerCase())];
  const has = (...keys: string[]) =>
    tokens.some((tok) => includesAny(tok, keys));

  // Support: healing / holy / staff casters.
  if (
    has(
      "heal",
      "holy",
      "cleric",
      "priest",
      "medic",
      "staff",
      "wand",
      "bless",
      "restore",
      "mend",
    )
  )
    return "support";

  // Ranged: bows / crossbows / guns / volley skills.
  if (
    has("bow", "crossbow", "sling", "gun", "volley", "snipe", "ranger", "archer")
  )
    return "ranged";

  // Tank: shields / heavy blunt weapons / guard-taunt skills.
  if (
    has(
      "shield",
      "guard",
      "taunt",
      "defend",
      "bulwark",
      "tank",
      "hammer",
      "mace",
      "maul",
      "warhammer",
    )
  )
    return "tank";

  // Default: melee bruiser (sword / axe / dagger / unknown).
  return "melee";
}

/** Stats for a role. */
export function roleStats(role: AllyRole): AllyRoleStats {
  return STATS[role];
}

/** Convenience: loadout → resolved combat stats in one step. */
export function loadoutToStats(loadout: AllyLoadout): AllyRoleStats {
  return STATS[roleFromLoadout(loadout.weapon, loadout.skills)];
}

/** Human-readable role label for HUD/codex. */
export function roleLabel(role: AllyRole): string {
  return role === "tank"
    ? "Guardian"
    : role === "ranged"
      ? "Marksman"
      : role === "support"
        ? "Healer"
        : "Fighter";
}
