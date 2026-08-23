/**
 * Fleet characters for **Voxel / Mine-Loader Realms** only.
 *
 * - Login: same Grudge ID as Warlords (shared account).
 * - Playable roster: **era=voxel** only — NOT Warlords-era heroes.
 * - Warlords heroes (era=warlords) play on grudgewarlords.com / client — never as
 *   map avatars on mineloader.
 *
 * Shared account-level APIs (bag, wallet, JWT) are separate from which hero
 * is legal on which play host.
 *
 * Namespaced progress (no clobber):
 *   saveData.realms    — Mine-Loader bag / Realms only
 *   saveData.warlords  — Warlords client only (do not write from Realms)
 *   saveData.open      — Open / Danger Room only
 *
 * @see characterEras.ts · docs/CHARACTER_ERAS.md · docs/WARLORDS_VOXEL_BRIDGE.md
 */
import {
  fleetApiFetch,
  getSelectedCharacterId,
  setSelectedCharacterId,
  loadGrudgeSession,
  clearGrudgeSession,
} from "./grudgeAuth";
import {
  APP_ROSTER_FETCH_ERAS,
  BUILDER_API_BASES,
  VOXEL_ERA,
  characterListPathsForEra,
  getSelectedCharacterIdForEra,
  setSelectedCharacterIdForEra,
  type FleetEraId,
} from "./characterEras";
import { getStoredBaseId } from "./playHandoff";

const REALMS_NS = "realms";
/** Stable guest id — keep in sync with playerAvatarResolve.GUEST_EXPLORER_ID */
export const GUEST_EXPLORER_ID = "guest_explorer";

/** RFC 4122 UUID — only legal play handoff for signed-in Realms heroes. */
const PLAY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isPlayCharacterUuid(id: string | null | undefined): boolean {
  if (!id || id === GUEST_EXPLORER_ID) return false;
  return PLAY_UUID_RE.test(id.trim());
}

export function assertVoxelPlayAccess(ch: FleetCharacter | null | undefined): {
  ok: boolean;
  reason: string;
} {
  if (!ch) return { ok: false, reason: "no_character" };
  if (ch.gameEra === "warlords" || ch.sourceEra === "warlords") {
    return { ok: false, reason: "warlords_era_blocked" };
  }
  if (ch.id === GUEST_EXPLORER_ID) {
    return { ok: false, reason: "guest_not_account_hero" };
  }
  if (!isPlayCharacterUuid(ch.id)) {
    return { ok: false, reason: "not_uuid" };
  }
  return { ok: true, reason: "ok" };
}
/** Cache key versioned with era so warlords-era rows never pollute Realms. */
const ROSTER_CACHE_KEY = `grudge_realms_fleet_roster_${VOXEL_ERA}_v3`;

export type FleetCharacter = {
  id: string;
  name: string;
  raceId?: string;
  classId?: string;
  level?: number;
  /** Builder gameEra when known */
  gameEra?: string;
  /** Foundry / 4-slot index 0–3 */
  slotIndex?: number;
  config?: Record<string, unknown>;
  saveData?: Record<string, unknown>;
  sourceEra?: FleetEraId | "unscoped";
};

/** Detailed roster fetch for Characters page + empty-state hints. */
export type FleetRosterResult = {
  characters: FleetCharacter[];
  /** Last HTTP status class (401 = need sign-in / expired token) */
  status: "ok" | "unauthorized" | "error" | "guest";
  /** Eras that returned at least one row */
  erasLoaded: string[];
  fromCache: boolean;
};

/** Export for tests + era merge. */
export function mapCharacter(
  c: Record<string, unknown>,
  sourceEra?: FleetEraId | "unscoped",
): FleetCharacter | null {
  const id = String(c.id || c.uuid || c.characterId || "");
  if (!id) return null;
  const config = (c.config as Record<string, unknown>) || undefined;
  const baseFromConfig =
    config && typeof config.baseId === "string" ? config.baseId : undefined;
  const gameEra = c.gameEra
    ? String(c.gameEra)
    : c.game_era
      ? String(c.game_era)
      : c.era
        ? String(c.era)
        : sourceEra && sourceEra !== "unscoped"
          ? sourceEra
          : undefined;
  const slotRaw = c.slotIndex ?? c.slot_index ?? c.slot;
  const slotIndex =
    typeof slotRaw === "number" && Number.isFinite(slotRaw)
      ? Math.max(0, Math.min(3, Math.trunc(slotRaw)))
      : undefined;

  // Voxel Realms body form only — not a Warlords grudge6 mesh on these maps.
  const defaultBase = baseFromConfig || "explorer";

  return {
    id,
    name: String(c.name || c.displayName || "Hero"),
    raceId: c.raceId
      ? String(c.raceId)
      : c.race
        ? String(c.race)
        : c.race_id
          ? String(c.race_id)
          : undefined,
    classId: c.classId
      ? String(c.classId)
      : c.class
        ? String(c.class)
        : c.class_id
          ? String(c.class_id)
          : undefined,
    level: typeof c.level === "number" ? c.level : undefined,
    gameEra,
    slotIndex,
    sourceEra,
    config: config
      ? { baseId: baseFromConfig || defaultBase, ...config }
      : { baseId: defaultBase },
    saveData:
      (c.saveData as Record<string, unknown>) ||
      (c.save_data as Record<string, unknown>) ||
      undefined,
  };
}

