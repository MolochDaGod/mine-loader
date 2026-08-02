/**
 * Fleet characters — GrudgeBuilder **Postgres** SSOT (not D1, not Realms DB).
 *
 * **Warlords era** (grudgewarlords.com / client.grudge-studio.com) and
 * **Voxel era** (mineloader.grudge-studio.com) share the same account JWT and
 * the same hero table. Mine-Loader **displays** a union of warlords + voxel
 * (+ nexus) so Foundry heroes work in Realms without a second character DB.
 *
 * Namespaced progress (no clobber):
 *   saveData.open      — Open / Danger Room
 *   saveData.realms    — Mine-Loader bag / Realms
 *   saveData.warlords  — Warlords professions (Builder / client)
 *
 * @see characterEras.ts · docs/CHARACTER_ERAS.md · docs/WARLORDS_VOXEL_BRIDGE.md
 */
import {
  fleetApiFetch,
  getSelectedCharacterId,
  setSelectedCharacterId,
  loadGrudgeSession,
} from "./grudgeAuth";
import {
  APP_ROSTER_FETCH_ERAS,
  BUILDER_API_BASES,
  characterListPathsForEra,
  getSelectedCharacterIdForEra,
  setSelectedCharacterIdForEra,
  type FleetEraId,
} from "./characterEras";
import { getStoredBaseId } from "./playHandoff";

const REALMS_NS = "realms";
const WARLORDS_NS = "warlords";
const ROSTER_CACHE_KEY = "grudge_realms_fleet_roster_v2";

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
  /** Which fetch batch this row came from (warlords preferred over voxel clone) */
  sourceEra?: FleetEraId | "unscoped";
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

  // Voxel body form: Warlords race kits keep raceId; bare heroes default explorer.
  const defaultBase =
    baseFromConfig ||
    (gameEra === "warlords" || sourceEra === "warlords"
      ? raceIdToExplorerBase(
          c.raceId
            ? String(c.raceId)
            : c.race
              ? String(c.race)
              : undefined,
        )
      : "explorer");

  return {
    id,
    name: String(c.name || c.displayName || "Hero"),
    raceId: c.raceId
      ? String(c.raceId)
      : c.race
        ? String(c.race)
        : c.race_id
          ? String(c.race_id)
          : defaultBase === "explorer"
            ? "explorer"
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

/** Map Warlords race id → voxel play form when no explicit baseId. */
function raceIdToExplorerBase(raceId?: string): string {
  if (!raceId) return "explorer";
  const r = raceId.toLowerCase();
  if (r.includes("human") || r === "wk" || r.startsWith("wk_")) return "explorer";
  // grudge6 races keep race id as base for future mesh resolve
  return raceId;
}

/**
 * Merge era batches by character id — first batch wins (warlords before voxel).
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

async function fetchEraList(era: FleetEraId | "unscoped"): Promise<FleetCharacter[]> {
  const pathLists =
    era === "unscoped"
      ? [["/api/characters"]]
      : [characterListPathsForEra(era)];

  for (const base of BUILDER_API_BASES) {
    for (const paths of pathLists) {
      for (const path of paths) {
        try {
          const url = base ? `${base.replace(/\/+$/, "")}${path}` : path;
          const r = base
            ? await fetch(url, {
                headers: authHeaders(),
                credentials: "include",
                signal: AbortSignal.timeout(12000),
              })
            : await fleetApiFetch(path, { method: "GET" });
          if (r.status === 401 || r.status === 403) return [];
          if (!r.ok) continue;
          const data = await r.json();
          const list = Array.isArray(data)
            ? data
            : Array.isArray(data?.characters)
              ? data.characters
              : Array.isArray(data?.results)
                ? data.results
                : [];
          return list
            .map((c: Record<string, unknown>) =>
              mapCharacter(c, era === "unscoped" ? "unscoped" : era),
            )
            .filter((c: FleetCharacter | null): c is FleetCharacter => !!c);
        } catch {
          /* try next */
        }
      }
    }
  }
  return [];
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
    return Array.isArray(parsed) ? parsed : [];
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
 * List heroes for Realms: **warlords ∪ voxel ∪ nexus** (warlords first).
 * Strengthens Warlords era → Voxel play with one account / one Foundry create.
 */
export async function fetchFleetCharacters(): Promise<FleetCharacter[]> {
  if (!loadGrudgeSession()?.sessionToken) {
    return readRosterCache();
  }

  const batches: FleetCharacter[][] = [];
  for (const era of APP_ROSTER_FETCH_ERAS) {
    const list = await fetchEraList(era);
    if (list.length) batches.push(list);
  }
  // Fallback unscoped if eras empty (older Builder)
  if (!batches.some((b) => b.length)) {
    const bare = await fetchEraList("unscoped");
    if (bare.length) batches.push(bare);
  }

  const merged = mergeEraRosters(batches);
  if (merged.length) writeRosterCache(merged);
  else {
    const cached = readRosterCache();
    if (cached.length) return cached;
  }
  return merged;
}

/** Resolve selection: URL/storage → first roster hero. */
export function pickActiveCharacter(
  roster: FleetCharacter[],
  preferredId?: string | null,
): FleetCharacter | null {
  if (!roster.length) return null;
  const want =
    preferredId ||
    getSelectedCharacterId() ||
    getSelectedCharacterIdForEra("voxel") ||
    getSelectedCharacterIdForEra("warlords");
  if (want) {
    const hit = roster.find((c) => c.id === want);
    if (hit) {
      setSelectedCharacterId(hit.id);
      setSelectedCharacterIdForEra("voxel", hit.id);
      if (hit.gameEra === "warlords" || hit.sourceEra === "warlords") {
        setSelectedCharacterIdForEra("warlords", hit.id);
      }
      return hit;
    }
  }
  setSelectedCharacterId(roster[0].id);
  setSelectedCharacterIdForEra("voxel", roster[0].id);
  return roster[0];
}

/** baseId for voxel body resolve (explorer default). */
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

export function warlordsBagFromCharacter(
  ch: FleetCharacter | null | undefined,
): Record<string, unknown> {
  if (!ch?.saveData) return {};
  const bag = ch.saveData[WARLORDS_NS];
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
