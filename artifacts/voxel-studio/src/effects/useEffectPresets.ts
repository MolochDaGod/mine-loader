import { useCallback, useEffect, useRef, useState } from "react";
import {
  coerceConfig,
  loadPresets,
  missingStarterPresets,
  savePresets,
  FX_NAME_MAX,
  FX_PRESET_LIMIT,
  type EffectConfig,
  type EffectPreset,
} from "./presets";

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export interface UseEffectPresets {
  presets: EffectPreset[];
  /** Create a new named preset (or overwrite one matching the same name, case-insensitive). */
  save: (name: string, config: EffectConfig) => EffectPreset;
  remove: (id: string) => void;
  /** Rename a preset in place (no duplicate). No-op if the name collides with another preset. */
  rename: (id: string, name: string) => void;
  /** Move a preset from one index to another, persisting the new order. */
  reorder: (from: number, to: number) => void;
  /** Re-add any missing curated starter presets without duplicating kept ones. */
  restoreDefaults: () => void;
  /** Find a preset by name (case-insensitive). Used by the AI preset resolver. */
  findByName: (name: string) => EffectPreset | null;
}

/**
 * Effect-preset library backed by localStorage. Mirrors the load-on-init +
 * skip-first-save pattern of the prefab/game-ui hooks so the initial empty
 * render never clobbers stored presets.
 */
export function useEffectPresets(): UseEffectPresets {
  const [presets, setPresets] = useState<EffectPreset[]>(loadPresets);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    savePresets(presets);
  }, [presets]);

  const save = useCallback((name: string, config: EffectConfig): EffectPreset => {
    const cfg = coerceConfig(config);
    const clean = name.slice(0, FX_NAME_MAX).trim() || "Effect";
    const rec: EffectPreset = { ...cfg, id: uid(), name: clean, updatedAt: Date.now() };
    setPresets((list) => {
      const i = list.findIndex((x) => x.name.toLowerCase() === clean.toLowerCase());
      if (i >= 0) {
        const next = list.slice();
        next[i] = { ...rec, id: list[i].id };
        return next;
      }
      return [rec, ...list].slice(0, FX_PRESET_LIMIT);
    });
    return rec;
  }, []);

  const remove = useCallback((id: string) => {
    setPresets((list) => list.filter((x) => x.id !== id));
  }, []);

  const rename = useCallback((id: string, name: string) => {
    const clean = name.slice(0, FX_NAME_MAX).trim();
    if (!clean) return;
    setPresets((list) => {
      const i = list.findIndex((x) => x.id === id);
      if (i < 0) return list;
      const lower = clean.toLowerCase();
      if (list[i].name === clean) return list;
      // Don't let a rename collide with a different preset's name.
      if (list.some((x) => x.id !== id && x.name.toLowerCase() === lower)) return list;
      const next = list.slice();
      next[i] = { ...next[i], name: clean, updatedAt: Date.now() };
      return next;
    });
  }, []);

  const reorder = useCallback((from: number, to: number) => {
    setPresets((list) => {
      if (
        from === to ||
        from < 0 ||
        to < 0 ||
        from >= list.length ||
        to >= list.length
      ) {
        return list;
      }
      const next = list.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const restoreDefaults = useCallback(() => {
    setPresets((list) => {
      const missing = missingStarterPresets(list);
      if (missing.length === 0) return list;
      return [...list, ...missing].slice(0, FX_PRESET_LIMIT);
    });
  }, []);

  const findByName = useCallback(
    (name: string): EffectPreset | null => {
      const n = name.trim().toLowerCase();
      return presets.find((p) => p.name.toLowerCase() === n) ?? null;
    },
    [presets],
  );

  return { presets, save, remove, rename, reorder, restoreDefaults, findByName };
}
