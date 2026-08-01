// ---------------------------------------------------------------------------
// Data-driven boss definitions.
// ---------------------------------------------------------------------------
// A boss fight is described by data, not code: which creature is the boss, how
// its HP bar reads, how its telegraphed ground slam behaves, and an ordered list
// of phases (each exposing weak-point cores + summoning adds). The generic
// `bossFightMode(def)` factory in `bossFight.ts` interprets one of these defs, so
// new bosses are added by registering a `BossDef` here — never by editing the
// mode logic. Each boss creature carries FACTION.BOSS so the DirectorSystem
// brokers its hostility through the faction matrix like any other combatant.
// ---------------------------------------------------------------------------

/** One reinforcement wave a phase summons around the boss when it is entered. */
export interface BossAdd {
  /** CreatureDef id to spawn (e.g. "swarmling", "invader-soldier"). */
  defId: string;
  /** How many to spawn (capped by the spawner). */
  count: number;
  /** Scatter radius around the boss. */
  radius: number;
}

/** A boss phase, entered as the boss's HP fraction crosses evenly-spaced
 *  thresholds (phase i of n is active while frac > (n - i) / n). */
export interface BossPhase {
  /** Shootable weak-point cores exposed when this phase begins. */
  cores: number;
  /** True damage dealt to the boss when all of this phase's cores are cleared. */
  staggerDamage: number;
  /** Reinforcement waves summoned when this phase begins. */
  adds: BossAdd[];
}

/** Optional fire-breath attack: the boss locks the player's position, sweeps a
 *  visible spline of flame from its maw to that point, and burns the area. */
export interface BossBreath {
  /** Max distance (voxels) at which the boss will open its maw. */
  range: number;
  /** Damage to the player if still inside `burnRadius` when the breath lands. */
  damage: number;
  /** Radius (voxels) around the locked point that the breath scorches. */
  burnRadius: number;
  /** Seconds between breath attacks. */
  cooldown: number;
  /** Seconds of warning glow at the locked point before the flame lands. */
  telegraph: number;
  /** Flame colour (hex int). */
  color: number;
}

/** A complete, data-driven boss encounter. */
export interface BossDef {
  /** Full mode id (e.g. "boss-fight"); the registered ModeDef uses this verbatim. */
  id: string;
  /** Player-facing mode label. */
  label: string;
  /** Player-facing mode description. */
  description: string;
  /** CreatureDef id spawned as the boss (its `hp` drives the HP-bar maximum). */
  creatureId: string;
  /** How far ahead of the arena origin (+Z) the boss spawns. */
  spawnZ: number;
  /** Boss HP-bar colour (hex string for the HUD). */
  hpBarColor: string;
  /** Telegraphed ground-slam tuning. */
  slamRadius: number;
  /** Seconds of warning flashes before a slam lands. */
  telegraph: number;
  /** Base slam damage to the player if still inside the ring (scaled by phase + difficulty). */
  slamDamage: number;
  /** Telegraph / impact colour for the slam (hex int). */
  slamColor: number;
  /** Optional ranged fire-breath (see BossBreath); omit for melee-only bosses. */
  breath?: BossBreath;
  /** Phases ordered first (high HP) to last (low HP). */
  phases: BossPhase[];
}

/** Total weak-point cores across all phases — the fixed objective goal. */
export function totalCores(def: BossDef): number {
  return def.phases.reduce((sum, p) => sum + p.cores, 0);
}

// ---------------------------------------------------------------------------
// Built-in bosses. Each reuses an existing animated creature def (all tagged
// FACTION.BOSS in the CreatureRegistry) and tunes its theatrics here.
// ---------------------------------------------------------------------------

/** The original Infernal Colossus — three escalating phases of cores + a legion. */
const infernalColossus: BossDef = {
  id: "boss-fight",
  label: "Boss Fight",
  description:
    "Down a multi-phase boss: destroy its weak-point cores, dodge its slams, and survive.",
  creatureId: "boss",
  spawnZ: 24,
  hpBarColor: "#ff3b5e",
  slamRadius: 3.6,
  telegraph: 0.95,
  slamDamage: 16,
  slamColor: 0xff7a33,
  phases: [
    {
      cores: 3,
      staggerDamage: 24,
      adds: [
        { defId: "swarmling", count: 6, radius: 10 },
        { defId: "invader-soldier", count: 1, radius: 11 },
      ],
    },
    {
      cores: 4,
      staggerDamage: 24,
      adds: [
        { defId: "swarmling", count: 8, radius: 10 },
        { defId: "invader-soldier", count: 2, radius: 11 },
        { defId: "brute", count: 1, radius: 12 },
      ],
    },
    {
      cores: 5,
      staggerDamage: 24,
      adds: [
        { defId: "swarmling", count: 10, radius: 10 },
        { defId: "invader-soldier", count: 3, radius: 11 },
        { defId: "brute", count: 2, radius: 12 },
        { defId: "invader-brute", count: 1, radius: 12 },
      ],
    },
  ],
};

