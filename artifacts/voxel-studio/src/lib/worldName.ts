import { useCallback, useSyncExternalStore } from "react";

// ---------------------------------------------------------------------------
// World name — the player-visible name of the starter world.
// ---------------------------------------------------------------------------
// Defaults to "Your World"; the player can rename it from the lobby settings
// panel. Persists in localStorage and updates every subscriber live via a
// tiny external store (no context needed).
// ---------------------------------------------------------------------------

export const DEFAULT_WORLD_NAME = "Your World";
const STORAGE_KEY = "voxelforge.worldname.v1";
const MAX_LEN = 32;

function sanitize(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim().slice(0, MAX_LEN).trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_WORLD_NAME;
}

let current: string = (() => {
  try {
    return sanitize(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_WORLD_NAME;
  }
})();

const listeners = new Set<() => void>();

export function getWorldName(): string {
  return current;
}

export function setWorldName(name: string): void {
  const next = sanitize(name);
  if (next === current) return;
  current = next;
  try {
    if (next === DEFAULT_WORLD_NAME) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* persistence is best-effort */
  }
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Live world name + setter for React components. */
export function useWorldName(): [string, (name: string) => void] {
  const name = useSyncExternalStore(subscribe, getWorldName);
  const set = useCallback((n: string) => setWorldName(n), []);
  return [name, set];
}