/**
 * Merge era batches by character id — first batch wins.
 * (Mine-Loader only fetches voxel; helper kept for tests / future multi-era voxel.)
 */
export function mergeEraRosters(
  batches: FleetCharacter[][],
  opts: { maxSlots?: number } = {},
): FleetCharacter[] {
  const seen = new Set<string>();
  const out: FleetCharacter[] = [];
  for (const batch of batches) {
    for (const ch of batch) {
      if (!ch?.id || seen.has(ch.id)) continue;
      // Never promote warlords-era rows into Realms play roster
      if (ch.gameEra === "warlords" || ch.sourceEra === "warlords") continue;
      seen.add(ch.id);
      out.push(ch);
      if (opts.maxSlots != null && out.length >= opts.maxSlots) return out;
    }
  }
  return out;
}

/** Place heroes into a 4-slot scene array (null = empty). */
export function fourSlotRoster(
  roster: FleetCharacter[],
): (FleetCharacter | null)[] {
  const slots: (FleetCharacter | null)[] = [null, null, null, null];
  const unplaced: FleetCharacter[] = [];
  for (const ch of roster) {
    if (
      typeof ch.slotIndex === "number" &&
      ch.slotIndex >= 0 &&
      ch.slotIndex < 4 &&
      slots[ch.slotIndex] == null
    ) {
      slots[ch.slotIndex] = ch;
    } else {
      unplaced.push(ch);
    }
  }
  for (const ch of unplaced) {
    const i = slots.findIndex((s) => s == null);
    if (i < 0) break;
    slots[i] = ch;
  }
  return slots;
}

/** Result of one era list attempt — distinguishes auth fail from empty roster. */
type EraListResult =
  | { ok: true; characters: FleetCharacter[] }
  | { ok: false; unauthorized: true }
  | { ok: false; unauthorized: false };

async function fetchEraList(
  era: FleetEraId | "unscoped",
): Promise<EraListResult> {
  const pathLists =
    era === "unscoped"
      ? [
          // Unscoped bare list only — do NOT re-hit ?era=voxel (that double-fires 401 in console)
          ["/api/characters"],
        ]
      : [characterListPathsForEra(era)];

  let sawUnauthorized = false;

  for (const base of BUILDER_API_BASES) {
    for (const paths of pathLists) {
      for (const path of paths) {
        try {
          const url = base ? `${base.replace(/\/+$/, "")}${path}` : path;
          const r = base
            ? await fetch(url, {
                headers: authHeaders(),
                // Absolute Builder: Bearer only (no cookie CORS dependency)
                credentials: "omit",
                signal: AbortSignal.timeout(12000),
              })
            : await fleetApiFetch(path, { method: "GET" });
          // Auth fail is definitive — stop all path/base retries (no 401 storm)
          if (r.status === 401 || r.status === 403) {
            sawUnauthorized = true;
            return { ok: false, unauthorized: true };
          }
          if (!r.ok) continue;
          const data = await r.json();
          const list = Array.isArray(data)
            ? data
            : Array.isArray(data?.characters)
              ? data.characters
              : Array.isArray(data?.results)
                ? data.results
                : [];
          const characters = list
            .map((c: Record<string, unknown>) =>
              mapCharacter(c, era === "unscoped" ? "unscoped" : era),
            )
            .filter((c: FleetCharacter | null): c is FleetCharacter => !!c)
            .filter(
              (c) =>
                c.gameEra !== "warlords" &&
                c.sourceEra !== "warlords" &&
                // Prefer voxel-tagged; allow untagged legacy rows as Realms-safe
                (era !== "unscoped" ||
                  !c.gameEra ||
                  c.gameEra === VOXEL_ERA ||
                  c.gameEra === "game"),
            );
          return { ok: true, characters };
        } catch {
          /* try next */
        }
      }
    }
  }
  if (sawUnauthorized) return { ok: false, unauthorized: true };
  return { ok: true, characters: [] };
}