/** Grandmaster duel — fewer adds, faster and harder-hitting slams. */
const karateGrandmaster: BossDef = {
  id: "boss-karate",
  label: "Grandmaster Duel",
  description:
    "Face the Karate Grandmaster: a relentless duelist whose strikes land fast — break its cores between blows.",
  creatureId: "karate-boss",
  spawnZ: 22,
  hpBarColor: "#ff7a5a",
  slamRadius: 3.0,
  telegraph: 0.8,
  slamDamage: 20,
  slamColor: 0xffd24a,
  phases: [
    {
      cores: 2,
      staggerDamage: 22,
      adds: [{ defId: "skeleton", count: 2, radius: 9 }],
    },
    {
      cores: 3,
      staggerDamage: 26,
      adds: [
        { defId: "skeleton", count: 3, radius: 9 },
        { defId: "orc", count: 1, radius: 10 },
      ],
    },
    {
      cores: 4,
      staggerDamage: 30,
      adds: [
        { defId: "skeleton", count: 4, radius: 9 },
        { defId: "orc", count: 2, radius: 10 },
      ],
    },
  ],
};

/** Dragonkin wyrm — wide slams and swarms of drakes. */
const dragonkinWyrm: BossDef = {
  id: "boss-javion",
  label: "Dragonkin Wyrm",
  description:
    "Slay Javion the Dragonkin: sweep-slamming wyrm that calls drakes — shatter its cores and stay mobile.",
  creatureId: "javion",
  spawnZ: 26,
  hpBarColor: "#6ad69a",
  slamRadius: 4.2,
  telegraph: 1.05,
  slamDamage: 18,
  slamColor: 0x6ad69a,
  phases: [
    {
      cores: 3,
      staggerDamage: 24,
      adds: [{ defId: "mini-dragon", count: 3, radius: 12 }],
    },
    {
      cores: 4,
      staggerDamage: 28,
      adds: [
        { defId: "mini-dragon", count: 4, radius: 12 },
        { defId: "drake", count: 1, radius: 13 },
      ],
    },
    {
      cores: 5,
      staggerDamage: 32,
      adds: [
        { defId: "mini-dragon", count: 5, radius: 12 },
        { defId: "drake", count: 2, radius: 13 },
      ],
    },
  ],
};

/** Fire Dragon — an airborne wyrm alternating spline fire-breath with slams. */
const fireDragon: BossDef = {
  id: "boss-fire-dragon",
  label: "Fire Dragon",
  description:
    "Slay the Fire Dragon: dodge its sweeping fire breath and wing slams, and shatter its cores while it circles.",
  creatureId: "fire-dragon",
  spawnZ: 28,
  hpBarColor: "#ff6a2a",
  slamRadius: 4.4,
  telegraph: 1.0,
  slamDamage: 18,
  slamColor: 0xff6a2a,
  breath: {
    range: 34,
    damage: 14,
    burnRadius: 3.2,
    cooldown: 5.5,
    telegraph: 0.9,
    color: 0xff8c2a,
  },
  phases: [
    {
      cores: 3,
      staggerDamage: 26,
      adds: [{ defId: "mini-dragon", count: 3, radius: 12 }],
    },
    {
      cores: 4,
      staggerDamage: 30,
      adds: [
        { defId: "mini-dragon", count: 4, radius: 12 },
        { defId: "evil-wolf", count: 2, radius: 11 },
      ],
    },
    {
      cores: 5,
      staggerDamage: 34,
      adds: [
        { defId: "drake", count: 2, radius: 13 },
        { defId: "evil-wolf", count: 3, radius: 11 },
      ],
    },
  ],
};

/** Every built-in boss, in selection order. */
export const BOSS_DEFS: BossDef[] = [
  infernalColossus,
  karateGrandmaster,
  dragonkinWyrm,
  fireDragon,
];
