/**
 * Fleet characters — GrudgeBuilder **Postgres** SSOT (not D1, not Realms DB).
 *
 * Realms keeps its own Railway Postgres for **worlds / lobby / players** (world
 * membership keyed by Grudge account id). Hero roster, race, loadout, and
 * cross-game save blobs live on Builder via `/api/characters` (Vercel rewrite).
 *
 * Namespaced progress for this app: `saveData.realms` (parallel to Open's
 * `saveData.open`) so we never clobber Warlords/Open keys.
 *
 * Guests always get a local Explorer (box_hero) so play never lacks a body.
 */
import {
  fleetApiFetch,
  getSelectedCharacterId,
  setSelectedCharacterId,
  loadGrudgeSession,
} from "./grudgeAuth";
import {
  GUEST_EXPLORER_ID,
  guestExplorerCharacter,
} from "./playerAvatarResolve";

const REALMS_NS = "realms";

export type FleetCharacter = {
  id: string;
  name: string;
  raceId?: string;
  classId?: string;
  level?: number;
  /** Production mesh path (CDN-relative or absolute) — grudge6 / Foundry */
  model3d?: string;
  gameEra?: string;
  factionId?: string;
  config?: Record<string, unknown>;
  saveData?: Record<string, unknown>;
  /** Open danger-room loadout blob when present */
  openLoadout?: Record<string, unknown>;
};

export { GUEST_EXPLORER_ID, guestExplorerCharacter };

function mapCharacter(c: Record<string, unknown>): FleetCharacter | null {
  const id = String(c.id || c.uuid || c.characterId || "");
  if (!id) return null;
  const config =
    (c.config as Record<string, unknown>) ||
    (c.characterConfig as Record<string, unknown>) ||
    undefined;
  const saveData =
    (c.saveData as Record<string, unknown>) ||
    (c.save_data as Record<string, unknown>) ||
    undefined;
  const openBag =
    saveData && typeof saveData.open === "object"
      ? (saveData.open as Record<string, unknown>)
      : undefined;
  return {
    id,
    name: String(c.name || c.displayName || "Hero"),
    raceId: c.raceId
      ? String(c.raceId)
      : c.race
        ? String(c.race)
        : c.race_id
          ? String(c.race_id)
          : config?.raceId
            ? String(config.raceId)
            : undefined,
    classId: c.classId
      ? String(c.classId)
      : c.class
        ? String(c.class)
        : c.class_id
          ? String(c.class_id)
          : config?.classId
            ? String(config.classId)
            : undefined,
    level: typeof c.level === "number" ? c.level : undefined,
    model3d: c.model3d
      ? String(c.model3d)
      : c.model_3d
        ? String(c.model_3d)
        : config?.model3d
          ? String(config.model3d)
          : undefined,
    gameEra: c.gameEra
      ? String(c.gameEra)
      : c.game_era
        ? String(c.game_era)
        : undefined,
    factionId: c.factionId
      ? String(c.factionId)
      : c.faction_id
        ? String(c.faction_id)
        : undefined,
    config,
    saveData,
    openLoadout: openBag,
  };
}

const ROSTER_CACHE_KEY = "grudge_realms_fleet_roster_v1";

function readRosterCache(): FleetCharacter[] {
  try {
    const raw = localStorage.getItem(ROSTER_CACHE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .map((c) => mapCharacter(c as Record<string, unknown>))
      .filter((c): c is FleetCharacter => !!c);
  } catch {
    return [];
  }
}

function writeRosterCache(roster: FleetCharacter[]) {
  try {
    localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(roster));
  } catch {
    /* private mode */
  }
}

/**
 * List heroes for the signed-in Grudge account (Builder Postgres).
 * Prefers warlords era roster used across Open / Island / Realms.
 * On network failure, returns last cached roster (never wipe to empty when
 * a session exists — soft-fail to guest was a production footgun).
 */
export async function fetchFleetCharacters(): Promise<FleetCharacter[]> {
  if (!loadGrudgeSession()?.sessionToken) return [];
  const paths = ["/api/characters?era=warlords", "/api/characters"];
  for (const path of paths) {
    try {
      const r = await fleetApiFetch(path, { method: "GET" });
      if (r.status === 401) return [];
      if (!r.ok) continue;
      const data = await r.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.characters)
          ? data.characters
          : Array.isArray(data?.results)
            ? data.results
            : [];
      const mapped = list
        .map((c: Record<string, unknown>) => mapCharacter(c))
        .filter((c: FleetCharacter | null): c is FleetCharacter => !!c);
      if (mapped.length || path.endsWith("/characters")) {
        if (mapped.length) writeRosterCache(mapped);
        return mapped;
      }
    } catch {
      /* try next */
    }
  }
  // Soft-fail: keep last known heroes so play still uses selected body
  return readRosterCache();
}

/**
 * Resolve selection: URL/storage → roster hero → guest Explorer.
 * Always returns a playable character so maps/boss/rooms never spawn empty.
 */
export function pickActiveCharacter(
  roster: FleetCharacter[],
  preferredId?: string | null,
  guestName = "Explorer",
): FleetCharacter {
  const want = preferredId || getSelectedCharacterId();
  if (want && want !== GUEST_EXPLORER_ID) {
    const hit = roster.find((c) => c.id === want);
    if (hit) {
      setSelectedCharacterId(hit.id);
      return hit;
    }
  }
  if (roster.length) {
    setSelectedCharacterId(roster[0].id);
    return roster[0];
  }
  // Offline / empty roster — Explorer with full anim mesh
  setSelectedCharacterId(GUEST_EXPLORER_ID);
  return guestExplorerCharacter(guestName);
}

/** Pad roster to 4 visual slots for the character page (null = empty slot). */
export function fourSlotRoster(
  roster: FleetCharacter[],
): (FleetCharacter | null)[] {
  const slots: (FleetCharacter | null)[] = [null, null, null, null];
  for (let i = 0; i < Math.min(4, roster.length); i++) slots[i] = roster[i];
  return slots;
}

/** Read Realms bag from character.saveData without touching Open/Warlords keys. */
export function realmsBagFromCharacter(
  ch: FleetCharacter | null | undefined,
): Record<string, unknown> {
  if (!ch?.saveData) return {};
  const bag = ch.saveData[REALMS_NS];
  return bag && typeof bag === "object" ? (bag as Record<string, unknown>) : {};
}

/**
 * Merge Realms progress into Builder character saveData (namespaced).
 * Does not replace Open's `saveData.open` or Warlords profession progress.
 */
export async function saveRealmsCharacterBag(
  characterId: string,
  ch: FleetCharacter | null | undefined,
  bagPatch: Record<string, unknown>,
): Promise<boolean> {
  if (!characterId || !loadGrudgeSession()?.sessionToken) return false;
  const prev = realmsBagFromCharacter(ch);
  const nextBag = { ...prev, ...bagPatch, updatedAt: Date.now() };
  const saveData = { ...(ch?.saveData || {}), [REALMS_NS]: nextBag };
  try {
    const r = await fleetApiFetch(
      `/api/characters/${encodeURIComponent(characterId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saveData }),
      },
    );
    if (r.ok) return true;
    const r2 = await fleetApiFetch(
      `/api/characters/${encodeURIComponent(characterId)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saveData }),
      },
    );
    return r2.ok;
  } catch {
    return false;
  }
}
