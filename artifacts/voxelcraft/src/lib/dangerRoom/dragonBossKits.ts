/**
 * God-aspect dragons + Molochy + Namma boss kits for Mine-Loader #/play.
 *
 * Cosmogony:
 *   Molochy (Father Sky) + Namma (Mother Current) made the World.
 *   Three flying dragons = **aspects / masks of Molochy**.
 *   Terror Bringer = **Molochy unmasked** (storm true-blood).
 *   Namma = leviathan ice/water body at Ethereal Falls.
 *
 * Element combat SSOT (VFX + damage + DoTs):
 *   Usurper  → fire   (burn)
 *   Nightmare → poison (DoT blight)
 *   Soul Eater → arcane (stun / void)
 *   Boar     → earth  (physical push + brief stun)
 *   Molochy  → storm  (shock + lightning AoE)
 *   Namma    → ice    (freeze / frost DoT)
 */

export type BossAspectId =
  | "usurper"
  | "nightmare"
  | "soul_eater"
  | "boar"
  | "terror_bringer"
  | "namma";

/** Combat + VFX element */
export type BossElement =
  | "fire"
  | "poison"
  | "arcane"
  | "earth"
  | "storm"
  | "ice";

export type BossStatusId =
  | "none"
  | "burn"
  | "poison"
  | "stun"
  | "freeze"
  | "shock";

export type AttackKind = "physical" | "projectile" | "aoe" | "breath";

export interface BossHotZone {
  id: string;
  label: string;
  offset: [number, number, number];
  radius: number;
  damageMult: number;
  focusPriority: number;
  color: number;
}

export interface BossAbility {
  id: string;
  name: string;
  kind: AttackKind;
  /** Direct hit damage */
  damage: number;
  status: BossStatusId;
  /** Status duration (s) */
  statusDuration: number;
  /** DoT per second while status active */
  statusDps: number;
  /** Horizontal push impulse on hit */
  pushback: number;
  /** Hard stun lock (s) — stacks with status stun */
  stun: number;
  /** Prefer engage distance for this ability */
  range: number;
  /** AoE / breath radius (0 for pure single-target physical) */
  aoeRadius: number;
  /** Wind-up before impact (telegraph) */
  telegraph: number;
  /** Projectile flight speed (m/s) when kind=projectile */
  projectileSpeed: number;
  /** Weight in random pick (relative) */
  weight: number;
}

export interface BossKit {
  id: BossAspectId;
  /** Short codename (mesh / bank) */
  shortName: string;
  /** Full HUD name */
  label: string;
  /** Lore title under the name */
  epithet: string;
  /** Aspect of which primordial */
  aspectOf: "molochy" | "namma" | "self";
  element: BossElement;
  elementLabel: string;
  baseHp: number;
  bodyRadius: number;
  bodyHalfH: number;
  idealRange: number;
  aggroM: number;
  flightAlt: number;
  cadence: [number, number];
  color: number;
  emissive: number;
  contactDmg: number;
  style: "melee" | "ranged" | "tank";
  hotZones: BossHotZone[];
  abilities: BossAbility[];
  /** Arena spacing hint (m from roost center when multi-spawn) */
  arenaSpacing: number;
}

const zones = (
  rows: Array<[string, string, number, number, number, number, number, number, number?]>,
): BossHotZone[] =>
  rows.map(([id, label, x, y, z, r, mult, prio, color]) => ({
    id,
    label,
    offset: [x, y, z],
    radius: r,
    damageMult: mult,
    focusPriority: prio,
    color: color ?? 0x22d3ee,
  }));

export const ELEMENT_COLORS: Record<BossElement, number> = {
  fire: 0xef4444,
  poison: 0x84cc16,
  arcane: 0xa855f7,
  earth: 0xa8a29e,
  storm: 0xfacc15,
  ice: 0x38bdf8,
};

