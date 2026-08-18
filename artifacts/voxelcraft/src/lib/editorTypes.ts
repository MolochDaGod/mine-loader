import {
  normalizeDungeon,
  type DungeonRoom,
  type DungeonSpec,
} from "@workspace/dungeon-spec";
import { normalizeCustom, type CustomContent } from "./customContent";
import { normalizeContent, type WorldContentConfig } from "./worldContent";
import { normalizeVillagers, type VillagerEntry } from "./villagers";

// The dungeon spec, its grid alphabet, and the engine-safe normalizer live in
// the shared `@workspace/dungeon-spec` lib so the engine, the 2D minimap, the
// pre-made templates, and the AI dungeon generator (api-server) all agree.
// Re-exported here so existing voxelcraft imports keep resolving from this file.
export type { DungeonRoom, DungeonSpec } from "@workspace/dungeon-spec";
export { DUNGEON_CHARS } from "@workspace/dungeon-spec";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type EditorTool =
  | "select"
  | "placeBlock"
  | "removeBlock"
  | "placeProp"
  | "placeNpc"
  | "collider"
  | "trigger"
  | "path";

export type SceneObjectKind =
  | "prop"
  | "npc"
  | "collider"
  | "trigger"
  | "path"
  | "harvestable";

export interface PropObject {
  id: string;
  kind: "prop";
  model: string;
  pos: Vec3;
  yaw: number;
  scale: number;
  pathId?: string | null;
  speed?: number;
}

export type NpcBehavior = "idle" | "patrol" | "path" | "enemy" | "boss";

export interface NpcObject {
  id: string;
  kind: "npc";
  model: string;
  pos: Vec3;
  yaw: number;
  scale: number;
  /** Optional link to a chat personality from npcs.ts */
  npcId?: string | null;
  behavior: NpcBehavior;
  patrolRadius?: number;
  patrolSpeed?: number;
  pathId?: string | null;
  speed?: number;
  /** When behavior is enemy/boss: link to a Creator foe def (scene.custom.foes)
   *  that overrides the hardcoded combat stats + adds a loot table. */
  customFoeId?: string | null;
}

export interface ColliderObject {
  id: string;
  kind: "collider";
  /** Box center in world units */
  pos: Vec3;
  /** Full box extents (width/height/depth) */
  size: Vec3;
}

export type TriggerEvent = "message" | "spawn" | "quest" | "teleport";

export interface TriggerObject {
  id: string;
  kind: "trigger";
  pos: Vec3;
  size: Vec3;
  event: TriggerEvent;
  message?: string;
  spawnModel?: string;
  questTitle?: string;
  questNpcId?: string;
  teleport?: Vec3;
  once: boolean;
}

export interface PathObject {
  id: string;
  kind: "path";
  waypoints: Vec3[];
  loop: boolean;
  speed: number;
}

/**
 * Authored harvest pin on the map (editor / share / co-op).
 * Runtime state (HP, respawn) lives in HarvestWorld; this is the stable
 * location + definition placement (Grudge hrvl_ / hrvd_ ids).
 */
export interface HarvestableObject {
  id: string;
  kind: "harvestable";
  /** hrvd_<slug> or bare slug */
  defId: string;
  /** hrvl_* stable map location (optional — derived from pos + seed if absent) */
  locationId?: string;
  pos: Vec3;
  yaw: number;
  scale: number;
  /** Collision layer override (defaults from def) */
  layer?: number;
}

export interface BlockEdit {
  x: number;
  y: number;
  z: number;
  /** Block type name, or null when the cell was carved to air */
  type: string | null;
}

/**
 * A pre-made bounded "arena" map. When present, the engine generates a finite
 * containment box (bedrock floor + stone + ore lining, sunken water pool,
 * perimeter walls) instead of the infinite procedural terrain — the authored
 * npcs/props laid on top supply the village + animals. All measurements are in
 * voxels. The footprint is the chunk size (set by world.chunkIdx).
 */
