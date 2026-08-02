/**
 * Multi-era character sharing — fleet SSOT outline.
 *
 * One Grudge account · many eras · **4 slots per era**.
 *
 * | Kind | Eras | Character store |
 * |------|------|-----------------|
 * | **Shared fleet** | warlords, voxel, nexus, armada, game | Railway Builder Postgres `/api/characters?era=` |
 * | **Independent** | flare (example), custom satellites | Game-owned DB/API; only SSO links the human |
 *
 * Apps pick which eras they **read** and **write**. Mine-Loader (Realms / voxel)
 * reads warlords + voxel (+ optional nexus) so Foundry heroes appear in play,
 * while still allowing a voxel-native 4-slot roster later.
 *
 * @see docs/CHARACTER_ERAS.md
 */

/** Fleet eras stored on Builder Postgres (`gameEra` column). */
export type FleetEraId =
  | "warlords"
  | "voxel"
  | "nexus"
  | "armada"
  | "game";

/**
 * Full product surface — includes independent systems that do **not** share
 * the Builder character table (only Grudge ID SSO).
 */
export type CharacterSystemId = FleetEraId | "flare" | "independent";

export type CharacterStorage =
  /** Shared Railway Postgres via /api/characters */
  | "fleet_postgres"
  /** App-local only (guest / offline / device cache) */
  | "app_local"
  /** Separate game API (Flare heroes, etc.) — not fleet characters */
  | "independent_api";

export interface EraCharacterPolicy {
  id: CharacterSystemId;
  label: string;
  blurb: string;
  /** Always 4 for fleet 4-slot scenes unless noted */
  slotCount: number;
  storage: CharacterStorage;
  /** Query value for GET /api/characters?era= (fleet only) */
  apiEra?: FleetEraId;
  /**
   * Other fleet eras this app may **display** as playable (union roster).
   * Write/create still targets `apiEra` / Foundry with this era's create URL.
   */
  shareFrom?: FleetEraId[];
  /** Foundry / create funnel */
  createUrl?: string;
  /** 4-slot select scene key (UI / Foundry / in-app) */
  sceneKey: string;
  /** Deep-link host for live play after select */
  playHosts?: string[];
  /** If true, this system never lists Builder heroes */
  independent: boolean;
}

/** Canonical policies — product outline for all Grudge Studio eras. */
export const CHARACTER_ERA_POLICIES: Record<
  CharacterSystemId,
  EraCharacterPolicy
> = {
  warlords: {
    id: "warlords",
    label: "Warlords",
    blurb:
      "Grudge6 Foundry heroes — play ONLY on Warlords hosts (grudgewarlords.com / client). Not Mine-Loader maps.",
    slotCount: 4,
    storage: "fleet_postgres",
    apiEra: "warlords",
    shareFrom: ["warlords"],
    createUrl:
      "https://character.grudge-studio.com/foundry?era=warlords&mode=create",
    sceneKey: "era_scene_warlords_4slot",
    playHosts: [
      "https://grudgewarlords.com",
      "https://client.grudge-studio.com",
      "https://open.grudge-studio.com",
    ],
    independent: false,
  },
  voxel: {
    id: "voxel",
    label: "Voxel / Realms",
    blurb:
      "Mine-Loader Realms 4-slot heroes only. Separate roster from Warlords era — not the same playable hero on voxel maps.",
    slotCount: 4,
    storage: "fleet_postgres",
    apiEra: "voxel",
    /** Voxel play roster only — do NOT union Warlords heroes into Realms play */
    shareFrom: ["voxel"],
    createUrl:
      "https://character.grudge-studio.com/foundry?era=voxel&mode=create",
    sceneKey: "era_scene_voxel_4slot",
    playHosts: [
      "https://mineloader.grudge-studio.com",
      "https://mine.grudge-studio.com",
      "https://mine-loader.vercel.app",
    ],
    independent: false,
  },
  nexus: {
    id: "nexus",
    label: "Nexus",
    blurb: "Nexus-era heroes (shared fleet table, era=nexus).",
    slotCount: 4,
    storage: "fleet_postgres",
    apiEra: "nexus",
    shareFrom: ["nexus", "warlords"],
    createUrl:
      "https://character.grudge-studio.com/foundry?era=nexus&mode=create",
    sceneKey: "era_scene_nexus_4slot",
    playHosts: ["https://open.grudge-studio.com"],
    independent: false,
  },
  armada: {
    id: "armada",
    label: "Armada",
    blurb: "Naval / Armada era roster (shared fleet table, era=armada).",
    slotCount: 4,
    storage: "fleet_postgres",
    apiEra: "armada",
    shareFrom: ["armada", "warlords"],
    createUrl:
      "https://character.grudge-studio.com/foundry?era=armada&mode=create",
    sceneKey: "era_scene_armada_4slot",
    playHosts: ["https://client.grudge-studio.com"],
    independent: false,
  },
  game: {
    id: "game",
    label: "Game (generic)",
    blurb: "Catch-all fleet era for experimental / unscoped fleet titles.",
    slotCount: 4,
    storage: "fleet_postgres",
    apiEra: "game",
    shareFrom: ["game", "warlords"],
    createUrl:
      "https://character.grudge-studio.com/foundry?era=game&mode=create",
    sceneKey: "era_scene_game_4slot",
    independent: false,
  },
  flare: {
    id: "flare",
    label: "Flare Heroes",
    blurb:
      "Independent character system — Flare owns heroes. Grudge ID only for login; no /api/characters?era=flare.",
    slotCount: 4,
    storage: "independent_api",
    sceneKey: "era_scene_flare_4slot",
    independent: true,
  },
  independent: {
    id: "independent",
    label: "Independent game",
    blurb:
      "Template for any title with its own character CRUD. SSO optional; roster never mixes into Builder eras.",
    slotCount: 4,
    storage: "independent_api",
    sceneKey: "era_scene_independent_4slot",
    independent: true,
  },
};

