/**
 * Account-level links between **Warlords game** and **Voxel Realms**.
 *
 * NOT cross-play avatars: Warlords-era heroes do not enter Mine-Loader maps.
 * These helpers open the other product while keeping the same Grudge ID session
 * where the other host accepts SSO.
 *
 * @see docs/WARLORDS_VOXEL_BRIDGE.md
 */
import { getEraPolicy } from "./characterEras";
import { loadGrudgeSession } from "./grudgeAuth";

export const WARLORDS_PLAY_HOSTS = {
  flagship: "https://grudgewarlords.com",
  client: "https://client.grudge-studio.com",
} as const;

export const VOXEL_PLAY_HOSTS = {
  play: "https://mineloader.grudge-studio.com",
  edge: "https://mine.grudge-studio.com",
  vercel: "https://mine-loader.vercel.app",
} as const;

export const FOUNDRY_HOST = "https://character.grudge-studio.com";

/**
 * Open Warlords product (separate era roster). Optional token for SSO resume.
 * Does not pass a Realms/voxel characterId as a Warlords playable hero.
 */
export function launchWarlordsUrl(
  opts: {
    token?: string | null;
    host?: "flagship" | "client";
    from?: string;
  } = {},
): string {
  const origin =
    opts.host === "client"
      ? WARLORDS_PLAY_HOSTS.client
      : WARLORDS_PLAY_HOSTS.flagship;
  const u = new URL(origin.replace(/\/+$/, "") + "/");
  const token = opts.token ?? loadGrudgeSession()?.sessionToken ?? null;
  if (token) {
    u.searchParams.set("sso_token", token);
    u.searchParams.set("grudge_token", token);
  }
  u.searchParams.set("era", "warlords");
  u.searchParams.set("open", "1");
  u.searchParams.set("from", opts.from || "mine-loader");
  return u.toString();
}

/**
 * Open Voxel Realms (voxel-era heroes / guest explorer only).
 * Do not pass a Warlords characterId expecting it to become the map avatar.
 */
export function launchVoxelRealmsUrl(
  opts: {
    token?: string | null;
    /** Must be a voxel-era character if provided */
    characterId?: string | null;
    mode?: string;
    mapId?: string | null;
    host?: "play" | "edge" | "vercel";
    from?: string;
  } = {},
): string {
  const origin =
    opts.host === "edge"
      ? VOXEL_PLAY_HOSTS.edge
      : opts.host === "vercel"
        ? VOXEL_PLAY_HOSTS.vercel
        : VOXEL_PLAY_HOSTS.play;
  const u = new URL(origin.replace(/\/+$/, "") + "/");
  const token = opts.token ?? loadGrudgeSession()?.sessionToken ?? null;
  if (token) {
    u.searchParams.set("sso_token", token);
    u.searchParams.set("grudge_token", token);
  }
  if (opts.characterId) {
    u.searchParams.set("characterId", opts.characterId);
  }
  // Canonical Realms era — matches era=warlords on grudgewarlords.com
  u.searchParams.set("era", "voxel");
  u.searchParams.set("gameEra", "voxel");
  u.searchParams.set("baseId", "explorer");
  if (opts.mode) u.searchParams.set("mode", opts.mode);
  if (opts.mapId) u.searchParams.set("mapId", opts.mapId);
  u.searchParams.set("open", "1");
  u.searchParams.set("from", opts.from || "warlords");
  const mode = opts.mode || "lobby";
  if (mode === "lobby" && !opts.mapId) u.hash = "#/lobby";
  else {
    const hq = new URLSearchParams();
    if (opts.mode) hq.set("mode", opts.mode);
    if (opts.mapId) hq.set("mapId", opts.mapId);
    u.hash = hq.toString() ? `#/play?${hq}` : "#/play";
  }
  return u.toString();
}

export function launchFoundryUrl(
  era: "warlords" | "voxel" = "voxel",
  mode: "create" | "select" = "create",
): string {
  const p = getEraPolicy(era);
  if (p.createUrl && mode === "create") return p.createUrl;
  const u = new URL(FOUNDRY_HOST + "/");
  u.searchParams.set("era", era);
  u.searchParams.set("mode", mode);
  return u.toString();
}

export const ERA_BRIDGE_LAW = {
  identity: "id.grudge-studio.com — same account for both games",
  warlordsPlay: WARLORDS_PLAY_HOSTS.flagship,
  voxelPlay: VOXEL_PLAY_HOSTS.play,
  warlordsRoster: "era=warlords only — play on Warlords hosts",
  voxelRoster: "era=voxel only — play on Mine-Loader maps",
  noCrossPlay:
    "Warlords heroes are not map avatars on mineloader; voxel heroes are not Warlords island heroes",
  cube: "1 m cube + 1.8 m explorer on Realms only",
} as const;