export interface ArenaSpec {
  kind: "arena";
  /** Grass surface Y of the flat interior (play floor). */
  ground: number;
  /** Perimeter wall height above the ground surface. */
  wallHeight: number;
  /** Perimeter wall thickness in blocks. */
  wallThickness: number;
  /** Unbreakable bedrock layers at the very bottom of the box. */
  bedrockLayers: number;
  /** Solid stone layers above the bedrock. */
  stoneLayers: number;
  /** Rare-ore lining layers above the stone. */
  oreLayers: number;
  /** Sunken water pool footprint + depth (origin x/z, width, length, depth). */
  water: { x: number; z: number; w: number; l: number; depth: number };
  /** Floor (surface cap) block override for the interior. Default "grass". */
  floorBlock?: string;
  /** Perimeter-wall + pillar block override. Default "brickGrey". */
  wallBlock?: string;
  /** Dense Three.js grass field over the interior meadow (island test maps). */
  grassField?: boolean;
  /** Optional meadow center for grass scatter (defaults to arena center). */
  grassCenter?: { x: number; z: number };
  /** Half-extent of grass scatter box (defaults ~30% of chunk). */
  grassHalfExtents?: { x: number; z: number };
  /** Unbreakable cover columns: square pillars (half-extent r) rising `height`
   *  blocks above the floor — line-of-sight blockers + kiting cover for boss
   *  fights. */
  pillars?: { x: number; z: number; r: number; height: number }[];
  /** Optional staged, animated arena boss spawned at x/z (drives the boss HUD). */
  boss?: { x: number; z: number; name: string; scale?: number } | null;
  /** Optional extra melee enemies ("adds") for team fights. */
  minions?: { x: number; z: number; scale?: number }[];
  /** Optional friendly NPC allies that fight alongside the player ("the team").
   *  Each carries a loadout (weapon + skills) that the ally brain
   *  (`allyRoles.ts`) turns into a combat role at Play time. */
  allies?: {
    x: number;
    z: number;
    name?: string;
    weapon?: string;
    skills?: string[];
    scale?: number;
  }[];
}

export type MapSpec = ArenaSpec | DungeonSpec;

export interface SceneDoc {
  version: 1;
  props: PropObject[];
  npcs: NpcObject[];
  colliders: ColliderObject[];
  triggers: TriggerObject[];
  paths: PathObject[];
  /** Authored harvest pins (trees/ore/scrap) — identifiable by location UUID. */
  harvestables?: HarvestableObject[];
  blockEdits: BlockEdit[];
  /** Player spawn point for Play mode */
  spawn?: Vec3 | null;
  /** Optional pre-made bounded map; absent/null = infinite procedural world. */
  map?: MapSpec | null;
  /** Creator content (custom foes, missions, movement presets); rides the
   *  scene so it persists, exports, shares, and relays with everything else. */
  custom?: CustomContent | null;
  /** Pre-game setup selections (enabled blocks/gear/NPCs + AI options); rides
   *  the scene so it persists per world and reaches every joiner. null =
   *  everything enabled (the default). */
  content?: WorldContentConfig | null;
  /** World-linked villager roster (named AI personas with home villages);
   *  rides the scene so it persists, exports, shares, and relays. null =
   *  never customized (the classic default cast applies); [] = deliberately
   *  no named villagers. */
  villagers?: VillagerEntry[] | null;
  /** Per-server overlay. Account still owns learned recipes. */
  rules?: { bannedRecipeIds?: string[] } | null;
}

export type SceneObject =
  | PropObject
  | NpcObject
  | ColliderObject
  | TriggerObject
  | PathObject
  | HarvestableObject;

export function emptyScene(): SceneDoc {
  return {
    version: 1,
    props: [],
    npcs: [],
    colliders: [],
    triggers: [],
    paths: [],
    harvestables: [],
    blockEdits: [],
    spawn: null,
    map: null,
    custom: null,
    content: null,
    villagers: null,
    rules: null,
  };
}

