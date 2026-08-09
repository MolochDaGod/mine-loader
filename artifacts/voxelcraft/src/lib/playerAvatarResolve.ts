/**
 * Resolve fleet (Builder Postgres) characters → Mine-Loader **Avatar Explorer** plan.
 *
 * SSOT (era=voxel / Realms only — never Warlords grudge6 play body):
 *  1. Guest / empty → box_hero Explorer
 *  2. Race look + portraits → public/assets/models/avatarbaseraces (Avatar Edit 6 races)
 *  3. Mesh → box_hero (animated) OR explicit TVS catalog key — never grudge6 GLB on maps
 *  4. Roster → fleetCharacters.ts GET /api/characters?era=voxel
 *
 * @see voxelRaceCatalog.ts · docs/WARLORDS_VOXEL_BRIDGE.md · docs/VOXEL_PLAY_BEST_PRACTICES.md
 */

import { findModelDef, type ModelDef } from "@workspace/asset-catalog";
import type { FleetCharacter } from "./fleetCharacters";
import {
  getVoxelRaceDefault,
  voxelRaceHeightM,
  voxelRacePortraitUrl,
  voxelRaceTintHex,
} from "./voxelRaceCatalog";

export type AvatarPipeline = "voxel_tvs" | "box_hero";

export interface PlayerAvatarPlan {
  pipeline: AvatarPipeline;
  /** Catalog key for getTemplate / instantiate */
  catalogKey: string;
  modelDef: ModelDef | null;
  /** Optional absolute CDN URL override (TVS/CDN only — not grudge6 player) */
  cdnUrl: string | null;
  raceId: string;
  classId: string;
  displayName: string;
  characterId: string | null;
  /** Role tint when using box_hero / race default */
  tintHex: number;
  /** Beam / VFX palette key */
  vfxRole: string;
  /** Preferred weapon style for anim + skills */
  weaponStyle: "sword" | "bow" | "magic" | "gun" | "unarmed";
  preferThirdPerson: boolean;
  /** SI height from avatarbaseraces defaults (explorer 1.8) */
  heightM: number;
  /** Same-origin race portrait PNG */
  portraitUrl: string;
  /** Avatar Edit AV1 code when race default known */
  avatarCode: string | null;
  /** avatar-human style id */
  avatarId: string | null;
  /** Avatar Edit look blob (skin/shirt/…) for modular heads */
  look: Record<string, unknown> | null;
}

/** Stable guest / offline id — never collides with Builder UUIDs. */
export const GUEST_EXPLORER_ID = "guest_explorer";

/**
 * Default Explorer — guests, empty roster, and proven animated mesh fallback.
 * box_hero ships with Idle/Walk/Run/Attack clips under /assets/characters/.
 */
export function guestExplorerCharacter(
  displayName = "Explorer",
): FleetCharacter {
  return {
    id: GUEST_EXPLORER_ID,
    name: displayName || "Explorer",
    raceId: "explorer",
    classId: "explorer",
    level: 1,
    config: {
      avatarKey: "box_hero",
      pipeline: "box_hero",
      baseId: "explorer",
      guest: true,
      renderPipeline: "voxel",
    },
  };
}

/** classId / config → TVS voxel character key (optional skin override). */
const CLASS_TO_VOXEL: Record<string, string> = {
  warrior: "knight",
  fighter: "knight",
  tank: "knight_champion",
  knight: "knight",
  paladin: "crusader",
  ranger: "ranger_hooded",
  archer: "knight_archer",
  hunter: "ranger_longhair",
  mage: "wizard",
  wizard: "wizard",
  warlock: "warlock",
  witch: "witch",
  cleric: "priest",
  priest: "priest",
  monk: "monk",
  rogue: "ranger_hooded_stubble",
  assassin: "ranger_hooded",
  barbarian: "farm_hand",
  farmer: "farm_farmer",
  explorer: "box_hero",
  // Elf_Free prefabs (CraftPix free pack → characters/elf_free)
  elf: "elf_free",
  fire_elf: "fire_elf",
  ice_elf: "ice_elf",
  firemage: "fire_elf",
  icemage: "ice_elf",
  frost_mage: "ice_elf",
};

