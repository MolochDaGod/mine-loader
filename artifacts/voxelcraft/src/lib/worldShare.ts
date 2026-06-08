import { normalizeScene, type SceneDoc } from "./editorTypes";

export const WORLD_FILE_FORMAT = "voxel-realms-world";

/** World-generation parameters needed to faithfully recreate a shared world. */
export interface WorldFileParams {
  seed: number;
  chunkIdx: number;
  tod: number;
}

/**
 * A portable, self-contained world: the procedural-generation parameters plus
 * the authored scene laid on top of them. This is what gets exported to a file
 * or stored server-side behind a share link.
 */
export interface WorldFile {
  format: typeof WORLD_FILE_FORMAT;
  version: 1;
  name: string;
  createdAt: number;
  world: WorldFileParams;
  scene: SceneDoc;
}

const DEFAULT_WORLD: WorldFileParams = { seed: 9043158, chunkIdx: 6, tod: 12 };

function cleanName(raw: unknown, fallback = "Shared World"): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim().slice(0, 60);
  return trimmed || fallback;
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : fallback;
}

function normalizeWorldParams(raw: unknown): WorldFileParams {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_WORLD };
  const r = raw as Partial<WorldFileParams>;
  return {
    seed: Math.trunc(num(r.seed, DEFAULT_WORLD.seed)),
    chunkIdx: Math.trunc(num(r.chunkIdx, DEFAULT_WORLD.chunkIdx)),
    tod: num(r.tod, DEFAULT_WORLD.tod),
  };
}

/** Build a world file from the current world params + scene. */
export function buildWorldFile(
  name: string,
  world: WorldFileParams,
  scene: SceneDoc,
): WorldFile {
  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: cleanName(name),
    createdAt: Date.now(),
    world: normalizeWorldParams(world),
    scene: normalizeScene(scene),
  };
}

/**
 * Parse an unknown blob into a WorldFile, failing gracefully.
 *
 * Accepts three shapes so old exports still load cleanly:
 *  1. A full `WorldFile` wrapper (current format).
 *  2. A legacy bare `SceneDoc` (older "Export" output — just the scene).
 *  3. Anything object-like; missing fields are filled with sensible defaults.
 *
 * Returns `null` only when the input is not parseable into a scene at all.
 */
export function parseWorldFile(raw: unknown): WorldFile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  // Full wrapper format.
  if (r.format === WORLD_FILE_FORMAT && r.scene) {
    return {
      format: WORLD_FILE_FORMAT,
      version: 1,
      name: cleanName(r.name),
      createdAt: num(r.createdAt, Date.now()),
      world: normalizeWorldParams(r.world),
      scene: normalizeScene(r.scene),
    };
  }

  // Legacy bare scene: looks like a SceneDoc if it has any scene array.
  const looksLikeScene =
    Array.isArray(r.props) ||
    Array.isArray(r.npcs) ||
    Array.isArray(r.blockEdits) ||
    Array.isArray(r.colliders) ||
    Array.isArray(r.triggers) ||
    Array.isArray(r.paths) ||
    r.version === 1;
  if (!looksLikeScene) return null;

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Imported World",
    createdAt: Date.now(),
    world: { ...DEFAULT_WORLD },
    scene: normalizeScene(r),
  };
}

/** Turn a world name into a safe filename stem. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "voxel-world";
}