export const DRAGON_BOSS_KITS: Record<BossAspectId, BossKit> = {
  /* ── Aspect of Molochy: Solar War (Fire) ─────────────────────────── */
  usurper: {
    id: "usurper",
    shortName: "Usurper",
    label: "Usurper — Aspect of Molochy",
    epithet: "Solar War · Fire wrath of the vault",
    aspectOf: "molochy",
    element: "fire",
    elementLabel: "Fire",
    baseHp: 9000,
    bodyRadius: 2.4,
    bodyHalfH: 3.6,
    idealRange: 14,
    aggroM: 58,
    flightAlt: 5,
    cadence: [1.9, 3.1],
    color: 0xef4444,
    emissive: 0x7f1d1d,
    contactDmg: 16,
    style: "melee",
    arenaSpacing: 22,
    hotZones: zones([
      ["horn", "Solar Horns", 0, 4.2, 2.6, 0.9, 1.45, 90, 0xfbbf24],
      ["throat", "Flame Throat", 0, 2.6, 3.4, 1.0, 1.65, 100, 0xf97316],
      ["chest", "Furnace Chest", 0, 2.0, 0.4, 1.45, 1.0, 50, 0xef4444],
      ["tail", "Ember Tail", 0, 1.2, -5.8, 0.95, 1.15, 40, 0xfb923c],
    ]),
    abilities: [
      {
        id: "solar_claw",
        name: "Solar Claw",
        kind: "physical",
        damage: 18,
        status: "burn",
        statusDuration: 3.5,
        statusDps: 4,
        pushback: 14,
        stun: 0.15,
        range: 6,
        aoeRadius: 0,
        telegraph: 0.45,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "magma_orb",
        name: "Magma Orb",
        kind: "projectile",
        damage: 14,
        status: "burn",
        statusDuration: 4,
        statusDps: 5,
        pushback: 6,
        stun: 0,
        range: 28,
        aoeRadius: 2.2,
        telegraph: 0.55,
        projectileSpeed: 22,
        weight: 3,
      },
      {
        id: "furnace_bloom",
        name: "Furnace Bloom",
        kind: "aoe",
        damage: 22,
        status: "burn",
        statusDuration: 5,
        statusDps: 6,
        pushback: 18,
        stun: 0.25,
        range: 12,
        aoeRadius: 9,
        telegraph: 0.9,
        projectileSpeed: 0,
        weight: 2,
      },
      {
        id: "flame_breath",
        name: "Flame Breath",
        kind: "breath",
        damage: 12,
        status: "burn",
        statusDuration: 3,
        statusDps: 7,
        pushback: 8,
        stun: 0,
        range: 16,
        aoeRadius: 5,
        telegraph: 0.7,
        projectileSpeed: 0,
        weight: 2,
      },
    ],
  },

  /* ── Aspect of Molochy: Winter Veil (Poison blight) ──────────────── */
  nightmare: {
    id: "nightmare",
    shortName: "The Nightmare",
    label: "The Nightmare — Aspect of Molochy",
    epithet: "Winter Veil · dream-blight poison of the high air",
    aspectOf: "molochy",
    element: "poison",
    elementLabel: "Poison",
    baseHp: 8500,
    bodyRadius: 2.2,
    bodyHalfH: 3.3,
    idealRange: 16,
    aggroM: 52,
    flightAlt: 4.5,
    cadence: [2.2, 3.8],
    color: 0x84cc16,
    emissive: 0x365314,
    contactDmg: 14,
    style: "ranged",
    arenaSpacing: 24,
    hotZones: zones([
      ["head", "Dream Crown", 0, 3.9, 2.9, 1.05, 1.5, 95, 0xa3e635],
      ["belly", "Blight Core", 0, 1.4, 0.6, 1.55, 1.75, 100, 0x65a30d],
      ["chest", "Veil Plates", 0, 2.2, 0.2, 1.35, 0.9, 45, 0x84cc16],
    ]),
    abilities: [
      {
        id: "venom_claw",
        name: "Venom Claw",
        kind: "physical",
        damage: 12,
        status: "poison",
        statusDuration: 6,
        statusDps: 5,
        pushback: 8,
        stun: 0.1,
        range: 5.5,
        aoeRadius: 0,
        telegraph: 0.4,
        projectileSpeed: 0,
        weight: 2,
      },
      {
        id: "blight_spit",
        name: "Blight Spit",
        kind: "projectile",
        damage: 11,
        status: "poison",
        statusDuration: 7,
        statusDps: 6,
        pushback: 4,
        stun: 0,
        range: 30,
        aoeRadius: 2.5,
        telegraph: 0.5,
        projectileSpeed: 18,
        weight: 4,
      },
      {
        id: "miasma_cloud",
        name: "Miasma Cloud",
        kind: "aoe",
        damage: 10,
        status: "poison",
        statusDuration: 8,
        statusDps: 7,
        pushback: 5,
        stun: 0.2,
        range: 14,
        aoeRadius: 10,
        telegraph: 1.0,
        projectileSpeed: 0,
        weight: 2,
      },
      {
        id: "veil_scream",
        name: "Veil Scream",
        kind: "breath",
        damage: 9,
        status: "poison",
        statusDuration: 5,
        statusDps: 4,
        pushback: 10,
        stun: 0.35,
        range: 14,
        aoeRadius: 6,
        telegraph: 0.65,
        projectileSpeed: 0,
        weight: 2,
      },
    ],
  },

  /* ── Aspect of Molochy: Void Throne (Arcane) ─────────────────────── */
  soul_eater: {
    id: "soul_eater",
    shortName: "Soul Eater",
    label: "Soul Eater — Aspect of Molochy",
    epithet: "Void Throne · arcane hunger between stars",
    aspectOf: "molochy",
    element: "arcane",
    elementLabel: "Arcane",
    baseHp: 9500,
    bodyRadius: 2.3,
    bodyHalfH: 3.5,
    idealRange: 18,
    aggroM: 62,
    flightAlt: 7,
    cadence: [1.7, 2.9],
    color: 0xa855f7,
    emissive: 0x4c1d95,
    contactDmg: 17,
    style: "ranged",
    arenaSpacing: 26,
    hotZones: zones([
      ["maw", "Void Maw", 0, 2.9, 3.5, 1.15, 1.55, 95, 0xc084fc],
      ["heart_core", "Soul Core", 0, 2.5, 0.2, 1.05, 1.9, 110, 0xe879f9],
      ["chest", "Rib Void", 0, 2.1, 0.5, 1.4, 1.0, 50, 0xa855f7],
    ]),
    abilities: [
      {
        id: "void_rake",
        name: "Void Rake",
        kind: "physical",
        damage: 16,
        status: "stun",
        statusDuration: 0.8,
        statusDps: 0,
        pushback: 12,
        stun: 0.55,
        range: 6,
        aoeRadius: 0,
        telegraph: 0.4,
        projectileSpeed: 0,
        weight: 2,
      },
      {
        id: "arcane_bolt",
        name: "Arcane Bolt",
        kind: "projectile",
        damage: 15,
        status: "stun",
        statusDuration: 0.45,
        statusDps: 0,
        pushback: 5,
        stun: 0.35,
        range: 32,
        aoeRadius: 1.8,
        telegraph: 0.45,
        projectileSpeed: 26,
        weight: 4,
      },
      {
        id: "soul_nova",
        name: "Soul Nova",
        kind: "aoe",
        damage: 20,
        status: "stun",
        statusDuration: 1.1,
        statusDps: 0,
        pushback: 20,
        stun: 0.7,
        range: 12,
        aoeRadius: 11,
        telegraph: 0.95,
        projectileSpeed: 0,
        weight: 2,
      },
      {
        id: "fly_fireball",
        name: "Void Fireball",
        kind: "projectile",
        damage: 18,
        status: "none",
        statusDuration: 0,
        statusDps: 0,
        pushback: 10,
        stun: 0.2,
        range: 34,
        aoeRadius: 3.5,
        telegraph: 0.6,
        projectileSpeed: 20,
        weight: 3,
      },
    ],
  },

  /* ── Aspect of Molochy: World-Spine (Earth / physical) ───────────── */
  boar: {
    id: "boar",
    shortName: "Boar Dragon",
    label: "Boar Dragon — Aspect of Molochy",
    epithet: "World-Spine · bulk of the mountain pact",
    aspectOf: "molochy",
    element: "earth",
    elementLabel: "Earth",
    baseHp: 11000,
    bodyRadius: 2.8,
    bodyHalfH: 2.9,
    idealRange: 10,
    aggroM: 48,
    flightAlt: 1.2,
    cadence: [2.0, 3.4],
    color: 0xa8a29e,
    emissive: 0x44403c,
    contactDmg: 20,
    style: "tank",
    arenaSpacing: 20,
    hotZones: zones([
      ["horn", "Tusk Horns", 0, 2.7, 2.7, 1.05, 1.4, 90, 0xd6d3d1],
      ["belly", "Soft Underbelly", 0, 0.95, 0.85, 1.65, 1.7, 100, 0xfafaf9],
      ["chest", "Plate Chest", 0, 2.05, 0.3, 1.55, 0.85, 40, 0x78716c],
    ]),
    abilities: [
      {
        id: "tusk_charge",
        name: "Tusk Charge",
        kind: "physical",
        damage: 24,
        status: "stun",
        statusDuration: 0.9,
        statusDps: 0,
        pushback: 28,
        stun: 0.75,
        range: 8,
        aoeRadius: 0,
        telegraph: 0.55,
        projectileSpeed: 0,
        weight: 4,
      },
      {
        id: "spine_stomp",
        name: "Spine Stomp",
        kind: "aoe",
        damage: 20,
        status: "stun",
        statusDuration: 0.6,
        statusDps: 0,
        pushback: 22,
        stun: 0.5,
        range: 8,
        aoeRadius: 8,
        telegraph: 0.75,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "rock_spit",
        name: "Rock Spit",
        kind: "projectile",
        damage: 14,
        status: "none",
        statusDuration: 0,
        statusDps: 0,
        pushback: 12,
        stun: 0.15,
        range: 22,
        aoeRadius: 2.5,
        telegraph: 0.5,
        projectileSpeed: 16,
        weight: 2,
      },
    ],
  },

  /* ── Primordial: Molochy Father Sky (Storm) ──────────────────────── */
  terror_bringer: {
    id: "terror_bringer",
    shortName: "Molochy",
    label: "Molochy — Father Sky",
    epithet: "Terror Bringer · storm true-blood of the vault",
    aspectOf: "self",
    element: "storm",
    elementLabel: "Storm",
    baseHp: 16000,
    bodyRadius: 3.0,
    bodyHalfH: 4.4,
    idealRange: 16,
    aggroM: 72,
    flightAlt: 9,
    cadence: [1.5, 2.5],
    color: 0xfacc15,
    emissive: 0x854d0e,
    contactDmg: 24,
    style: "melee",
    arenaSpacing: 30,
    hotZones: zones([
      ["head", "Father Crown", 0, 5.1, 3.1, 1.25, 1.5, 95, 0xfde047],
      ["heart_core", "Sky Heart", 0, 3.1, 0.3, 1.25, 1.95, 120, 0xfacc15],
      ["throat", "Storm Throat", 0, 3.6, 2.9, 1.05, 1.65, 100, 0x38bdf8],
    ]),
    abilities: [
      {
        id: "wing_claw",
        name: "Wing Claw",
        kind: "physical",
        damage: 22,
        status: "shock",
        statusDuration: 2,
        statusDps: 3,
        pushback: 16,
        stun: 0.3,
        range: 7,
        aoeRadius: 0,
        telegraph: 0.4,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "lightning_bolt",
        name: "Skybolt",
        kind: "projectile",
        damage: 20,
        status: "shock",
        statusDuration: 2.5,
        statusDps: 4,
        pushback: 8,
        stun: 0.4,
        range: 36,
        aoeRadius: 2,
        telegraph: 0.5,
        projectileSpeed: 40,
        weight: 3,
      },
      {
        id: "tempest_ring",
        name: "Tempest Ring",
        kind: "aoe",
        damage: 26,
        status: "shock",
        statusDuration: 3,
        statusDps: 5,
        pushback: 24,
        stun: 0.55,
        range: 14,
        aoeRadius: 12,
        telegraph: 1.05,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "storm_breath",
        name: "Storm Breath",
        kind: "breath",
        damage: 16,
        status: "shock",
        statusDuration: 2,
        statusDps: 4,
        pushback: 14,
        stun: 0.25,
        range: 18,
        aoeRadius: 6.5,
        telegraph: 0.7,
        projectileSpeed: 0,
        weight: 2,
      },
    ],
  },

  /* ── Primordial: Namma Mother Current (Ice leviathan) ────────────── */
  namma: {
    id: "namma",
    shortName: "Namma",
    label: "Namma — Mother Current",
    epithet: "Leviathan · ice flood that remakes the world",
    aspectOf: "self",
    element: "ice",
    elementLabel: "Ice",
    baseHp: 12000,
    bodyRadius: 3.8,
    bodyHalfH: 3.6,
    idealRange: 20,
    aggroM: 75,
    flightAlt: 0.4,
    cadence: [2.0, 3.5],
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    contactDmg: 20,
    style: "tank",
    arenaSpacing: 28,
    hotZones: zones([
      ["maw", "Abyss Maw", 0, 2.0, 6.2, 1.9, 1.5, 95, 0x7dd3fc],
      ["fin_crest", "Current Crest", 0, 4.8, 0, 1.45, 1.75, 105, 0xbae6fd],
      ["belly", "Deep Belly", 0, -0.4, 1, 2.1, 1.4, 80, 0x0ea5e9],
      ["tail", "Tide Tail", 0, 0.5, -8.5, 1.7, 1.25, 60, 0x67e8f9],
    ]),
    abilities: [
      {
        id: "tail_whip",
        name: "Ice Tail Whip",
        kind: "physical",
        damage: 22,
        status: "freeze",
        statusDuration: 1.4,
        statusDps: 2,
        pushback: 26,
        stun: 0.4,
        range: 10,
        aoeRadius: 4,
        telegraph: 0.55,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "frost_orb",
        name: "Frost Orb",
        kind: "projectile",
        damage: 14,
        status: "freeze",
        statusDuration: 2.2,
        statusDps: 3,
        pushback: 6,
        stun: 0.2,
        range: 30,
        aoeRadius: 2.8,
        telegraph: 0.55,
        projectileSpeed: 16,
        weight: 3,
      },
      {
        id: "big_wave",
        name: "Glacial Wave",
        kind: "aoe",
        damage: 24,
        status: "freeze",
        statusDuration: 2.8,
        statusDps: 4,
        pushback: 22,
        stun: 0.5,
        range: 16,
        aoeRadius: 14,
        telegraph: 1.15,
        projectileSpeed: 0,
        weight: 3,
      },
      {
        id: "rime_breath",
        name: "Rime Breath",
        kind: "breath",
        damage: 13,
        status: "freeze",
        statusDuration: 2,
        statusDps: 3,
        pushback: 10,
        stun: 0.3,
        range: 16,
        aoeRadius: 6,
        telegraph: 0.75,
        projectileSpeed: 0,
        weight: 2,
      },
    ],
  },
};

