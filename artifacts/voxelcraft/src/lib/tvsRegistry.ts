/**
 * The Voxel Store (https://the-voxel-store.itch.io/) — fleet migration SSOT.
 *
 * All 7 published packs (OBJ+FBX+textures, rigged + anims) are already on CDN:
 *   https://assets.grudge-studio.com/models/voxels/tvs/
 * and short-key GLBs under Mine-Loader public/assets/tvs/.
 *
 * This module is the pure data layer for:
 *  - pack inventory / short catalog keys
 *  - AI brain profiles (maps into foeBrains / allyRoles)
 *  - Bender spell effectIds (vfxgrudge sandbox library: fire/ice/earth/light)
 *
 * Do not invent a second TVS loader — use modelCatalog + TvsUnitLoader paths.
 */

import {
  foeBrainFromLoadout,
  type FoeAnimStyle,
  type FoeBrainStats,
  type FoeLoadout,
  type FoeRole,
} from "./foeBrains";
import {
  loadoutToStats,
  roleFromLoadout,
  type AllyLoadout,
  type AllyRole,
  type AllyRoleStats,
} from "./allyRoles";

/** Stable sandbox effect ids from vfxgrudge / vfxEffectCatalog (bender elements). */
export type BenderEffectId =
  | "fireball"
  | "frost_wave"
  | "ice_lightning_burst"
  | "moon_beam"
  | "fire_aura"
  | "fire_wisps"
  | "earth_surge"
  | "arcane_swirl"
  | "inferno"
  | "getsuga_slash"
  | "chain_lightning";

export const TVS_ITCH_ROOT = "https://the-voxel-store.itch.io/";
export const TVS_CDN_PREFIX = "models/voxels/tvs";
export const TVS_CDN_BASE = `https://assets.grudge-studio.com/${TVS_CDN_PREFIX}`;

export const TVS_PACKS = [
  {
    id: "voxel-cathedral",
    title: "Voxel Cathedral",
    itch: `${TVS_ITCH_ROOT}voxel-cathedral`,
    theme: "holy",
    classHints: ["melee", "magic"] as const,
  },
  {
    id: "voxel-farm",
    title: "Voxel Farm",
    itch: `${TVS_ITCH_ROOT}voxel-farm`,
    theme: "agriculture",
    classHints: ["civilian"] as const,
  },
  {
    id: "voxel-knights",
    title: "Voxel Knights",
    itch: `${TVS_ITCH_ROOT}voxel-knights`,
    theme: "fortress",
    classHints: ["melee", "ranged"] as const,
  },
  {
    id: "voxel-palace",
    title: "Voxel Palace",
    itch: `${TVS_ITCH_ROOT}voxel-palace`,
    theme: "royalty",
    classHints: ["melee", "civilian"] as const,
  },
  {
    id: "voxel-rangers",
    title: "Voxel Rangers",
    itch: `${TVS_ITCH_ROOT}voxel-rangers`,
    theme: "wild",
    classHints: ["ranged"] as const,
  },
  {
    id: "voxel-village",
    title: "Voxel Village",
    itch: `${TVS_ITCH_ROOT}voxel-village`,
    theme: "economy",
    classHints: ["civilian"] as const,
  },
  {
    id: "voxel-wizards",
    title: "Voxel Wizards",
    itch: `${TVS_ITCH_ROOT}voxel-wizards`,
    theme: "arcane",
    classHints: ["magic"] as const,
  },
] as const;

export type TvsPackId = (typeof TVS_PACKS)[number]["id"];

/** Catalog short key → R2 character GLB (author pack path). */
export function tvsCharacterCdnKey(catalogKey: string): string | null {
  const unitId = Object.entries(TVS_UNIT_TO_CATALOG).find(([, k]) => k === catalogKey)?.[0];
  if (!unitId) return null;
  const pack = TVS_PACKS.find((p) => unitId === p.id || unitId.startsWith(`${p.id}-`))?.id;
  if (!pack) return null;
  return `${TVS_CDN_PREFIX}/${pack}/characters/${unitId}.glb`;
}

