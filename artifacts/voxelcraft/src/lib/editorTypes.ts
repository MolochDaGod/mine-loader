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
  | "path";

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

/**
 * A modular grid-based dungeon map. The layout is an ASCII grid: each character
 * is one square cell (see DUNGEON_CHARS) encoding both whether the cell is solid
 * rock (a wall) or carved open floor, AND an optional feature/role baked onto an
 * open cell (lava/water pool, spike trap, chest, crystal, torch, statue, pillar,
 * altar, well, ritual, door, cracked-wall passage, the player entrance, enemy
 * spawns, the boss). The engine's `genDungeon` turns this into a fully enclosed
 * 3D voxel dungeon (solid rock walls, carved rooms + corridors, a ceiling cap).
 * Like the arena spec it rides `SceneDoc.map`, so it flows through solo saves +
 * multiplayer snapshots for free. Measurements are in voxels; world footprint =
 * grid size × cellSize and must fit the chunk (set by world.chunkIdx).
 */
export interface DungeonRoom {
  /** Label shown on the 2D minimap. */
  name: string;
  /** Room rect in GRID cells (origin + size). */
  x: number;
  z: number;
  w: number;
  l: number;
  /** Ceiling height in blocks above the floor for cells inside this rect. */
  height: number;
}

export interface DungeonSpec {
  kind: "dungeon";
  /** World blocks per grid cell. */
  cellSize: number;
  /** Floor surface Y (entities stand at floorY + 1). */
  floorY: number;
  /** Ceiling height (blocks) for open cells not inside any room rect. */
  corridorHeight: number;
  /** Solid wall/void block. Default "brickGrey". */
  wallBlock?: string;
  /** Floor cap block. Default "stone". */
  floorBlock?: string;
  /** Ceiling cap block. Default "brickDark". */
  ceilingBlock?: string;
  /** Unbreakable bedrock layers at the very bottom. Default 2. */
  bedrockLayers?: number;
  /** ASCII layout rows (top→bottom = +z). Each char is one cell. */
  cells: string[];
  /** Optional per-room ceiling heights + labels (rects in grid cells). */
  rooms?: DungeonRoom[];
  /** Boss name/scale; its position comes from the 'B' cell in the grid. */
  boss?: { name: string; scale?: number } | null;
}

export type MapSpec = ArenaSpec | DungeonSpec;

export interface SceneDoc {
  version: 1;
  props: PropObject[];
  npcs: NpcObject[];
  colliders: ColliderObject[];
  triggers: TriggerObject[];
  paths: PathObject[];
  blockEdits: BlockEdit[];
  /** Player spawn point for Play mode */
  spawn?: Vec3 | null;
  /** Optional pre-made bounded map; absent/null = infinite procedural world. */
  map?: MapSpec | null;
}

export type SceneObject =
  | PropObject
  | NpcObject
  | ColliderObject
  | TriggerObject
  | PathObject;

export function emptyScene(): SceneDoc {
  return {
    version: 1,
    props: [],
    npcs: [],
    colliders: [],
    triggers: [],
    paths: [],
    blockEdits: [],
    spawn: null,
    map: null,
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

/**
 * The dungeon grid alphabet. Each character is one square cell; uppercase/symbol
 * chars bake a feature or role onto an open floor cell. Anything not listed (and
 * space) is treated as solid rock (a wall). Shared by the builder + minimap.
 */
export const DUNGEON_CHARS = {
  WALL: "#",
  FLOOR: ".",
  DOOR: "D",
  ENTRANCE: "E",
  BOSS: "B",
  ENEMY: "e",
  LAVA: "L",
  WATER: "~",
  SPIKE: "^",
  CHEST: "C",
  CRYSTAL: "*",
  ALTAR: "A",
  WELL: "O",
  PILLAR: "I",
  TORCH: "T",
  STATUE: "S",
  RITUAL: "R",
  CRACKED: "K",
} as const;

/** Validate a possibly-partial dungeon blob into a DungeonSpec, or null. */
function normalizeDungeon(raw: unknown): DungeonSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<DungeonSpec>;
  if (r.kind !== "dungeon") return null;
  const n = (v: unknown, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : d;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    clamp(n(v, d), lo, hi);
  const str = (v: unknown) =>
    typeof v === "string" && v.length ? v : undefined;
  // Bound the grid so a hostile/garbage map can't drive runaway generation.
  const MAX_ROWS = 96;
  const MAX_COLS = 96;
  const MAX_ROOMS = 64;
  const rows = Array.isArray(r.cells)
    ? r.cells
        .slice(0, MAX_ROWS)
        .map((row) => (typeof row === "string" ? row.slice(0, MAX_COLS) : ""))
    : [];
  if (rows.length === 0) return null;
  const rooms = Array.isArray(r.rooms)
    ? r.rooms.slice(0, MAX_ROOMS).map((raw) => {
        const rm = (raw ?? {}) as {
          name?: unknown;
          x?: unknown;
          z?: unknown;
          w?: unknown;
          l?: unknown;
          height?: unknown;
        };
        return {
          name: str(rm.name) ?? "Room",
          x: Math.trunc(num(rm.x, 0, 0, MAX_COLS)),
          z: Math.trunc(num(rm.z, 0, 0, MAX_ROWS)),
          w: Math.trunc(num(rm.w, 1, 1, MAX_COLS)),
          l: Math.trunc(num(rm.l, 1, 1, MAX_ROWS)),
          height: Math.trunc(num(rm.height, 4, 1, 64)),
        };
      })
    : undefined;
  const b = r.boss && typeof r.boss === "object" ? r.boss : null;
  const boss = b
    ? {
        name: str((b as { name?: unknown }).name) ?? "Boss",
        scale:
          typeof (b as { scale?: unknown }).scale === "number" &&
          Number.isFinite((b as { scale: number }).scale)
            ? clamp((b as { scale: number }).scale, 0.1, 8)
            : undefined,
      }
    : undefined;
  return {
    kind: "dungeon",
    cellSize: Math.trunc(num(r.cellSize, 6, 2, 24)),
    floorY: Math.trunc(num(r.floorY, 40, -32, 200)),
    corridorHeight: Math.trunc(num(r.corridorHeight, 4, 1, 64)),
    wallBlock: str(r.wallBlock),
    floorBlock: str(r.floorBlock),
    ceilingBlock: str(r.ceilingBlock),
    bedrockLayers: Math.trunc(num(r.bedrockLayers, 2, 1, 8)),
    cells: rows,
    rooms,
    boss,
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
    blockEdits: Array.isArray(r.blockEdits) ? r.blockEdits : [],
    spawn: r.spawn ?? null,
    map: normalizeMap((r as { map?: unknown }).map),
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