const CLASS_WEAPON: Record<string, PlayerAvatarPlan["weaponStyle"]> = {
  warrior: "sword",
  fighter: "sword",
  tank: "sword",
  knight: "sword",
  paladin: "sword",
  ranger: "bow",
  archer: "bow",
  hunter: "bow",
  mage: "magic",
  wizard: "magic",
  warlock: "magic",
  witch: "magic",
  cleric: "magic",
  priest: "magic",
  gunner: "gun",
  rifleman: "gun",
  rogue: "sword",
  barbarian: "sword",
  explorer: "sword",
};

function norm(s: string | undefined | null): string {
  return (s || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
}

function raceFromCharacter(ch: FleetCharacter | null): string {
  if (!ch) return "explorer";
  const raw =
    ch.raceId ||
    (ch.config?.raceId as string) ||
    (ch.config?.race as string) ||
    (ch.config?.avatarRace as string) ||
    "";
  let r = norm(raw);
  // grudge6 prefixes must collapse to paper race (still Explorer mesh)
  if (r.startsWith("wk_") || r === "wk" || r === "western_kingdoms") r = "human";
  if (r.startsWith("brb_") || r === "brb") r = "barbarian";
  if (r.startsWith("orc_")) r = "orc";
  if (r.startsWith("elf_")) r = "elf";
  if (r.startsWith("dwf_") || r.startsWith("dwarf")) r = "dwarf";
  if (r.startsWith("ud_") || r.includes("undead")) r = "undead";
  if (r === "dark_elf" || r === "darkelf") r = "elf";
  if (r === "explorer" || r === "guest") r = "explorer";
  // avatar-human style ids from Avatar Edit
  if (r.startsWith("avatar_")) r = r.slice("avatar_".length);
  return r || "explorer";
}

function classFromCharacter(ch: FleetCharacter | null): string {
  if (!ch) return "explorer";
  return (
    norm(ch.classId) ||
    norm(ch.config?.classId as string) ||
    norm(ch.config?.class as string) ||
    "explorer"
  );
}

function avatarKeyFromConfig(ch: FleetCharacter | null): string | null {
  if (!ch?.config) return null;
  const k =
    ch.config.avatarKey ||
    ch.config.voxelKey ||
    ch.config.modelKey ||
    ch.config.skin;
  return typeof k === "string" && k ? norm(k) : null;
}

/** True if path/url is a grudge6 / Toon RTS kit — banned as Realms player body. */
function isGrudge6Path(path: string | null | undefined): boolean {
  if (!path) return false;
  const p = path.toLowerCase();
  // Elf_Free / free-pack keys contain "elf_" but are NOT grudge6 modular kits
  if (
    p === "elf_free" ||
    p === "fire_elf" ||
    p === "ice_elf" ||
    p.includes("characters/elf_free") ||
    p.includes("models/free/elf")
  ) {
    return false;
  }
  return (
    p.includes("grudge6") ||
    p.includes("toon") ||
    p.includes("rts_toon") ||
    /\/models\/grudge6\//.test(p) ||
    // grudge6 modular race prefixes (path or key) — not free-pack elf_*
    /(?:^|\/|_)(wk_|brb_|dwf_|orc_)/.test(p) ||
    p.includes("elf_characters") ||
    p.includes("ud_characters")
  );
}

function model3dPath(ch: FleetCharacter | null): string | null {
  if (!ch) return null;
  const m =
    (ch as { model3d?: string }).model3d ||
    (ch.config?.model3d as string) ||
    (ch.config?.modelUrl as string);
  if (typeof m !== "string" || !m) return null;
  return m.replace(/^\//, "");
}

function boxHeroPlan(
  base: Omit<
    PlayerAvatarPlan,
    "pipeline" | "catalogKey" | "modelDef" | "cdnUrl"
  >,
): PlayerAvatarPlan {
  const def = findModelDef("box_hero");
  return {
    ...base,
    pipeline: "box_hero",
    catalogKey: "box_hero",
    modelDef: def ?? null,
    cdnUrl: null,
    preferThirdPerson: true,
  };
}

function raceAssistFields(raceId: string): {
  tintHex: number;
  heightM: number;
  portraitUrl: string;
  avatarCode: string | null;
  avatarId: string | null;
  look: Record<string, unknown> | null;
} {
  const def = getVoxelRaceDefault(raceId === "explorer" ? "human" : raceId);
  return {
    tintHex: voxelRaceTintHex(raceId === "explorer" ? null : raceId),
    heightM: voxelRaceHeightM(raceId === "explorer" ? null : raceId),
    portraitUrl: voxelRacePortraitUrl(
      raceId === "explorer" ? "human" : raceId,
    ),
    avatarCode: def?.code ?? null,
    avatarId: def?.avatarId ?? (raceId === "explorer" ? "avatar-explorer" : null),
    look: (def?.look as Record<string, unknown>) ?? null,
  };
}

/**
 * Build load plan for the active fleet character (or guest explorer).
 * Guests and all race names resolve to Explorer mesh pipeline + race assist data.
 */
export function resolvePlayerAvatar(
  ch: FleetCharacter | null | undefined,
): PlayerAvatarPlan {
  const character = ch ?? guestExplorerCharacter();
  const characterId =
    character.id === GUEST_EXPLORER_ID ? null : character.id ?? null;
  const displayName = character.name || "Explorer";
  const raceId = raceFromCharacter(character);
  const classId = classFromCharacter(character);
  const assist = raceAssistFields(raceId);
  // Prefer saved look/tint from character config when present
  const savedLook =
    (character.config?.look as Record<string, unknown>) ||
    (character.config?.voxelLook as Record<string, unknown>) ||
    (character.saveData?.realms as { look?: Record<string, unknown> })?.look ||
    null;
  const tintHex =
    typeof character.config?.tintHex === "number"
      ? (character.config.tintHex as number)
      : assist.tintHex;
  const weaponStyle = CLASS_WEAPON[classId] ?? "sword";
  const vfxRole =
    weaponStyle === "magic"
      ? "mage"
      : weaponStyle === "bow"
        ? "ranger"
        : weaponStyle === "gun"
          ? "ranger"
          : raceId === "barbarian"
            ? "warrior"
            : "explorer";

  const base = {
    raceId,
    classId,
    displayName,
    characterId,
    tintHex,
    vfxRole,
    weaponStyle,
    preferThirdPerson: true as const,
    heightM: assist.heightM,
    portraitUrl: assist.portraitUrl,
    avatarCode: assist.avatarCode,
    avatarId: assist.avatarId,
    look: savedLook ?? assist.look,
  };

  // Guest / explorer class → always animated box_hero
  if (
    !ch ||
    character.id === GUEST_EXPLORER_ID ||
    raceId === "explorer" ||
    classId === "explorer" ||
    avatarKeyFromConfig(character) === "box_hero"
  ) {
    return boxHeroPlan(base);
  }

  // Explicit model3d — only if NOT a grudge6 path (Warlords kits banned on Realms)
  const m3d = model3dPath(character);
  if (m3d && !isGrudge6Path(m3d)) {
    const key = avatarKeyFromConfig(character);
    if (key && key !== "box_hero") {
      const def = findModelDef(key);
      if (def) {
        return {
          pipeline: "voxel_tvs",
          catalogKey: def.key,
          modelDef: def,
          cdnUrl: null,
          ...base,
          // TVS production SI (voxgrudge finalizeGameDelivery CHARACTER_HEIGHT_M)
          heightM: 2.0,
        };
      }
    }
  }

  // Explicit TVS / voxel catalog skin (config.avatarKey or class map)
  const voxelKey =
    avatarKeyFromConfig(character) || CLASS_TO_VOXEL[classId] || null;
  if (
    voxelKey &&
    voxelKey !== "box_hero" &&
    !isGrudge6Path(voxelKey) &&
    !voxelKey.startsWith("grudge6")
  ) {
    const def = findModelDef(voxelKey);
    if (def) {
      return {
        pipeline: "voxel_tvs",
        catalogKey: def.key,
        modelDef: def,
        cdnUrl: null,
        ...base,
        heightM: 2.0,
      };
    }
  }

  // Default: box_hero Explorer body + avatarbaseraces race assist (tint/portrait/look)
  return boxHeroPlan(base);
}

/** Map weapon style → held catalog key for skills/VFX. */
export function defaultHeldForStyle(
  style: PlayerAvatarPlan["weaponStyle"],
): string | null {
  switch (style) {
    case "bow":
      return "bow";
    case "magic":
      return "staff";
    case "gun":
      return "gun";
    case "sword":
      return "sword";
    default:
      return null;
  }
}

/**
 * Open Avatar Edit / external editor for **voxel** explorers.
 * Prefer Open Avatar surface when embedded; fall back to shared editor.
 */
export const AVATAR_EDITOR_URL =
  "https://open.grudge-studio.com/?door=avatar&era=voxel";

/** Legacy external editor (still valid for tools). */
export const AVATAR_EDITOR_URL_LEGACY =
  "https://threejs-rapier-react-three-controll.vercel.app/avatar";
