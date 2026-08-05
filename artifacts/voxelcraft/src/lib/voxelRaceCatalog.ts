/**
 * Voxel Avatar Explorer races — SSOT from public avatarbaseraces pack.
 *
 * Path: /assets/models/avatarbaseraces/
 *   - {race}-portrait.png
 *   - voxel-race-defaults.json  (Avatar Edit config + look + AV1 codes)
 *
 * Product law: these are **era=voxel** bodies for Mine-Loader / Realms only.
 * Never load grudge6 FBX/GLB for these race ids on this host.
 *
 * @see docs/WARLORDS_VOXEL_BRIDGE.md · playerAvatarResolve.ts
 */

// Mirror of public/assets/models/avatarbaseraces/voxel-race-defaults.json
import defaultsJson from "./data/voxelRaceDefaults";

export type VoxelRaceId =
  | "human"
  | "barbarian"
  | "orc"
  | "undead"
  | "dwarf"
  | "elf"
  | "explorer";

export type VoxelRaceDefault = {
  id: string;
  avatarId: string;
  label: string;
  blurb: string;
  config: Record<string, unknown>;
  code: string;
  look: Record<string, unknown>;
  heightM: number;
  classHint: string;
  portraitPath: string;
  facePath: string;
  skinTone: number;
  kind: string;
  renderPipeline: string;
};

type DefaultsFile = {
  version: number;
  races: VoxelRaceDefault[];
};

const pack = defaultsJson as DefaultsFile;

/** Six modular cube races from Avatar Edit (not grudge6, not TVS). */
export const VOXEL_AVATAR_RACES: readonly VoxelRaceDefault[] = pack.races ?? [];

const byId = new Map(
  VOXEL_AVATAR_RACES.map((r) => [r.id.toLowerCase(), r] as const),
);

/** Public SPA path prefix (Vite public/). */
export const AVATAR_BASE_RACES_PUBLIC = "/assets/models/avatarbaseraces";

/** Absolute Mine-Loader edge (Open / external portrait deep-link). */
export const AVATAR_BASE_RACES_EDGE =
  "https://mine.grudge-studio.com/assets/models/avatarbaseraces";

export function isVoxelAvatarRaceId(id: string | null | undefined): boolean {
  if (!id) return false;
  const n = id.toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (n === "explorer" || n === "guest") return true;
  return byId.has(n) || byId.has(n.replace(/^avatar[-_]/, ""));
}

export function getVoxelRaceDefault(
  raceId: string | null | undefined,
): VoxelRaceDefault | null {
  if (!raceId) return null;
  let n = raceId.toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (n.startsWith("avatar_")) n = n.slice("avatar_".length);
  if (n.startsWith("avatar-")) n = n.slice("avatar-".length);
  // grudge6 prefixes sometimes leak into raceId fields — map to paper race
  if (n.startsWith("wk_") || n === "wk" || n === "western_kingdoms") n = "human";
  if (n.startsWith("brb_") || n === "brb") n = "barbarian";
  if (n.startsWith("orc_")) n = "orc";
  if (n.startsWith("elf_") || n === "high_elf" || n === "dark_elf") n = "elf";
  if (n.startsWith("dwf_") || n.startsWith("dwarf")) n = "dwarf";
  if (n.startsWith("ud_") || n.includes("undead")) n = "undead";
  return byId.get(n) ?? null;
}

/**
 * Same-origin portrait for UI (Characters, HUD).
 * Falls back to human if race unknown; explorer uses human portrait.
 */
export function voxelRacePortraitUrl(
  raceId: string | null | undefined,
  opts?: { absolute?: boolean },
): string {
  const race = getVoxelRaceDefault(raceId) ?? getVoxelRaceDefault("human");
  const file = race
    ? `${race.id}-portrait.png`
    : "human-portrait.png";
  if (opts?.absolute) {
    return `${AVATAR_BASE_RACES_EDGE}/${file}`;
  }
  return `${AVATAR_BASE_RACES_PUBLIC}/${file}`;
}

/** Defaults JSON (catalog) URL — for tools / Open assist. */
export function voxelRaceDefaultsUrl(opts?: { absolute?: boolean }): string {
  const path = `${AVATAR_BASE_RACES_PUBLIC}/voxel-race-defaults.json`;
  if (opts?.absolute) {
    return `${AVATAR_BASE_RACES_EDGE}/voxel-race-defaults.json`;
  }
  return path;
}

/** Tint from skinTone or look.skin hex string. */
export function voxelRaceTintHex(raceId: string | null | undefined): number {
  const race = getVoxelRaceDefault(raceId);
  if (!race) return 0x44c9a8; // explorer teal
  if (typeof race.skinTone === "number" && race.skinTone > 0) return race.skinTone;
  const skin = race.look?.skin;
  if (typeof skin === "string" && skin.startsWith("#")) {
    const n = parseInt(skin.slice(1), 16);
    if (Number.isFinite(n)) return n;
  }
  return 0xc4a574;
}

export function voxelRaceHeightM(raceId: string | null | undefined): number {
  const race = getVoxelRaceDefault(raceId);
  if (race && typeof race.heightM === "number") return race.heightM;
  return 1.8;
}