function authHeaders(): HeadersInit {
  const token = loadGrudgeSession()?.sessionToken;
  const h: Record<string, string> = { Accept: "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function readRosterCache(): FleetCharacter[] {
  try {
    const raw = localStorage.getItem(ROSTER_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FleetCharacter[];
    return Array.isArray(parsed)
      ? parsed.filter((c) => c.gameEra !== "warlords" && c.sourceEra !== "warlords")
      : [];
  } catch {
    return [];
  }
}

function writeRosterCache(roster: FleetCharacter[]): void {
  try {
    localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(roster.slice(0, 24)));
  } catch {
    /* */
  }
}

/**
 * Detailed voxel roster for Realms 4-slot scene (status + erasLoaded + cache flag).
 * Required by Characters.tsx — do not remove without updating the page import.
 */
export async function fetchFleetCharactersDetailed(): Promise<FleetRosterResult> {
  if (!loadGrudgeSession()?.sessionToken) {
    const cached = readRosterCache();
    return {
      characters: cached,
      status: "guest",
      erasLoaded: [],
      fromCache: cached.length > 0,
    };
  }

  const batches: FleetCharacter[][] = [];
  const erasLoaded: string[] = [];
  let sawEmptyOk = false;
  let unauthorized = false;

  for (const era of APP_ROSTER_FETCH_ERAS) {
    const res = await fetchEraList(era);
    if (!res.ok && res.unauthorized) {
      unauthorized = true;
      break;
    }
    if (res.ok && res.characters.length) {
      batches.push(res.characters);
      erasLoaded.push(String(era));
    } else if (res.ok) {
      sawEmptyOk = true;
    }
  }

  // Fallback: unscoped bare list only when we got a clean empty (not 401)
  if (!unauthorized && !batches.some((b) => b.length)) {
    const bare = await fetchEraList("unscoped");
    if (!bare.ok && bare.unauthorized) {
      unauthorized = true;
    } else if (bare.ok && bare.characters.length) {
      batches.push(bare.characters);
      erasLoaded.push("unscoped");
    }
  }

  if (unauthorized) {
    // Stale JWT left in localStorage after expiry — stop hammering Builder
    clearGrudgeSession();
    const cached = readRosterCache();
    return {
      characters: cached,
      status: "unauthorized",
      erasLoaded: [],
      fromCache: cached.length > 0,
    };
  }

  if (batches.length) {
    const merged = mergeEraRosters(batches);
    writeRosterCache(merged);
    return {
      characters: merged,
      status: "ok",
      erasLoaded,
      fromCache: false,
    };
  }

  const cached = readRosterCache();
  if (cached.length) {
    return {
      characters: cached,
      status: "error",
      erasLoaded: [],
      fromCache: true,
    };
  }

  return {
    characters: [],
    status: sawEmptyOk ? "ok" : "error",
    erasLoaded: [],
    fromCache: false,
  };
}

/**
 * List **voxel-era** heroes for Realms play only.
 * Does not load Warlords-era characters for map avatars.
 */
export async function fetchFleetCharacters(): Promise<FleetCharacter[]> {
  const r = await fetchFleetCharactersDetailed();
  return r.characters;
}

/** Empty-slot copy for the 4-seat Characters scene. */
export function rosterEmptyHint(
  result: FleetRosterResult | null,
  signedIn: boolean,
): string {
  if (!signedIn) {
    return "Sign in with Grudge ID to load your Voxel Realms heroes (era=voxel).";
  }
  if (result?.status === "unauthorized") {
    return "Session expired (401). Sign in again — heroes stay on Builder Postgres.";
  }
  if (result?.fromCache) {
    return "Using cached roster (Builder unreachable). Play continues with last known heroes.";
  }
  return "No Voxel heroes yet. Create at Character Studio with era=voxel, then refresh.";
}

/**
 * Resolve selection for Realms: URL/storage → first **voxel** roster hero.
 * Never returns null — empty roster / guest → Explorer (box_hero body).
 */
export function pickActiveCharacter(
  roster: FleetCharacter[],
  preferredId?: string | null,
  guestName?: string | null,
): FleetCharacter {
  const explorer = (): FleetCharacter => ({
    id: GUEST_EXPLORER_ID,
    name: guestName || "Explorer",
    raceId: "explorer",
    classId: "explorer",
    level: 1,
    gameEra: VOXEL_ERA,
    config: {
      avatarKey: "grudge_explorer",
      pipeline: "explorer_mixamo",
      baseId: "explorer",
      guest: true,
    },
  });
  const playable = roster.filter(
    (c) => c.gameEra !== "warlords" && c.sourceEra !== "warlords",
  );
  if (!playable.length) return explorer();
  const want =
    preferredId ||
    getSelectedCharacterId() ||
    getSelectedCharacterIdForEra("voxel");
  if (want && want !== GUEST_EXPLORER_ID) {
    const hit = playable.find((c) => c.id === want);
    if (hit) {
      setSelectedCharacterId(hit.id);
      setSelectedCharacterIdForEra("voxel", hit.id);
      return hit;
    }
  }
  if (want === GUEST_EXPLORER_ID) return explorer();
  setSelectedCharacterId(playable[0]!.id);
  setSelectedCharacterIdForEra("voxel", playable[0]!.id);
  return playable[0]!;
}

/**
 * Signed-in Realms: own a voxel UUID explorer or mint one on Builder.
 * Does not invent a second roster DB. Guest stays guest_explorer (not a UUID).
 */
export async function ensureVoxelExplorerHero(opts?: {
  name?: string;
}): Promise<FleetCharacter | null> {
  if (!loadGrudgeSession()?.sessionToken) return null;
  const roster = await fetchFleetCharacters();
  const active = pickActiveCharacter(roster, getSelectedCharacterIdForEra("voxel"), opts?.name);
  if (assertVoxelPlayAccess(active).ok) return active;
  const uuidHero = roster.find(
    (c) => assertVoxelPlayAccess(c).ok,
  );
  if (uuidHero) {
    setSelectedCharacterId(uuidHero.id);
    setSelectedCharacterIdForEra("voxel", uuidHero.id);
    return uuidHero;
  }
  try {
    const res = await fleetApiFetch("/api/characters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: (opts?.name || "Explorer").slice(0, 32),
        era: VOXEL_ERA,
        gameEra: VOXEL_ERA,
        race: "explorer",
        raceId: "explorer",
        classId: "explorer",
        className: "explorer",
        config: {
          baseId: "explorer",
          avatarKey: "grudge_explorer",
          pipeline: "explorer_mixamo",
          renderPipeline: "voxel",
        },
      }),
    });
    if (!res.ok) return active.id === GUEST_EXPLORER_ID ? null : active;
    const raw = (await res.json()) as Record<string, unknown>;
    const row = (raw.character || raw.data || raw) as Record<string, unknown>;
    const mapped = mapCharacter(row, VOXEL_ERA);
    if (mapped && isPlayCharacterUuid(mapped.id)) {
      mapped.gameEra = mapped.gameEra || VOXEL_ERA;
      mapped.config = {
        ...(mapped.config || {}),
        avatarKey: "grudge_explorer",
        pipeline: "explorer_mixamo",
        baseId: "explorer",
      };
      setSelectedCharacterId(mapped.id);
      setSelectedCharacterIdForEra("voxel", mapped.id);
      return mapped;
    }
  } catch {
    /* Foundry create remains the backup */
  }
  return null;
}

