/**
 * Fleet play handoff — mineloader.grudge-studio.com
 *
 * Open / Foundry / launcher deep links pass:
 *   sso_token, characterId, baseId=explorer, **era=voxel**, mode, mapId, room
 *
 * **era=voxel is required** for Realms playable heroes (consistent with
 * era=warlords on grudgewarlords.com). Warlords heroes are a different roster.
 *
 * Modes:
 *   harvest — Minecraft-like gather/build
 *   drc | combat — DRC combat with voxel-era explorer avatar
 *   free — default play on map/world
 *   lobby — multiplayer world list / rooms
 *
 * Maps: client templates (starter-village, dungeons, …) or server room codes.
 */
import {
  MAP_TEMPLATES,
  DUNGEON_TEMPLATES,
  type MapTemplate,
} from "./mapTemplates";
import { VOXEL_ERA } from "./characterEras";

export type PlayMode = "harvest" | "drc" | "combat" | "free" | "lobby";

export type PlayHandoff = {
  mode: PlayMode;
  /**
   * Always voxel for Mine-Loader. Stored for pattern parity with Warlords handoffs.
   */
  era: typeof VOXEL_ERA;
  /** Pre-made map template id or seed map id */
  mapId: string | null;
  /** Multiplayer room / invite code */
  room: string | null;
  /** Voxel body form — default explorer */
  baseId: string;
  raceId: string | null;
  characterId: string | null;
  /** Auto-enter engine Play mode (not editor/view) after load */
  autoPlay: boolean;
  /** Prefer combat systems (DRC) vs gather-first (harvest) */
  combatFocus: boolean;
  harvestFocus: boolean;
};

const STORAGE_KEY = "voxelrealms.playHandoff";
const BASE_ID_KEYS = ["voxelrealms.baseId", "grudge.open.baseId"] as const;

const ALL_TEMPLATES: MapTemplate[] = [
  ...MAP_TEMPLATES,
  ...DUNGEON_TEMPLATES,
];

function paramFromSearchOrHash(name: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search);
    const fromQ = q.get(name);
    if (fromQ) return fromQ;
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw) return null;
    if (raw.includes("?")) {
      const qs = raw.split("?")[1] || "";
      return new URLSearchParams(qs).get(name);
    }
    if (!raw.startsWith("/")) {
      return new URLSearchParams(raw).get(name);
    }
  } catch {
    /* */
  }
  return null;
}

function normalizeMode(raw: string | null | undefined): PlayMode {
  const m = (raw || "").toLowerCase().trim();
  if (m === "harvest" || m === "gather" || m === "survival") return "harvest";
  if (m === "drc" || m === "danger" || m === "combat" || m === "pvp") {
    return m === "combat" || m === "pvp" ? "combat" : "drc";
  }
  if (m === "lobby" || m === "multiplayer" || m === "mp") return "lobby";
  if (m === "free" || m === "play" || m === "open") return "free";
  return "free";
}

/** Read handoff from URL (and optional prior session stash). */
export function readPlayHandoffFromUrl(): PlayHandoff {
  const mode = normalizeMode(paramFromSearchOrHash("mode"));
  const mapId =
    paramFromSearchOrHash("mapId") ||
    paramFromSearchOrHash("map") ||
    paramFromSearchOrHash("template") ||
    null;
  const room =
    paramFromSearchOrHash("room") ||
    paramFromSearchOrHash("code") ||
    paramFromSearchOrHash("w") ||
    null;
  const baseId =
    paramFromSearchOrHash("baseId") ||
    paramFromSearchOrHash("base_id") ||
    "explorer";
  const raceId =
    paramFromSearchOrHash("raceId") || paramFromSearchOrHash("race_id") || null;
  const characterId =
    paramFromSearchOrHash("characterId") ||
    paramFromSearchOrHash("character_id") ||
    null;
  // Force voxel era for Realms — ignore warlords/nexus in play handoff
  const eraParam = (
    paramFromSearchOrHash("era") ||
    paramFromSearchOrHash("gameEra") ||
    ""
  ).toLowerCase();
  if (eraParam && eraParam !== VOXEL_ERA && eraParam !== "realms" && eraParam !== "mine-loader") {
    console.warn(
      `[playHandoff] ignoring non-voxel era="${eraParam}" on Realms host; play roster is era=${VOXEL_ERA}`,
    );
  }

  const combatFocus = mode === "drc" || mode === "combat";
  const harvestFocus = mode === "harvest";
  const autoPlay =
    mode === "harvest" ||
    mode === "drc" ||
    mode === "combat" ||
    mode === "free" ||
    !!mapId ||
    !!room;

  return {
    mode,
    era: VOXEL_ERA,
    mapId,
    room,
    baseId: baseId || "explorer",
    raceId,
    characterId,
    autoPlay: mode === "lobby" ? false : autoPlay,
    combatFocus,
    harvestFocus,
  };
}

export function savePlayHandoff(h: PlayHandoff): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(h));
    for (const k of BASE_ID_KEYS) {
      sessionStorage.setItem(k, h.baseId);
      localStorage.setItem(k, h.baseId);
    }
  } catch {
    /* */
  }
}

export function loadPlayHandoff(): PlayHandoff | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PlayHandoff>;
    if (!p || typeof p !== "object") return null;
    return {
      mode: normalizeMode(p.mode as string),
      era: VOXEL_ERA,
      mapId: p.mapId ?? null,
      room: p.room ?? null,
      baseId: p.baseId || "explorer",
      raceId: p.raceId ?? null,
      characterId: p.characterId ?? null,
      autoPlay: p.autoPlay !== false,
      combatFocus: !!(p.combatFocus || p.mode === "drc" || p.mode === "combat"),
      harvestFocus: !!(p.harvestFocus || p.mode === "harvest"),
    };
  } catch {
    return null;
  }
}

