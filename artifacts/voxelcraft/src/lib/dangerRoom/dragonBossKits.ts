/**
 * God-aspect dragon + Namma boss kits for Mine-Loader danger-room play tests.
 * Mirrors GrudgeBuilder shared/definitions/dragonBossCombat (slim runtime).
 */

export type BossAspectId =
  | "usurper"
  | "nightmare"
  | "soul_eater"
  | "boar"
  | "terror_bringer"
  | "namma";

export interface BossHotZone {
  id: string;
  label: string;
  /** Local offset from boss root */
  offset: [number, number, number];
  radius: number;
  damageMult: number;
  focusPriority: number;
  color: number;
}

export interface BossKit {
  id: BossAspectId;
  label: string;
  element: string;
  baseHp: number;
  bodyRadius: number;
  bodyHalfH: number;
  idealRange: number;
  aggroM: number;
  flightAlt: number;
  cadence: [number, number];
  /** Tint for stand-in mesh */
  color: number;
  hotZones: BossHotZone[];
  /** Melee damage when boss hits player */
  contactDmg: number;
  /** Preferred attack style for AI */
  style: "melee" | "ranged" | "tank";
}

const zones = (
  rows: Array<[string, string, number, number, number, number, number, number]>,
): BossHotZone[] =>
  rows.map(([id, label, x, y, z, r, mult, prio]) => ({
    id,
    label,
    offset: [x, y, z],
    radius: r,
    damageMult: mult,
    focusPriority: prio,
    color: 0x22d3ee,
  }));

export const DRAGON_BOSS_KITS: Record<BossAspectId, BossKit> = {
  usurper: {
    id: "usurper",
    label: "Usurper — Solar War",
    element: "fire",
    baseHp: 9000,
    bodyRadius: 2.2,
    bodyHalfH: 3.5,
    idealRange: 10,
    aggroM: 55,
    flightAlt: 4,
    cadence: [1.8, 3.2],
    color: 0xef4444,
    contactDmg: 18,
    style: "melee",
    hotZones: zones([
      ["horn", "Solar Horns", 0, 4.2, 2.4, 0.85, 1.45, 90],
      ["throat", "Flame Throat", 0, 2.6, 3.2, 0.95, 1.6, 100],
      ["chest", "Furnace Chest", 0, 2.0, 0.4, 1.4, 1.0, 50],
      ["tail", "Ember Tail", 0, 1.2, -5.5, 0.9, 1.1, 40],
    ]),
  },
  nightmare: {
    id: "nightmare",
    label: "Nightmare — Winter Veil",
    element: "frost",
    baseHp: 8500,
    bodyRadius: 2.0,
    bodyHalfH: 3.2,
    idealRange: 12,
    aggroM: 50,
    flightAlt: 3.5,
    cadence: [2.4, 4.0],
    color: 0x38bdf8,
    contactDmg: 16,
    style: "ranged",
    hotZones: zones([
      ["head", "Dream Crown", 0, 3.8, 2.8, 1.0, 1.5, 95],
      ["belly", "Frost Core", 0, 1.4, 0.6, 1.5, 1.7, 100],
      ["chest", "Ice Plates", 0, 2.2, 0.2, 1.3, 0.9, 45],
    ]),
  },
  soul_eater: {
    id: "soul_eater",
    label: "Soul Eater — Void Throne",
    element: "shadow",
    baseHp: 9500,
    bodyRadius: 2.1,
    bodyHalfH: 3.4,
    idealRange: 14,
    aggroM: 60,
    flightAlt: 6,
    cadence: [1.6, 2.8],
    color: 0x7c3aed,
    contactDmg: 20,
    style: "ranged",
    hotZones: zones([
      ["maw", "Void Maw", 0, 2.8, 3.4, 1.1, 1.55, 95],
      ["heart_core", "Soul Core", 0, 2.4, 0.2, 1.0, 1.85, 110],
      ["chest", "Rib Void", 0, 2.0, 0.5, 1.35, 1.0, 50],
    ]),
  },
  boar: {
    id: "boar",
    label: "Boar Dragon — World-Spine",
    element: "earth",
    baseHp: 11000,
    bodyRadius: 2.6,
    bodyHalfH: 2.8,
    idealRange: 8,
    aggroM: 45,
    flightAlt: 0.5,
    cadence: [2.0, 3.5],
    color: 0x78716c,
    contactDmg: 22,
    style: "tank",
    hotZones: zones([
      ["horn", "Tusk Horns", 0, 2.6, 2.6, 1.0, 1.4, 90],
      ["belly", "Soft Underbelly", 0, 0.9, 0.8, 1.6, 1.65, 100],
      ["chest", "Plate Chest", 0, 2.0, 0.3, 1.5, 0.85, 40],
    ]),
  },
  terror_bringer: {
    id: "terror_bringer",
    label: "Terror Bringer — Molochy Unmasked",
    element: "apocalypse",
    baseHp: 16000,
    bodyRadius: 2.8,
    bodyHalfH: 4.2,
    idealRange: 12,
    aggroM: 70,
    flightAlt: 8,
    cadence: [1.5, 2.6],
    color: 0xfacc15,
    contactDmg: 28,
    style: "melee",
    hotZones: zones([
      ["head", "Father Crown", 0, 5.0, 3.0, 1.2, 1.5, 95],
      ["heart_core", "Sky Heart", 0, 3.0, 0.3, 1.2, 1.9, 120],
      ["throat", "Storm Throat", 0, 3.5, 2.8, 1.0, 1.6, 100],
    ]),
  },
  namma: {
    id: "namma",
    label: "Namma — Mother Current",
    element: "water",
    baseHp: 12000,
    bodyRadius: 3.5,
    bodyHalfH: 4.0,
    idealRange: 18,
    aggroM: 70,
    flightAlt: -0.5,
    cadence: [2.0, 3.6],
    color: 0x22d3ee,
    contactDmg: 24,
    style: "tank",
    hotZones: zones([
      ["maw", "Abyss Maw", 0, 2.0, 6, 1.8, 1.5, 95],
      ["fin_crest", "Current Crest", 0, 5.0, 0, 1.4, 1.7, 105],
      ["belly", "Deep Belly", 0, -0.5, 1, 2.0, 1.35, 80],
      ["tail", "Tide Tail", 0, 0.5, -8, 1.6, 1.2, 60],
    ]),
  },
};

export function parseBossAspect(raw: string | null | undefined): BossAspectId | "all" | null {
  if (!raw) return null;
  const k = raw.toLowerCase().trim().replace(/-/g, "_");
  if (k === "all" || k === "dragons") return "all";
  if (k in DRAGON_BOSS_KITS) return k as BossAspectId;
  // aliases
  if (k === "soul" || k === "void") return "soul_eater";
  if (k === "terror" || k === "molochy") return "terror_bringer";
  if (k === "mother" || k === "leviathan" || k === "current") return "namma";
  if (k === "fire" || k === "solar") return "usurper";
  if (k === "frost" || k === "ice") return "nightmare";
  if (k === "earth" || k === "boar_dragon") return "boar";
  return null;
}

/** Read boss test intent from hash or search query. */
export function parseDangerRoomQuery(
  hash = typeof location !== "undefined" ? location.hash : "",
  search = typeof location !== "undefined" ? location.search : "",
): { boss: BossAspectId | "all" | null; danger: boolean } {
  const q = new URLSearchParams(search.replace(/^\?/, ""));
  // hash router: #/play?boss=usurper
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
