import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Engine } from "@/engine/Engine";
import {
  ACTION_DEFS,
  KEYBINDS_STORAGE_KEY,
  actionDef,
  defaultBindings,
  findConflicts,
  sanitizeBindings,
  type BindableAction,
  type KeyBindings,
} from "@/engine/input/keybindings";

function loadBindings(): KeyBindings {
  try {
    const raw = localStorage.getItem(KEYBINDS_STORAGE_KEY);
    if (!raw) return defaultBindings();
    return sanitizeBindings(JSON.parse(raw));
  } catch {
    return defaultBindings();
  }
}

/**
 * Owns the player's keybindings: persisted to localStorage, pushed into the
 * engine's physical->canonical remap whenever they change, and re-applied on
 * demand (call `applyToEngine` once the engine instance is ready).
 */
export function useKeybindings(getEngine: () => Engine | null) {
  const [bindings, setBindings] = useState<KeyBindings>(loadBindings);
  const latest = useRef(bindings);
  latest.current = bindings;

  const applyToEngine = useCallback(() => {
    getEngine()?.setKeyBindings(latest.current);
  }, [getEngine]);

  // Persist + push into the engine on every change.
  useEffect(() => {
    try {
      localStorage.setItem(KEYBINDS_STORAGE_KEY, JSON.stringify(bindings));
    } catch {
      /* storage may be unavailable (private mode); bindings still work in-session */
    }
    getEngine()?.setKeyBindings(bindings);
  }, [bindings, getEngine]);

  // Assign `code` to `action`. If another action already holds that key, SWAP:
  // the displaced action inherits the key this action just gave up. Because the
  // defaults are a bijection, swapping keeps the map collision-free, so a rebind
  // can never silently disable a different action.
  const setBinding = useCallback((action: BindableAction, code: string) => {
    setBindings((b) => {
      if (b[action] === code) return b;
      const freed = b[action];
      const next = { ...b, [action]: code };
      for (const a of ACTION_DEFS) {
        if (a.id !== action && next[a.id] === code) next[a.id] = freed;
      }
      return next;
    });
  }, []);

  const resetAction = useCallback((action: BindableAction) => {
    setBindings((b) => ({ ...b, [action]: actionDef(action).code }));
  }, []);

  const reset = useCallback(() => setBindings(defaultBindings()), []);

  const conflicts = useMemo(() => findConflicts(bindings), [bindings]);

  const isDefault = useMemo(
    () => ACTION_DEFS.every((a) => bindings[a.id] === a.code),
    [bindings],
  );

  return { bindings, setBinding, resetAction, reset, conflicts, isDefault, applyToEngine };
}