/** Author unitId → Mine-Loader modelCatalog short key (bake_tvs_packs). */
export const TVS_UNIT_TO_CATALOG: Record<string, string> = {
  "voxel-cathedral-crusader": "crusader",
  "voxel-cathedral-monk": "monk",
  "voxel-cathedral-nun": "nun",
  "voxel-cathedral-priest": "priest",
  "voxel-farm-farmer": "farm_farmer",
  "voxel-farm-farmers-daughter": "farm_daughter",
  "voxel-farm-farm-hand": "farm_hand",
  "voxel-knights-archer": "knight_archer",
  "voxel-knights-captain": "knight_captain",
  "voxel-knights-champion": "knight_champion",
  "voxel-knights-commander": "knight_commander",
  "voxel-knights-knight": "knight",
  "voxel-knights-knight-helm-down": "knight_helm_down",
  "voxel-palace-guard": "palace_guard",
  "voxel-palace-king": "king",
  "voxel-palace-prince": "prince",
  "voxel-palace-princess": "princess",
  "voxel-palace-queen": "queen",
  "voxel-rangers-captain": "ranger_captain",
  "voxel-rangers-hooded": "ranger_hooded",
  "voxel-rangers-hooded-with-stubble": "ranger_hooded_stubble",
  "voxel-rangers-long-hair": "ranger_longhair",
  "voxel-rangers-long-hair-and-beard": "ranger_longhair_beard",
  "voxel-village-barmaid": "village_barmaid",
  "voxel-village-butcher": "village_butcher",
  "voxel-village-chef": "village_chef",
  "voxel-village-jeweller": "village_jeweller",
  "voxel-village-market-woman": "village_market_woman",
  "voxel-village-old-man": "village_old_man",
  "voxel-village-old-woman": "village_old_woman",
  "voxel-village-pub-landlord": "village_pub_landlord",
  "voxel-village-young-man": "village_young_man",
  "voxel-village-young-woman": "village_young_woman",
  "voxel-wizards-master-witch": "master_witch",
  "voxel-wizards-master-wizard": "master_wizard",
  "voxel-wizards-warlock": "warlock",
  "voxel-wizards-witch": "witch",
  "voxel-wizards-wizard": "wizard",
};

/** classHint from unit-roster → combat archetypes */
export type TvsClassHint = "melee" | "ranged" | "magic" | "civilian";

export interface TvsBrainProfile {
  classHint: TvsClassHint;
  foeRole: FoeRole;
  foeStyle: FoeAnimStyle;
  allyRole: AllyRole;
  /** Default bender effect on attack / cast */
  attackEffectId: BenderEffectId;
  /** Secondary / skill effect */
  skillEffectId: BenderEffectId;
  weapon: string;
  skills: string[];
}

/** Brain templates by roster classHint (TVS *.brain.json archetypes). */
export const TVS_BRAIN_BY_CLASS: Record<TvsClassHint, TvsBrainProfile> = {
  melee: {
    classHint: "melee",
    foeRole: "bruiser",
    foeStyle: "sword",
    allyRole: "melee",
    attackEffectId: "getsuga_slash",
    skillEffectId: "earth_surge",
    weapon: "Iron Sword",
    skills: ["guard", "slash"],
  },
  ranged: {
    classHint: "ranged",
    foeRole: "skirmisher",
    foeStyle: "bow",
    allyRole: "ranged",
    attackEffectId: "ice_lightning_burst",
    skillEffectId: "frost_wave",
    weapon: "Longbow",
    skills: ["marksman", "volley"],
  },
  magic: {
    classHint: "magic",
    foeRole: "caster",
    foeStyle: "magic",
    allyRole: "support",
    attackEffectId: "fireball",
    skillEffectId: "inferno",
    weapon: "Oak Staff",
    skills: ["heal", "bolt"],
  },
  civilian: {
    classHint: "civilian",
    foeRole: "swarm",
    foeStyle: "punch",
    allyRole: "support",
    attackEffectId: "arcane_swirl",
    skillEffectId: "moon_beam",
    weapon: "Oak Staff",
    skills: ["mend"],
  },
};

