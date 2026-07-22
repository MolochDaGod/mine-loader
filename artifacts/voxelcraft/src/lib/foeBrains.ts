/**
 * Foe AI brain — pure data layer for enemy combat profiles (mirrors allyRoles).
 *
 * Best practices for voxel combat AI:
 * 1. Role from loadout/name tokens (not hard-coded per spawn)
 * 2. Stage-scaled boss telegraphs (windup/reach/aggro)
 * 3. Anim style drives clip pack (sword / punch / magic / bow)
 * 4. Unit-testable without THREE
 */

export type FoeRole = "swarm" | "bruiser" | "skirmisher" | "caster" | "boss";
export type FoeAnimStyle = "sword" | "punch" | "magic" | "bow";

export interface FoeLoadout {
  name: string;
  /** Optional weapon / model key hints */
  weapon?: string;
  /** Creator customId or archetype tag */
  archetype?: string;
  isBoss?: boolean;
  /** 1..3 enrage ladder */
  stage?: number;
}

export interface FoeBrainStats {
  role: FoeRole;
  hp: number;
  dmg: number;
  reach: number;
  speed: number;
  aggro: number;
  windup: number;
  recover: number;
  staggerMax: number;
  /** Prefer kite (skirmisher) vs rush (swarm/bruiser) */
  prefersKite: boolean;
  /** Cast telegraphs (caster / boss stage 2+) */
  telegraphs: boolean;
  style: FoeAnimStyle;
  /** Idle wander radius */
  wander: number;
  tint: number;
}

const BASE: Record<FoeRole, Omit<FoeBrainStats, "role" | "style" | "tint">> = {
  swarm: {
    hp: 36,
    dmg: 8,
    reach: 1.9,
    speed: 3.4,
    aggro: 16,
    windup: 0.38,
    recover: 0.45,
    staggerMax: 28,
    prefersKite: false,
    telegraphs: false,
    wander: 6,
  },
  bruiser: {
    hp: 90,
    dmg: 16,
    reach: 2.3,
    speed: 2.6,
    aggro: 18,
    windup: 0.55,
    recover: 0.55,
    staggerMax: 48,
    prefersKite: false,
    telegraphs: false,
    wander: 5,
  },
  skirmisher: {
    hp: 48,
    dmg: 11,
    reach: 14,
    speed: 3.1,
    aggro: 28,
    windup: 0.48,
    recover: 0.6,
    staggerMax: 30,
    prefersKite: true,
    telegraphs: false,
    wander: 10,
  },
  caster: {
    hp: 55,
    dmg: 14,
    reach: 12,
    speed: 2.4,
    aggro: 24,
    windup: 0.7,
    recover: 0.75,
    staggerMax: 32,
    prefersKite: true,
    telegraphs: true,
    wander: 7,
  },
  boss: {
    hp: 420,
    dmg: 22,
    reach: 3.2,
    speed: 2.8,
    aggro: 36,
    windup: 0.85,
    recover: 0.7,
    staggerMax: 90,
    prefersKite: false,
    telegraphs: true,
    wander: 4,
  },
};

const includesAny = (hay: string, needles: string[]) =>
  needles.some((k) => hay.includes(k));

export function roleFromFoeLoadout(loadout: FoeLoadout): FoeRole {
  if (loadout.isBoss) return "boss";
  const bag = [
    loadout.name,
    loadout.weapon,
    loadout.archetype,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (includesAny(bag, ["boss", "king", "dragon", "namma", "usurper", "titan"]))
    return "boss";
  if (includesAny(bag, ["mage", "wizard", "witch", "warlock", "caster", "staff"]))
    return "caster";
  if (includesAny(bag, ["archer", "bow", "crossbow", "ranger", "gun", "marksman"]))
    return "skirmisher";
  if (includesAny(bag, ["brute", "ogre", "golem", "knight", "guard", "heavy", "tank"]))
    return "bruiser";
  if (includesAny(bag, ["zombie", "skeleton", "swarm", "rat", "slime", "goblin", "imp"]))
    return "swarm";
  return "bruiser";
}

export function styleFromFoeLoadout(loadout: FoeLoadout, role: FoeRole): FoeAnimStyle {
  const bag = [loadout.name, loadout.weapon, loadout.archetype]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (includesAny(bag, ["bow", "crossbow", "gun", "archer"])) return "bow";
  if (includesAny(bag, ["staff", "wand", "mage", "magic", "cast"])) return "magic";
  if (includesAny(bag, ["zombie", "fist", "unarmed", "beast"])) return "punch";
  if (role === "caster") return "magic";
  if (role === "skirmisher") return "bow";
  if (role === "swarm") return "punch";
  return "sword";
}

const TINT: Record<FoeRole, number> = {
  swarm: 0x6a8f4e,
  bruiser: 0xa85c3a,
  skirmisher: 0x4a8a9a,
  caster: 0x7a5aab,
  boss: 0xb03030,
};

/**
 * Resolve combat stats for a foe. Boss stage multiplies HP/dmg and shortens windup.
 */
export function foeBrainFromLoadout(loadout: FoeLoadout): FoeBrainStats {
  const role = roleFromFoeLoadout(loadout);
  const style = styleFromFoeLoadout(loadout, role);
  const base = BASE[role];
  const stage = Math.max(1, Math.min(3, loadout.stage ?? 1));
  const stageMul = role === "boss" ? 1 + (stage - 1) * 0.35 : 1;
  const windupScale = role === "boss" ? 1 - (stage - 1) * 0.12 : 1;

  return {
    role,
    style,
    tint: TINT[role],
    hp: Math.round(base.hp * stageMul),
    dmg: Math.round(base.dmg * stageMul),
    reach: base.reach * (role === "boss" && stage >= 2 ? 1.15 : 1),
    speed: base.speed * (role === "boss" && stage >= 3 ? 1.12 : 1),
    aggro: base.aggro,
    windup: Math.max(0.28, base.windup * windupScale),
    recover: base.recover,
    staggerMax: Math.round(base.staggerMax * stageMul),
    prefersKite: base.prefersKite,
    telegraphs: base.telegraphs || (role === "boss" && stage >= 2),
    wander: base.wander,
  };
}

/** Anim clip candidates by style for chase / windup / strike. */
export function foeClipPack(style: FoeAnimStyle): {
  idle: string[];
  run: string[];
  windup: string[];
  strike: string[];
  hit: string[];
  death: string[];
} {
  switch (style) {
    case "bow":
      return {
        idle: ["BowAim", "RifleIdle", "Idle"],
        run: ["RifleRun", "Run", "Walk"],
        windup: ["BowDraw", "BowAim", "RifleIdle"],
        strike: ["BowDraw", "RifleRun", "Punch"],
        hit: ["Hit", "HitReact"],
        death: ["Death"],
      };
    case "magic":
      return {
        idle: ["Idle", "SwordIdle"],
        run: ["Run", "Walk"],
        windup: ["MagicCast", "Cast"],
        strike: ["MagicArea", "MagicCast", "Punch"],
        hit: ["Hit"],
        death: ["Death"],
      };
    case "punch":
      return {
        idle: ["Idle"],
        run: ["Run", "Walk"],
        windup: ["Punch", "Idle"],
        strike: ["Punch", "Kick"],
        hit: ["Hit"],
        death: ["Death"],
      };
    default:
      return {
        idle: ["SwordIdle", "Idle"],
        run: ["SwordRun", "Run", "Walk"],
        windup: ["SwordAttack", "GreatSword"],
        strike: ["SwordAttack", "GreatSword", "Punch"],
        hit: ["Hit"],
        death: ["Death"],
      };
  }
}
