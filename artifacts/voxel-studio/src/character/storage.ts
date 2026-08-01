import {
  CHAR_MAX_VOXELS,
  CHAR_NAME_MAX,
  PREFAB_LIMIT,
  clampDim,
  type CharacterPrefab,
} from "./types";

const KEY = "voxelforge.prefabs.v1";

/** Load all saved prefabs, sanitizing + clamping every record. Fails safe to []. */
export function loadPrefabs(): CharacterPrefab[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((p): p is CharacterPrefab => p !== null)
      .slice(0, PREFAB_LIMIT);
  } catch {
    return [];
  }
}

/** Persist the prefab library (bounded). Silently ignores quota/availability errors. */
export function savePrefabs(list: CharacterPrefab[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, PREFAB_LIMIT)));
  } catch {
    /* quota or unavailable */
  }
}

function sanitize(v: unknown): CharacterPrefab | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.name !== "string") return null;
  const dim = clampDim(typeof o.dim === "number" ? o.dim : NaN);

  const arr: unknown[] = Array.isArray(o.cells) ? o.cells : [];
  const cells: number[] = [];
  for (let i = 0; i + 3 < arr.length && cells.length < CHAR_MAX_VOXELS * 4; i += 4) {
    const x = arr[i];
    const y = arr[i + 1];
    const z = arr[i + 2];
    const rgb = arr[i + 3];
    if (
      typeof x === "number" &&
      typeof y === "number" &&
      typeof z === "number" &&
      typeof rgb === "number" &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(z) &&
      Number.isFinite(rgb) &&
      x >= 0 &&
      x < dim &&
      y >= 0 &&
      y < dim &&
      z >= 0 &&
      z < dim
    ) {
      cells.push(x | 0, y | 0, z | 0, rgb & 0xffffff);
    }
  }

  return {
    id: o.id,
    name: o.name.slice(0, CHAR_NAME_MAX) || "Unnamed",
    dim,
    cells,
    updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : Date.now(),
  };
}