/** Pick a weighted ability, optionally filtering by range to player. */
export function pickBossAbility(
  kit: BossKit,
  distToPlayer: number,
  rng = Math.random,
): BossAbility {
  const inReach = kit.abilities.filter(
    (a) => distToPlayer <= a.range + kit.bodyRadius + 4 || a.kind === "projectile",
  );
  const pool = inReach.length ? inReach : kit.abilities;
  const total = pool.reduce((s, a) => s + a.weight, 0);
  let r = rng() * total;
  for (const a of pool) {
    r -= a.weight;
    if (r <= 0) return a;
  }
  return pool[pool.length - 1]!;
}

export function parseBossAspect(raw: string | null | undefined): BossAspectId | "all" | null {
  if (!raw) return null;
  const k = raw.toLowerCase().trim().replace(/-/g, "_");
  if (k === "all" || k === "dragons") return "all";
  if (k in DRAGON_BOSS_KITS) return k as BossAspectId;
  // aliases
  if (k === "soul" || k === "void" || k === "arcane") return "soul_eater";
  if (
    k === "terror" ||
    k === "molochy" ||
    k === "father_sky" ||
    k === "fathersky" ||
    k === "sky_father"
  )
    return "terror_bringer";
  if (k === "mother" || k === "leviathan" || k === "current" || k === "mother_current")
    return "namma";
  if (k === "fire" || k === "solar" || k === "usurper_fire") return "usurper";
  if (k === "frost" || k === "ice" || k === "poison" || k === "blight") return "nightmare";
  if (k === "earth" || k === "boar_dragon" || k === "spine") return "boar";
  if (k === "storm" || k === "lightning") return "terror_bringer";
  return null;
}

/** Read boss test intent from hash or search query. */
export function parseDangerRoomQuery(
  hash = typeof location !== "undefined" ? location.hash : "",
  search = typeof location !== "undefined" ? location.search : "",
): { boss: BossAspectId | "all" | null; danger: boolean } {
  const q = new URLSearchParams(search.replace(/^\?/, ""));
  const hi = hash.indexOf("?");
  if (hi >= 0) {
    const hq = new URLSearchParams(hash.slice(hi + 1));
    hq.forEach((v, k) => {
      if (!q.has(k)) q.set(k, v);
    });
  }
  const boss = parseBossAspect(q.get("boss") || q.get("dragon") || q.get("arena"));
  const danger =
    q.get("danger") === "1" ||
    q.get("dangerroom") === "1" ||
    q.get("dr") === "1" ||
    boss != null;
  return { boss, danger };
}

/** Roster blurb for docs / HUD */
export const BOSS_ROSTER_BLURB = `
Three aspects of Molochy (Father Sky): Usurper·Fire, Nightmare·Poison, Soul Eater·Arcane.
Plus Boar Dragon (World-Spine earth). Primordials: Molochy·Storm, Namma Leviathan·Ice.
`.trim();