/** Which system Mine-Loader / Realms uses for its 4-slot scene. */
export const APP_CHARACTER_SYSTEM: CharacterSystemId = "voxel";

/**
 * Canonical fleet era string for Mine-Loader / Realms — use this everywhere
 * (query `?era=`, Foundry create, handoff, POST create body). Never invent
 * "realms" / "mine-loader" as API era values.
 */
export const VOXEL_ERA: FleetEraId = "voxel";

/**
 * Eras to query for Mine-Loader **playable** roster.
 * Always `[VOXEL_ERA]` so patterns stay consistent with era=warlords on Warlords.
 */
export const APP_ROSTER_FETCH_ERAS: FleetEraId[] = [VOXEL_ERA];

export function getEraPolicy(
  id: CharacterSystemId | string,
): EraCharacterPolicy {
  if (id in CHARACTER_ERA_POLICIES) {
    return CHARACTER_ERA_POLICIES[id as CharacterSystemId];
  }
  return CHARACTER_ERA_POLICIES.independent;
}

export function isFleetEra(id: string): id is FleetEraId {
  return (
    id === "warlords" ||
    id === "voxel" ||
    id === "nexus" ||
    id === "armada" ||
    id === "game"
  );
}

/** Paths to try for a fleet era list (query variants Builder may accept). */
export function characterListPathsForEra(era: FleetEraId): string[] {
  return [
    `/api/characters?era=${encodeURIComponent(era)}`,
    `/api/characters?gameEra=${encodeURIComponent(era)}`,
    `/api/characters?game_era=${encodeURIComponent(era)}`,
  ];
}

/**
 * Builder API bases for character list.
 * Vercel/edge: same-origin rewrite first, then Railway.
 * Replit publish: Railway first (no /api/characters rewrite → 404).
 */
function detectReplitHost(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const h = window.location.hostname.toLowerCase();
    return (
      h.endsWith(".replit.app") ||
      h.endsWith(".replit.dev") ||
      h.endsWith(".repl.co")
    );
  } catch {
    return false;
  }
}

const BUILDER_ABS = (
  (typeof import.meta !== "undefined" &&
    (import.meta as { env?: { VITE_GRUDGE_API_BASE?: string } }).env
      ?.VITE_GRUDGE_API_BASE) ||
  "https://grudge-api-production-0d46.up.railway.app"
).replace(/\/+$/, "");

export const BUILDER_API_BASES: readonly string[] = detectReplitHost()
  ? [BUILDER_ABS, ""]
  : ["", BUILDER_ABS];

const SELECTED_BY_ERA_KEY = "grudge.selectedCharacterByEra";

/** Per-era active character (4-slot selection persistence). */
export function getSelectedCharacterIdForEra(era: string): string | null {
  try {
    const raw = localStorage.getItem(SELECTED_BY_ERA_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[era] || null;
  } catch {
    return null;
  }
}

export function setSelectedCharacterIdForEra(
  era: string,
  characterId: string | null,
): void {
  try {
    const raw = localStorage.getItem(SELECTED_BY_ERA_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, string>;
    if (characterId) map[era] = characterId;
    else delete map[era];
    localStorage.setItem(SELECTED_BY_ERA_KEY, JSON.stringify(map));
  } catch {
    /* private mode */
  }
}

/**
 * Outline: every fleet era gets a 4-slot scene (Foundry hub or in-app).
 * Independent systems implement the same UX with their own API.
 */
export interface FourSlotSceneOutline {
  sceneKey: string;
  era: CharacterSystemId;
  slots: 4;
  actions: {
    empty: "create" | "import" | "disabled";
    filled: "select" | "edit" | "enter_play" | "delete";
  };
  createUrl?: string;
  enterPlay: string;
}

export function fourSlotSceneOutline(
  era: CharacterSystemId,
): FourSlotSceneOutline {
  const p = getEraPolicy(era);
  return {
    sceneKey: p.sceneKey,
    era,
    slots: 4,
    actions: {
      empty: p.independent ? "create" : "create",
      filled: "enter_play",
    },
    createUrl: p.createUrl,
    enterPlay: p.playHosts?.[0] ?? "/#/play",
  };
}

export const FLEET_ERA_LIST: FleetEraId[] = [
  "warlords",
  "voxel",
  "nexus",
  "armada",
  "game",
];