/** baseId for voxel body resolve (explorer default on Realms maps). */
export function characterBaseId(ch: FleetCharacter | null | undefined): string {
  const fromConfig =
    ch?.config && typeof ch.config.baseId === "string"
      ? ch.config.baseId
      : null;
  return fromConfig || getStoredBaseId() || "explorer";
}

/** Read Realms bag from character.saveData without touching Open/Warlords keys. */
export function realmsBagFromCharacter(
  ch: FleetCharacter | null | undefined,
): Record<string, unknown> {
  if (!ch?.saveData) return {};
  const bag = ch.saveData[REALMS_NS] ?? ch.saveData.voxel;
  return bag && typeof bag === "object" ? (bag as Record<string, unknown>) : {};
}

/**
 * Merge Realms progress into Builder character saveData (namespaced).
 * Does not touch saveData.warlords or saveData.open.
 */
export async function saveRealmsCharacterBag(
  characterId: string,
  ch: FleetCharacter | null | undefined,
  bagPatch: Record<string, unknown>,
): Promise<boolean> {
  if (!characterId || !loadGrudgeSession()?.sessionToken) return false;
  const prev = realmsBagFromCharacter(ch);
  const nextBag = { ...prev, ...bagPatch, updatedAt: Date.now() };
  const saveData = {
    ...(ch?.saveData || {}),
    [REALMS_NS]: nextBag,
  };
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
