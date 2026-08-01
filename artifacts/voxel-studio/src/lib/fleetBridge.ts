/**
 * Fleet handoff SSOT for Voxel Studio (Mine-Loader artifact + GRUDOX /studio/).
 *
 * Storage keys align with Mine-Loader voxelcraft, GrudgeBlox, and GRUDOX so a
 * selected character survives lobby → studio → blox → mine play.
 */

export const FLEET = {
  id: "https://id.grudge-studio.com",
  mine: "https://mine.grudge-studio.com",
  mineLobby: "https://mine.grudge-studio.com/#/lobby",
  minePlay: "https://mine.grudge-studio.com/#/play",
  mineMaker: "https://mine.grudge-studio.com/#/maker",
  grudox: "https://grudox.grudge-studio.com",
  studio: "https://grudox.grudge-studio.com/studio/",
  blox: "https://blox.grudge-studio.com",
  bloxPlay: "https://blox.grudge-studio.com/play/test",
  bloxLobby: "https://blox.grudge-studio.com/play/lobby",
  foundry: "https://character.grudge-studio.com",
  assets: "https://assets.grudge-studio.com",
  gameApi: "https://grudge-api-production-0d46.up.railway.app",
  open: "https://open.grudge-studio.com",
} as const;

export const STORAGE = {
  characterId: "grudge_active_character",
  characterIdAlt: "grudge.activeCharId",
  token: "grudge_auth_token",
  tokenAlt: "grudge.token",
  era: "grudge_studio_era",
  playerName: "grudge_blox_player_name",
} as const;

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      localStorage.getItem(STORAGE.token) ||
      localStorage.getItem(STORAGE.tokenAlt) ||
      localStorage.getItem("grudge_session_token") ||
      null
    );
  } catch {
    return null;
  }
}

export function getActiveCharacterId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      localStorage.getItem(STORAGE.characterId) ||
      localStorage.getItem(STORAGE.characterIdAlt) ||
      null
    );
  } catch {
    return null;
  }
}

/** Mine-Loader play with current character (voxel era). */
export function buildMinePlayUrl(characterId?: string | null): string {
  const id = characterId || getActiveCharacterId();
  const token = getAuthToken();
  const u = new URL(FLEET.minePlay);
  // Hash router: append query after #/play
  const qs = new URLSearchParams();
  if (id) qs.set("characterId", id);
  qs.set("era", "voxel");
  if (token) qs.set("sso_token", token);
  const q = qs.toString();
  return q ? `${FLEET.mine}/#/play?${q}` : FLEET.minePlay;
}

/** GrudgeBlox Notblox multiplayer lobby (metaverse DNS). */
export function buildBloxPlayUrl(slug: "test" | "combat" | "lobby" | "grudox" = "test"): string {
  return `${FLEET.blox}/play/${slug}`;
}

/** Foundry create funnel return-to studio. */
export function buildFoundryCreateUrl(returnTo?: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.href : FLEET.studio;
  const rt = encodeURIComponent(returnTo || origin);
  return `${FLEET.foundry}/?era=voxel&mode=create&returnTo=${rt}`;
}

export function buildLoginUrl(returnTo?: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.href : FLEET.studio;
  const redirect = encodeURIComponent(returnTo || origin);
  return `${FLEET.id}/login?redirect_uri=${redirect}`;
}

/** Hub tiles for LobbyScreen fleet strip. */
export const FLEET_LINKS = [
  { id: "mine-lobby", label: "Mine Lobby", href: FLEET.mineLobby, era: "voxel" },
  { id: "mine-play", label: "Mine Play", href: FLEET.minePlay, era: "voxel" },
  { id: "blox", label: "GrudgeBlox", href: FLEET.bloxPlay, era: "voxel" },
  { id: "grudox", label: "GRUDOX Hub", href: FLEET.grudox, era: "nexus" },
  { id: "foundry", label: "Create Hero", href: `${FLEET.foundry}/?era=voxel`, era: "voxel" },
] as const;
