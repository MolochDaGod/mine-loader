/**
 * Resolve fleet (Builder Postgres) characters → Mine-Loader avatar load plan.
 *
 * Sources:
 *  - Grudge6 / Foundry 4-slot heroes: raceId + model3d → CDN models/grudge6/*.glb
 *  - Voxel / Realms skins: config.avatarKey or class → TVS catalog keys
 *  - Fallback: box_hero + race tint (always animates)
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

const RACE_TINT: Record<string, number> = {
  human: 0xc4a574,
  orc: 0x4a7c3f,
  elf: 0x7ec8a0,
  dwarf: 0xb08050,
  undead: 0x8fbc8f,
  barbarian: 0xc45c26,
  darkelf: 0x6b5b95,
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
};

function norm(s: string | undefined | null): string {
  return (s || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
}

function raceFromCharacter(ch: FleetCharacter | null): string {
  if (!ch) return "human";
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
  return r || "human";
}

function classFromCharacter(ch: FleetCharacter | null): string {
  if (!ch) return "warrior";
  return (
    norm(ch.classId) ||
    norm(ch.config?.classId as string) ||
    norm(ch.config?.class as string) ||
    "warrior"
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

/**
 * Build load plan for the active fleet character (or guest explorer).
 */
export function resolvePlayerAvatar(
  ch: FleetCharacter | null | undefined,
): PlayerAvatarPlan {
  const characterId = ch?.id ?? null;
  const displayName = ch?.name || "Explorer";
  const raceId = raceFromCharacter(ch ?? null);
  const classId = classFromCharacter(ch ?? null);
  const tintHex = RACE_TINT[raceId] ?? RACE_TINT.default;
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

  // 1) Explicit model3d absolute/relative path from Builder
  const m3d = model3dPath(ch ?? null);
  if (m3d) {
    const isAbs = /^https?:\/\//i.test(m3d);
    const cdnUrl = isAbs
      ? m3d
      : `${CDN_ASSET_BASE.replace(/\/$/, "")}/${m3d.replace(/^\//, "")}`;
    // Prefer matching catalog entry for scale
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
      raceId,
      classId,
      displayName,
      characterId,
      tintHex,
      vfxRole,
      weaponStyle,
      preferThirdPerson: true,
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
        raceId,
        classId,
        displayName,
        characterId,
        tintHex,
        vfxRole,
        weaponStyle,
        preferThirdPerson: true,
      };
    }
  }

  // 3) Voxel / TVS 4-slot skins (config.avatarKey or class map)
  const voxelKey =
    avatarKeyFromConfig(ch ?? null) ||
    CLASS_TO_VOXEL[classId] ||
    null;
  if (voxelKey) {
    const def = findModelDef(voxelKey);
    if (def) {
      return {
        pipeline: "voxel_tvs",
        catalogKey: def.key,
        modelDef: def,
        cdnUrl: null,
        raceId,
        classId,
        displayName,
        characterId,
        tintHex,
        vfxRole,
        weaponStyle,
        preferThirdPerson: true,
      };
    }
  }

  // 4) box_hero fallback (always works offline)
  const def = findModelDef("box_hero");
  return {
    pipeline: "box_hero",
    catalogKey: "box_hero",
    modelDef: def ?? null,
    cdnUrl: null,
    raceId,
    classId,
    displayName,
    characterId,
    tintHex,
    vfxRole,
    weaponStyle,
    preferThirdPerson: true,
  };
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
