import { useCallback, useEffect, useRef, useState } from "react";
import { loadPrefabs, savePrefabs } from "./storage";
import {
  CHAR_NAME_MAX,
  PREFAB_LIMIT,
  clampDim,
  type CharacterPrefab,
} from "./types";

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export interface UsePrefabs {
  prefabs: CharacterPrefab[];
  upsert: (p: Pick<CharacterPrefab, "id" | "name" | "dim" | "cells">) => CharacterPrefab;
  remove: (id: string) => void;
  rename: (id: string, name: string) => void;
  duplicate: (id: string) => CharacterPrefab | null;
  newId: () => string;
}

/**
 * Prefab library state backed by localStorage. Mirrors the load-on-init +
 * skip-first-save pattern used by the game-ui hook so we never clobber stored
 * data with the initial empty render.
 */
export function usePrefabs(): UsePrefabs {
  const [prefabs, setPrefabs] = useState<CharacterPrefab[]>(loadPrefabs);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    savePrefabs(prefabs);
  }, [prefabs]);

  const upsert = useCallback(
    (p: Pick<CharacterPrefab, "id" | "name" | "dim" | "cells">): CharacterPrefab => {
      const rec: CharacterPrefab = {
        id: p.id,
        name: p.name.slice(0, CHAR_NAME_MAX) || "Unnamed",
        dim: clampDim(p.dim),
        cells: p.cells.slice(),
        updatedAt: Date.now(),
      };
      setPrefabs((list) => {
        const i = list.findIndex((x) => x.id === rec.id);
        if (i >= 0) {
          const next = list.slice();
          next[i] = rec;
          return next;
        }
        return [rec, ...list].slice(0, PREFAB_LIMIT);
      });
      return rec;
    },
    [],
  );

  const remove = useCallback((id: string) => {
    setPrefabs((list) => list.filter((x) => x.id !== id));
  }, []);

  const rename = useCallback((id: string, name: string) => {
    setPrefabs((list) =>
      list.map((x) =>
        x.id === id
          ? { ...x, name: name.slice(0, CHAR_NAME_MAX) || x.name, updatedAt: Date.now() }
          : x,
      ),
    );
  }, []);

  const duplicate = useCallback((id: string): CharacterPrefab | null => {
    let made: CharacterPrefab | null = null;
    setPrefabs((list) => {
      const src = list.find((x) => x.id === id);
      if (!src) return list;
      made = {
        ...src,
        id: uid(),
        name: `${src.name} copy`.slice(0, CHAR_NAME_MAX),
        cells: src.cells.slice(),
        updatedAt: Date.now(),
      };
      return [made, ...list].slice(0, PREFAB_LIMIT);
    });
    return made;
  }, []);

  return { prefabs, upsert, remove, rename, duplicate, newId: uid };
}