/** Validate a possibly-partial map blob into a MapSpec, or null if unusable. */
function normalizeMap(raw: unknown): MapSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const kind = (raw as { kind?: unknown }).kind;
  if (kind === "dungeon") return normalizeDungeon(raw);
  if (kind !== "arena") return null;
  const r = raw as Partial<ArenaSpec> & { water?: Partial<ArenaSpec["water"]> };
  const n = (v: unknown, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : d;
  const w: Partial<ArenaSpec["water"]> = r.water ?? {};
  const str = (v: unknown) =>
    typeof v === "string" && v.length ? v : undefined;
  // Clamp every field from untrusted JSON: bounded coords/sizes so a hostile or
  // garbage map can't drive runaway generation loops or invalid transforms.
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    clamp(n(v, d), lo, hi);
  const scaleOf = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v)
      ? clamp(v, 0.1, 8)
      : undefined;
  const MAX_ENTRIES = 64;
  const pillars = Array.isArray(r.pillars)
    ? r.pillars.slice(0, MAX_ENTRIES).map((raw) => {
        const p = (raw ?? {}) as {
          x?: unknown;
          z?: unknown;
          r?: unknown;
          height?: unknown;
        };
        return {
          x: Math.trunc(num(p.x, 0, -4096, 4096)),
          z: Math.trunc(num(p.z, 0, -4096, 4096)),
          r: Math.trunc(num(p.r, 1, 0, 16)),
          height: Math.trunc(num(p.height, 4, 1, 64)),
        };
      })
    : undefined;
  const minions = Array.isArray(r.minions)
    ? r.minions.slice(0, MAX_ENTRIES).map((raw) => {
        const m = (raw ?? {}) as { x?: unknown; z?: unknown; scale?: unknown };
        return {
          x: Math.trunc(num(m.x, 0, -4096, 4096)),
          z: Math.trunc(num(m.z, 0, -4096, 4096)),
          scale: scaleOf(m.scale),
        };
      })
    : undefined;
  const allies = Array.isArray(r.allies)
    ? r.allies.slice(0, MAX_ENTRIES).map((raw) => {
        const a = (raw ?? {}) as {
          x?: unknown;
          z?: unknown;
          name?: unknown;
          weapon?: unknown;
          skills?: unknown;
          scale?: unknown;
        };
        return {
          x: Math.trunc(num(a.x, 0, -4096, 4096)),
          z: Math.trunc(num(a.z, 0, -4096, 4096)),
          name: str(a.name),
          weapon: str(a.weapon),
          skills: Array.isArray(a.skills)
            ? a.skills
                .slice(0, 16)
                .map((s) => str(s))
                .filter((s): s is string => !!s)
            : undefined,
          scale: scaleOf(a.scale),
        };
      })
    : undefined;
  const b = r.boss && typeof r.boss === "object" ? r.boss : null;
  const boss = b
    ? {
        x: Math.trunc(num(b.x, 0, -4096, 4096)),
        z: Math.trunc(num(b.z, 0, -4096, 4096)),
        name: str(b.name) ?? "Boss",
        scale: scaleOf(b.scale),
      }
    : undefined;
  return {
    kind: "arena",
    ground: Math.trunc(n(r.ground, 48)),
    wallHeight: Math.max(1, Math.trunc(n(r.wallHeight, 15))),
    wallThickness: Math.max(1, Math.trunc(n(r.wallThickness, 2))),
    bedrockLayers: Math.max(1, Math.trunc(n(r.bedrockLayers, 1))),
    stoneLayers: Math.max(0, Math.trunc(n(r.stoneLayers, 3))),
    oreLayers: Math.max(0, Math.trunc(n(r.oreLayers, 1))),
    water: {
      x: Math.trunc(n(w.x, 0)),
      z: Math.trunc(n(w.z, 0)),
      w: Math.max(1, Math.trunc(n(w.w, 30))),
      l: Math.max(1, Math.trunc(n(w.l, 20))),
      depth: Math.max(1, Math.trunc(n(w.depth, 30))),
    },
    floorBlock: str(r.floorBlock),
    wallBlock: str(r.wallBlock),
    pillars,
    boss,
    minions,
    allies,
  };
}