/** Capture URL → session once; merge with existing stash. */
export function capturePlayHandoff(): PlayHandoff {
  const fromUrl = readPlayHandoffFromUrl();
  const prev = loadPlayHandoff();
  const hasUrlSignal =
    !!paramFromSearchOrHash("mode") ||
    !!paramFromSearchOrHash("mapId") ||
    !!paramFromSearchOrHash("map") ||
    !!paramFromSearchOrHash("room") ||
    !!paramFromSearchOrHash("baseId") ||
    !!paramFromSearchOrHash("characterId");

  const merged: PlayHandoff = hasUrlSignal
    ? {
        ...fromUrl,
        era: VOXEL_ERA,
        characterId: fromUrl.characterId || prev?.characterId || null,
        baseId: fromUrl.baseId || prev?.baseId || "explorer",
      }
    : prev
      ? { ...prev, era: VOXEL_ERA }
      : fromUrl;

  savePlayHandoff(merged);
  return merged;
}

export function getStoredBaseId(): string {
  try {
    for (const k of BASE_ID_KEYS) {
      const v = sessionStorage.getItem(k) || localStorage.getItem(k);
      if (v) return v;
    }
  } catch {
    /* */
  }
  return loadPlayHandoff()?.baseId || "explorer";
}

export function findMapTemplate(mapId: string | null | undefined): MapTemplate | null {
  if (!mapId) return null;
  const id = mapId.toLowerCase().trim();
  return (
    ALL_TEMPLATES.find((t) => t.id === id || t.id === mapId) ||
    ALL_TEMPLATES.find((t) => t.name.toLowerCase().replace(/\s+/g, "-") === id) ||
    null
  );
}

/** All deployable client map ids (smoke / codex). */
export function listDeployableMapIds(): { id: string; name: string; kind: "arena" | "dungeon" }[] {
  return [
    ...MAP_TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      kind: "arena" as const,
    })),
    ...DUNGEON_TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      kind: "dungeon" as const,
    })),
  ];
}

/**
 * Validate a WorldFile from a template for deploy readiness:
 * spawn, colliders optional, dungeon nav grid for dungeons.
 */
export function smokeMapTemplate(tpl: MapTemplate): {
  id: string;
  ok: boolean;
  issues: string[];
  spawn: { x: number; y: number; z: number } | null;
  hasDungeonNav: boolean;
  propCount: number;
  npcCount: number;
  blockEditCount: number;
  cellSize: number | null;
} {
  const issues: string[] = [];
  let spawn: { x: number; y: number; z: number } | null = null;
  let propCount = 0;
  let npcCount = 0;
  let blockEditCount = 0;
  let hasDungeonNav = false;
  let cellSize: number | null = null;

  try {
    const file = tpl.build();
    if (!file?.world) issues.push("missing world params");
    if (typeof file.world?.seed !== "number") issues.push("missing seed");
    if (typeof file.world?.chunkIdx !== "number") issues.push("missing chunkIdx");
    const scene = file.scene;
    if (!scene) {
      issues.push("missing scene");
    } else {
      propCount = scene.props?.length ?? 0;
      npcCount = scene.npcs?.length ?? 0;
      blockEditCount = scene.blockEdits?.length ?? 0;
      if (scene.spawn && typeof scene.spawn.x === "number") {
        spawn = {
          x: scene.spawn.x,
          y: scene.spawn.y ?? 0,
          z: scene.spawn.z,
        };
      } else {
        issues.push("missing player spawn");
      }
      // Uniform cube law: dungeon cellSize must be integer ≥ 2 (1 cube = 1 m)
      const map = scene.map as { kind?: string; cellSize?: number } | undefined;
      if (map?.kind === "dungeon" || tpl.dungeon) {
        cellSize = map?.cellSize ?? tpl.dungeon?.cellSize ?? null;
        if (cellSize != null) {
          if (!Number.isInteger(cellSize) || cellSize < 2) {
            issues.push(`invalid cellSize ${cellSize} (need integer cubes ≥ 2)`);
          }
          // Fleet SSOT corridor width
          if (cellSize !== 6) {
            issues.push(
              `cellSize ${cellSize} ≠ uniform DUNGEON_CELL 6 (cube grid law)`,
            );
          }
        }
      }
      if (tpl.dungeon) {
        hasDungeonNav = true;
        const rows = tpl.dungeon.cells?.length ?? 0;
        if (rows < 3) issues.push("dungeon grid too small for nav");
      }
    }
  } catch (e) {
    issues.push(e instanceof Error ? e.message : "build failed");
  }

  return {
    id: tpl.id,
    ok: issues.length === 0,
    issues,
    spawn,
    hasDungeonNav,
    propCount,
    npcCount,
    blockEditCount,
    cellSize,
  };
}

export function smokeAllMapTemplates(): ReturnType<typeof smokeMapTemplate>[] {
  return ALL_TEMPLATES.map(smokeMapTemplate);
}

/** Post-login navigation path (hash router path without #). */
export function handoffNavigatePath(h: PlayHandoff): string {
  if (h.room) return `/join/${encodeURIComponent(h.room)}`;
  if (h.mode === "lobby" && !h.mapId) return "/lobby";
  if (h.mapId || h.autoPlay) return "/play";
  return "/lobby";
}

export function modeBanner(h: PlayHandoff): string {
  if (h.harvestFocus) {
    return "Harvest mode — gather, place, craft with your explorer avatar.";
  }
  if (h.combatFocus) {
    return "DRC combat — account explorer avatar · weapons · skills · parry/dodge.";
  }
  if (h.mapId) return `Map deploy: ${h.mapId}`;
  return "Free play";
}
