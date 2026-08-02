/**
 * Bidirectional fleet bridge: **Warlords era** ↔ **Voxel / Mine-Loader**.
 *
 * Strengthens shared patterns:
 *  - Same Grudge ID JWT keys
 *  - Same characterId (Builder Postgres, era=warlords primary)
 *  - baseId=explorer (voxel body) or race kit for grudge6
 *  - mode handoff for Realms play (harvest / drc)
 *
 * Live hosts:
 *  - Warlords: https://grudgewarlords.com · https://client.grudge-studio.com
 *  - Voxel:    https://mineloader.grudge-studio.com
 *  - Foundry:  https://character.grudge-studio.com
 *  - Open:     https://open.grudge-studio.com
 */
import { getEraPolicy } from "./characterEras";
import { characterBaseId, type FleetCharacter } from "./fleetCharacters";
import { loadGrudgeSession, getSelectedCharacterId } from "./grudgeAuth";
import type { PlayMode as MineLoaderPlayMode } from "./playHandoff";

export const WARLORDS_PLAY_HOSTS = {
  flagship: "https://grudgewarlords.com",
  client: "https://client.grudge-studio.com",
  open: "https://open.grudge-studio.com",
} as const;

export const VOXEL_PLAY_HOSTS = {
  play: "https://mineloader.grudge-studio.com",
  edge: "https://mine.grudge-studio.com",
  vercel: "https://mine-loader.vercel.app",
} as const;

export const FOUNDRY_HOST = "https://character.grudge-studio.com";

/** Shared query keys (all fleet apps). */
export const FLEET_HANDOFF_KEYS = {
  sso: "sso_token",
  launch: "grudge_token",
  characterId: "characterId",
  baseId: "baseId",
  raceId: "raceId",
  era: "era",
  mode: "mode",
  mapId: "mapId",
  open: "open",
  from: "from",
} as const;

export type EraBridgeOpts = {
  token?: string | null;
  characterId?: string | null;
  baseId?: string | null;
  raceId?: string | null;
  character?: FleetCharacter | null;
  from?: string;
};

function resolveIdentity(opts: EraBridgeOpts): {
  token: string | null;
  characterId: string | null;
  baseId: string;
  raceId: string | null;
} {
  const ch = opts.character ?? null;
  const token =
    opts.token ?? loadGrudgeSession()?.sessionToken ?? null;
  const characterId =
    opts.characterId ??
    ch?.id ??
    getSelectedCharacterId() ??
    null;
  const baseId =
    opts.baseId ||
    characterBaseId(ch) ||
    "explorer";
  const raceId = opts.raceId ?? ch?.raceId ?? null;
  return { token, characterId, baseId, raceId };
}

function applyCommon(
  u: URL,
  id: ReturnType<typeof resolveIdentity>,
  from: string,
  era: string,
): void {
  if (id.token) {
    u.searchParams.set(FLEET_HANDOFF_KEYS.sso, id.token);
    u.searchParams.set(FLEET_HANDOFF_KEYS.launch, id.token);
  }
  if (id.characterId) {
    u.searchParams.set(FLEET_HANDOFF_KEYS.characterId, id.characterId);
  }
  u.searchParams.set(FLEET_HANDOFF_KEYS.baseId, id.baseId);
  if (id.raceId) u.searchParams.set(FLEET_HANDOFF_KEYS.raceId, id.raceId);
  u.searchParams.set(FLEET_HANDOFF_KEYS.era, era);
  u.searchParams.set(FLEET_HANDOFF_KEYS.open, "1");
  u.searchParams.set(FLEET_HANDOFF_KEYS.from, from);
}

/**
 * Enter Warlords era play (flagship or studio client) with active fleet hero.
 */
export function launchWarlordsUrl(
  opts: EraBridgeOpts & { host?: "flagship" | "client" } = {},
): string {
  const id = resolveIdentity(opts);
  const origin =
    opts.host === "client"
      ? WARLORDS_PLAY_HOSTS.client
      : WARLORDS_PLAY_HOSTS.flagship;
  const u = new URL(origin.replace(/\/+$/, "") + "/");
  applyCommon(u, id, opts.from || "mine-loader", "warlords");
  return u.toString();
}

/**
 * Enter Voxel Realms (Mine-Loader) with Warlords / fleet hero as explorer body.
 */
export function launchVoxelRealmsUrl(
  opts: EraBridgeOpts & {
    mode?: MineLoaderPlayMode | string;
    mapId?: string | null;
    room?: string | null;
    host?: "play" | "edge" | "vercel";
  } = {},
): string {
  const id = resolveIdentity(opts);
  const origin =
    opts.host === "edge"
      ? VOXEL_PLAY_HOSTS.edge
      : opts.host === "vercel"
        ? VOXEL_PLAY_HOSTS.vercel
        : VOXEL_PLAY_HOSTS.play;
  const u = new URL(origin.replace(/\/+$/, "") + "/");
  const mode = opts.mode || "lobby";
  applyCommon(u, id, opts.from || "warlords", "voxel");
  u.searchParams.set(FLEET_HANDOFF_KEYS.mode, mode);
  if (opts.mapId) u.searchParams.set(FLEET_HANDOFF_KEYS.mapId, opts.mapId);
  if (opts.room) u.searchParams.set("room", opts.room);

  if (mode === "lobby" && !opts.mapId && !opts.room) {
    u.hash = "#/lobby";
  } else if (opts.room) {
    u.hash = `#/join/${encodeURIComponent(opts.room)}`;
  } else {
    const hq = new URLSearchParams();
    hq.set("mode", mode);
    if (opts.mapId) hq.set("mapId", opts.mapId);
    u.hash = `#/play?${hq.toString()}`;
  }
  return u.toString();
}

/** Foundry create / 4-slot for an era. */
export function launchFoundryUrl(
  era: "warlords" | "voxel" = "warlords",
  mode: "create" | "select" = "create",
): string {
  const p = getEraPolicy(era);
  if (p.createUrl && mode === "create") return p.createUrl;
  const u = new URL(FOUNDRY_HOST + "/");
  u.searchParams.set("era", era);
  u.searchParams.set("mode", mode);
  return u.toString();
}

/**
 * Pattern checklist for agents / UI (both eras).
 */
export const ERA_BRIDGE_LAW = {
  identity: "id.grudge-studio.com only — Bearer JWT on all APIs",
  characters: "Railway grudge-api /api/characters?era=warlords|voxel — never Realms DB",
  warlordsPlay: WARLORDS_PLAY_HOSTS.flagship,
  voxelPlay: VOXEL_PLAY_HOSTS.play,
  cube: "1 m cube (Mine-Loader worldScale) — Warlords SI 1.8 m human same yardstick",
  explorer: "baseId=explorer default body on voxel; grudge6 race kits on warlords",
  saveNamespaces: ["open", "realms", "warlords"] as const,
  noClobber: "PATCH saveData only within era namespace",
} as const;
