/**
 * Resolve fleet (Builder Postgres) characters → Mine-Loader avatar load plan.
 *
 * Sources:
 *  - Grudge6 / Foundry 4-slot heroes: raceId + model3d → CDN models/grudge6/*.glb
 *  - Voxel / Realms skins: config.avatarKey or class → TVS catalog keys
 *  - Guest / fallback: box_hero "Explorer" (local SPA asset + full clip set)
 *
 * SSOT for roster: fleetCharacters.ts (Railway /api/characters).
 */

import { findModelDef, type ModelDef } from "@workspace/asset-catalog";
import type { FleetCharacter } from "./fleetCharacters";
import { CDN_ASSET_BASE } from "./renderPipeline";

export type AvatarPipeline = "grudge6" | "voxel_tvs" | "box_hero";

export interface PlayerAvatarPlan {
  pipeline: AvatarPipeline;
  /** Catalog key for getTemplate / instantiate */
  catalogKey: string;
  modelDef: ModelDef | null;
  /** Optional absolute CDN URL override */
  cdnUrl: string | null;
  raceId: string;
  classId: string;
  displayName: string;
  characterId: string | null;
  /** Role tint when using box_hero / no textured race mesh */
  tintHex: number;
  /** Beam / VFX palette key */
  vfxRole: string;
  /** Preferred weapon style for anim + skills */
  weaponStyle: "sword" | "bow" | "magic" | "gun" | "unarmed";
  /** Prefer third-person for grudge6 readability */
  preferThirdPerson: boolean;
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
      guest: true,
    },
  };
}

const RACE_TINT: Record<string, number> = {
  human: 0xc4a574,
  orc: 0x4a7c3f,
  elf: 0x7ec8a0,
  dwarf: 0xb08050,
  undead: 0x8fbc8f,
  barbarian: 0xc45c26,
  darkelf: 0x6b5b95,
  explorer: 0x44c9a8,
  default: 0x44c9a8,
};

const GRUDGE6_RACES = new Set([
  "human",
  "orc",
  "elf",
  "dwarf",
  "undead",
  "barbarian",
]);

/** classId / config → TVS voxel character key (4-slot “voxel” heroes). */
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
    "";
  let r = norm(raw);
  // grudge6 prefixes
  if (r.startsWith("wk_") || r === "wk") r = "human";
  if (r.startsWith("brb_") || r === "brb") r = "barbarian";
  if (r.startsWith("orc_")) r = "orc";
  if (r.startsWith("elf_")) r = "elf";
  if (r.startsWith("dwf_") || r.startsWith("dwarf")) r = "dwarf";
  if (r.startsWith("ud_") || r.includes("undead")) r = "undead";
  if (r === "dark_elf" || r === "darkelf") r = "elf";
  if (r === "explorer" || r === "guest") r = "explorer";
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
  base: Omit<PlayerAvatarPlan, "pipeline" | "catalogKey" | "modelDef" | "cdnUrl">,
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

/**
 * Build load plan for the active fleet character (or guest explorer).
 * Guests and explorer class always resolve to animated box_hero.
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
  const tintHex = RACE_TINT[raceId] ?? RACE_TINT.explorer;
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
  };

  // Guest / explorer → always animated box_hero (production-proven)
  if (
    !ch ||
    character.id === GUEST_EXPLORER_ID ||
    raceId === "explorer" ||
    classId === "explorer" ||
    avatarKeyFromConfig(character) === "box_hero"
  ) {
    return boxHeroPlan(base);
  }

  // 1) Explicit model3d absolute/relative path from Builder / avatar editor
  const m3d = model3dPath(character);
  if (m3d) {
    const isAbs = /^https?:\/\//i.test(m3d);
    const cdnUrl = isAbs
      ? m3d
      : `${CDN_ASSET_BASE.replace(/\/$/, "")}/${m3d.replace(/^\//, "")}`;
    const raceKey = `grudge6_${raceId}`;
    const def = findModelDef(raceKey) ?? findModelDef("box_hero");
    return {
      pipeline: GRUDGE6_RACES.has(raceId) ? "grudge6" : "box_hero",
      catalogKey: def?.key ?? "box_hero",
      modelDef: def
        ? {
            ...def,
            cdnKey: isAbs ? undefined : m3d,
            file: isAbs ? def.file : m3d.split("/").pop() || def.file,
          }
        : null,
      cdnUrl,
      ...base,
    };
  }

  // 2) Grudge6 race CDN (Foundry / Warlords modular)
  if (GRUDGE6_RACES.has(raceId)) {
    const key = `grudge6_${raceId}`;
    const def = findModelDef(key) ?? findModelDef(`race_${raceId}`);
    if (def) {
      return {
        pipeline: "grudge6",
        catalogKey: def.key,
        modelDef: def,
        cdnUrl: def.cdnKey
          ? `${CDN_ASSET_BASE.replace(/\/$/, "")}/${def.cdnKey}`
          : null,
        ...base,
      };
    }
  }

  // 3) Voxel / TVS 4-slot skins (config.avatarKey or class map)
  const voxelKey =
    avatarKeyFromConfig(character) || CLASS_TO_VOXEL[classId] || null;
  if (voxelKey && voxelKey !== "box_hero") {
    const def = findModelDef(voxelKey);
    if (def) {
      return {
        pipeline: "voxel_tvs",
        catalogKey: def.key,
        modelDef: def,
        cdnUrl: null,
        ...base,
      };
    }
  }

  // 4) box_hero fallback (always works offline + has clips)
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

/** External avatar editor (fleet shared assets). */
export const AVATAR_EDITOR_URL =
  "https://threejs-rapier-react-three-controll.vercel.app/avatar";