/** Override profiles for specific catalog / unit keys (holy / fire / ice feel). */
const UNIT_BRAIN_OVERRIDES: Record<string, Partial<TvsBrainProfile>> = {
  crusader: {
    foeRole: "bruiser",
    allyRole: "tank",
    attackEffectId: "moon_beam",
    skillEffectId: "fire_aura",
    weapon: "War Hammer",
    skills: ["guard", "taunt", "block"],
  },
  priest: {
    foeRole: "caster",
    allyRole: "support",
    attackEffectId: "moon_beam",
    skillEffectId: "moon_beam",
    weapon: "Oak Staff",
    skills: ["heal", "bless", "mend"],
  },
  monk: {
    foeRole: "caster",
    allyRole: "support",
    attackEffectId: "moon_beam",
    skillEffectId: "arcane_swirl",
  },
  nun: {
    foeRole: "caster",
    allyRole: "support",
    attackEffectId: "moon_beam",
    skillEffectId: "moon_beam",
  },
  wizard: {
    attackEffectId: "fireball",
    skillEffectId: "inferno",
  },
  master_wizard: {
    attackEffectId: "inferno",
    skillEffectId: "chain_lightning",
  },
  warlock: {
    attackEffectId: "inferno",
    skillEffectId: "fire_aura",
  },
  witch: {
    attackEffectId: "frost_wave",
    skillEffectId: "ice_lightning_burst",
  },
  master_witch: {
    attackEffectId: "ice_lightning_burst",
    skillEffectId: "frost_wave",
  },
  knight_champion: {
    allyRole: "tank",
    attackEffectId: "getsuga_slash",
    skillEffectId: "earth_surge",
    weapon: "War Hammer",
    skills: ["guard", "taunt"],
  },
  knight_archer: {
    foeRole: "skirmisher",
    allyRole: "ranged",
    attackEffectId: "ice_lightning_burst",
    skillEffectId: "frost_wave",
    weapon: "Crossbow",
    skills: ["marksman", "volley"],
  },
  ranger_captain: {
    foeRole: "skirmisher",
    allyRole: "ranged",
    attackEffectId: "ice_lightning_burst",
    skillEffectId: "frost_wave",
    weapon: "Longbow",
    skills: ["snipe", "volley"],
  },
  palace_guard: {
    foeRole: "bruiser",
    allyRole: "tank",
    attackEffectId: "getsuga_slash",
    skillEffectId: "earth_surge",
    weapon: "War Hammer",
    skills: ["guard", "taunt"],
  },
};

function normKey(id: string): string {
  return String(id || "")
    .toLowerCase()
    .trim()
    .replace(/^voxel-/, "")
    .replace(/[\s-]+/g, "_");
}

/** Resolve short catalog key from unitId or catalog key. */
export function tvsCatalogKey(unitOrKey: string): string {
  const raw = String(unitOrKey || "").trim();
  if (TVS_UNIT_TO_CATALOG[raw]) return TVS_UNIT_TO_CATALOG[raw];
  // already short
  if (Object.values(TVS_UNIT_TO_CATALOG).includes(raw)) return raw;
  const n = normKey(raw);
  for (const [uid, short] of Object.entries(TVS_UNIT_TO_CATALOG)) {
    if (normKey(uid) === n || short === n) return short;
  }
  return raw;
}

export function tvsClassHintFromKey(unitOrKey: string): TvsClassHint {
  const k = tvsCatalogKey(unitOrKey);
  const bag = k.toLowerCase();
  if (
    /wizard|witch|warlock|priest|monk|nun|mage|magic/.test(bag)
  )
    return "magic";
  if (/archer|ranger|bow/.test(bag)) return "ranged";
  if (
    /farmer|farm_|village_|barmaid|butcher|chef|jeweller|market|landlord|young_|old_|king|queen|prince|princess/.test(
      bag,
    )
  )
    return "civilian";
  return "melee";
}

export function tvsBrainProfile(unitOrKey: string): TvsBrainProfile {
  const key = tvsCatalogKey(unitOrKey);
  const hint = tvsClassHintFromKey(key);
  const base = { ...TVS_BRAIN_BY_CLASS[hint] };
  const o = UNIT_BRAIN_OVERRIDES[key];
  return o ? { ...base, ...o } : base;
}

/** Foe brain for a TVS model key / unitId (extends foeBrains with TVS tokens). */
export function tvsFoeBrain(
  unitOrKey: string,
  opts?: { isBoss?: boolean; stage?: number },
): FoeBrainStats & { effectId: BenderEffectId; skillEffectId: BenderEffectId } {
  const prof = tvsBrainProfile(unitOrKey);
  const loadout: FoeLoadout = {
    name: unitOrKey,
    archetype: prof.classHint,
    weapon: prof.weapon,
    isBoss: opts?.isBoss,
    stage: opts?.stage,
  };
  // Seed bag with TVS tokens so roleFromFoeLoadout sees wizard/ranger/knight
  const seeded: FoeLoadout = {
    ...loadout,
    name: `${unitOrKey} ${prof.foeRole} ${prof.foeStyle} ${prof.classHint}`,
  };
  const brain = foeBrainFromLoadout(seeded);
  // Force profile style when name tokens are ambiguous (civilian)
  return {
    ...brain,
    role: opts?.isBoss ? "boss" : prof.foeRole,
    style: prof.foeStyle,
    effectId: prof.attackEffectId,
    skillEffectId: prof.skillEffectId,
  };
}

