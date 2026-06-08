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