/** Normalize a possibly-partial/old scene blob into a full SceneDoc. */
export function normalizeScene(raw: unknown): SceneDoc {
  const base = emptyScene();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<SceneDoc>;
  return {
    version: 1,
    props: Array.isArray(r.props) ? r.props : [],
    npcs: Array.isArray(r.npcs) ? r.npcs : [],
    colliders: Array.isArray(r.colliders) ? r.colliders : [],
    triggers: Array.isArray(r.triggers) ? r.triggers : [],
    paths: Array.isArray(r.paths) ? r.paths : [],
    harvestables: Array.isArray((r as { harvestables?: unknown }).harvestables)
      ? ((r as { harvestables: HarvestableObject[] }).harvestables)
      : [],
    blockEdits: Array.isArray(r.blockEdits) ? r.blockEdits : [],
    spawn: r.spawn ?? null,
    map: normalizeMap((r as { map?: unknown }).map),
    custom: normalizeCustom((r as { custom?: unknown }).custom),
    content: normalizeContent((r as { content?: unknown }).content),
    villagers: normalizeVillagers((r as { villagers?: unknown }).villagers),
    rules: normalizeSceneRules((r as { rules?: unknown }).rules),
  };
}

function normalizeSceneRules(raw: unknown): SceneDoc["rules"] {
  if (!raw || typeof raw !== "object") return null;
  const banned = (raw as { bannedRecipeIds?: unknown }).bannedRecipeIds;
  if (!Array.isArray(banned)) return { bannedRecipeIds: [] };
  return {
    bannedRecipeIds: banned
      .filter((id): id is string => typeof id === "string")
      .map((id) => id.trim().toLowerCase())
      .filter((id) => /^[a-z0-9_]{2,64}$/.test(id))
      .slice(0, 256),
  };
}

export function cloneScene(scene: SceneDoc): SceneDoc {
  return JSON.parse(JSON.stringify(scene)) as SceneDoc;
}

export function newId(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rnd}`;
}

/** Placeable blocks (ids map directly to engine texture keys via getTexKey). */
export const EDITOR_BLOCKS: { id: string; name: string; emoji: string }[] = [
  { id: "grass", name: "Grass", emoji: "🟩" },
  { id: "dirt", name: "Dirt", emoji: "🟫" },
  { id: "stone", name: "Stone", emoji: "🪨" },
  { id: "sand", name: "Sand", emoji: "🟨" },
  { id: "snow", name: "Snow", emoji: "⬜" },
  { id: "log", name: "Wood", emoji: "🪵" },
  { id: "woodPlanks", name: "Planks", emoji: "🟫" },
  { id: "leaves", name: "Leaves", emoji: "🍃" },
  { id: "brickRed", name: "Red Bricks", emoji: "🧱" },
  { id: "brickGrey", name: "Stone Bricks", emoji: "🧱" },
  { id: "brickDark", name: "Dark Bricks", emoji: "🧱" },
  { id: "brickYellow", name: "Sandstone", emoji: "🟨" },
  { id: "ice", name: "Ice", emoji: "🧊" },
  { id: "diamond", name: "Diamond Ore", emoji: "💎" },
  { id: "coal", name: "Coal Ore", emoji: "⚫" },
  { id: "question", name: "Question", emoji: "❓" },
  { id: "exclamation", name: "Exclamation", emoji: "❗" },
  { id: "blockSquare", name: "Crate", emoji: "📦" },
  { id: "blockBlank", name: "Blank", emoji: "⬜" },
];

export const TRIGGER_EVENTS: { id: TriggerEvent; name: string; emoji: string }[] =
  [
    { id: "message", name: "Show Message", emoji: "💬" },
    { id: "spawn", name: "Spawn Object", emoji: "✨" },
    { id: "quest", name: "Give Quest", emoji: "📜" },
    { id: "teleport", name: "Teleport", emoji: "🌀" },
  ];