/** Ally loadout for TVS unit as party member. */
export function tvsAllyLoadout(
  unitOrKey: string,
  name?: string,
): AllyLoadout & { effectId: BenderEffectId } {
  const prof = tvsBrainProfile(unitOrKey);
  const key = tvsCatalogKey(unitOrKey);
  return {
    name: name || key,
    weapon: prof.weapon,
    skills: prof.skills,
    model: key,
    effectId: prof.attackEffectId,
  };
}

export function tvsAllyStats(unitOrKey: string): AllyRoleStats {
  return loadoutToStats(tvsAllyLoadout(unitOrKey));
}

export function tvsAllyRole(unitOrKey: string): AllyRole {
  return roleFromLoadout(
    tvsAllyLoadout(unitOrKey).weapon,
    tvsAllyLoadout(unitOrKey).skills,
  );
}

/** Weapon skill id → bender effect (fleet sandbox). */
export const WEAPON_SKILL_BENDER_EFFECT: Record<string, BenderEffectId> = {
  std_slash: "getsuga_slash",
  combo_cleave: "getsuga_slash",
  move_lunge: "earth_surge",
  unique_guard_break: "earth_surge",
  unique_whirl: "getsuga_slash",
  class_bulwark: "fire_aura",
  ult_execute: "inferno",
  std_shot: "ice_lightning_burst",
  combo_multishot: "frost_wave",
  move_retreat: "frost_wave",
  unique_pierce: "ice_lightning_burst",
  unique_rain: "frost_wave",
  class_focus: "moon_beam",
  ult_snipe: "ice_lightning_burst",
  std_bolt: "fireball",
  combo_frost: "frost_wave",
  move_blink: "arcane_swirl",
  unique_barrier: "fire_aura",
  unique_nova: "inferno",
  class_mend: "moon_beam",
  ult_meteor: "inferno",
};

/** Colors for lightweight THREE particle deploy (matches vfxEffectCatalog). */
export const BENDER_EFFECT_COLORS: Record<
  BenderEffectId,
  { primary: number; secondary: number[]; flash: number }
> = {
  fireball: { primary: 0xff6a1e, secondary: [0xff6a1e, 0xffc23c, 0xff3b14], flash: 0xff8a2a },
  frost_wave: { primary: 0x9fdcff, secondary: [0x9fdcff, 0xffffff, 0x6ab0ff], flash: 0xc8ecff },
  ice_lightning_burst: {
    primary: 0x9fdcff,
    secondary: [0x9fdcff, 0x7ec8ff, 0xffffff],
    flash: 0xd0f0ff,
  },
  moon_beam: { primary: 0xd0e8ff, secondary: [0xd0e8ff, 0xffffff, 0xa0c8ff], flash: 0xf0f8ff },
  fire_aura: { primary: 0xff5510, secondary: [0xff5510, 0xff9040, 0xff3b14], flash: 0xff7020 },
  fire_wisps: { primary: 0xff9040, secondary: [0xff9040, 0xffc23c, 0xff6a1e, 0xffe08a], flash: 0xffd080 },
  earth_surge: { primary: 0x8b6914, secondary: [0x8b6914, 0xc4a35a, 0x5a4020], flash: 0xd4b060 },
  arcane_swirl: { primary: 0xb070ff, secondary: [0xb070ff, 0xe0c0ff, 0x7040c0], flash: 0xd0a0ff },
  inferno: { primary: 0xff6a1e, secondary: [0xff6a1e, 0xffd24a, 0xff3b14, 0x4a4a4a], flash: 0xfff0b0 },
  getsuga_slash: { primary: 0x7dd3fc, secondary: [0x7dd3fc, 0xffffff, 0x4aa8ff], flash: 0xc8eeff },
  chain_lightning: { primary: 0x7ec8ff, secondary: [0x7ec8ff, 0xffffff, 0x40a0ff], flash: 0xe0f4ff },
};

/** Inventory snapshot for agents / docs (CDN catalog stats 2026-07). */
export const TVS_INVENTORY_STATS = {
  packs: 7,
  characters: 38,
  animals: 12,
  environment: 87,
  props: 64,
  animations: 75,
  textures: 199,
  files: 880,
  source: TVS_ITCH_ROOT,
  cdn: TVS_CDN_BASE,
} as const;
