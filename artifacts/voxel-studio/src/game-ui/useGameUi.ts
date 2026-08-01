import { useCallback, useEffect, useRef, useState } from "react";
import { loadGameUi, saveGameUi } from "@/lib/storage";
import { applyGameUiOps, deriveStats, type GameUiOp } from "./operations";
import { canCraft, craftOps, RECIPES } from "./crafting";
import { useItemPlan, type UsePlan } from "./itemUse";
import { defaultGameUi, genrePreset } from "./presets";
import { DEFAULT_THEME, isThemeId, type ThemeId } from "./themes";
import {
  type EquipSlot,
  type GameUiState,
  type Genre,
  ALL_SLOTS,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  STATE_VERSION,
} from "./types";

// Clamp a persisted state to the shapes the UI relies on so a malformed or
// hand-edited localStorage payload can't crash the overlay.
function normalize(s: GameUiState): GameUiState {
  const inventory = Array.isArray(s.inventory) ? s.inventory.slice(0, INVENTORY_SIZE) : [];
  while (inventory.length < INVENTORY_SIZE) inventory.push({ itemId: null, qty: 0 });

  const hotbar = Array.isArray(s.hotbar) ? s.hotbar.slice(0, HOTBAR_SIZE) : [];
  while (hotbar.length < HOTBAR_SIZE) hotbar.push(null);

  const equipment: GameUiState["equipment"] = {};
  if (s.equipment && typeof s.equipment === "object") {
    for (const slot of ALL_SLOTS) {
      const v = s.equipment[slot];
      if (typeof v === "string" || v === null) equipment[slot] = v;
    }
  }

  return {
    ...s,
    theme: isThemeId(s.theme) ? s.theme : DEFAULT_THEME,
    level:
      typeof s.level === "number" && Number.isFinite(s.level)
        ? Math.max(1, Math.floor(s.level))
        : 1,
    inventory,
    hotbar,
    equipment,
    items: Array.isArray(s.items) ? s.items : [],
    hud: Array.isArray(s.hud) ? s.hud : [],
    menus: Array.isArray(s.menus) ? s.menus : [],
    settings: Array.isArray(s.settings) ? s.settings : [],
    resources: Array.isArray(s.resources) ? s.resources : [],
    equipSlots: Array.isArray(s.equipSlots)
      ? s.equipSlots.filter((x): x is EquipSlot => ALL_SLOTS.includes(x as EquipSlot))
      : [],
  };
}

function load(): GameUiState {
  const raw = loadGameUi();
  if (!raw) return defaultGameUi();
  try {
    const parsed = JSON.parse(raw) as GameUiState;
    if (parsed && parsed.version === STATE_VERSION && Array.isArray(parsed.items)) {
      return normalize(parsed);
    }
  } catch {
    /* fall through to default */
  }
  return defaultGameUi();
}

export interface GameUiApi {
  state: GameUiState;
  stats: Record<string, number>;
  setGenre: (genre: Genre) => void;
  setTheme: (theme: ThemeId) => void;
  applyOps: (ops: GameUiOp[]) => number;
  equipFromInventory: (index: number, slot: EquipSlot) => void;
  unequip: (slot: EquipSlot) => void;
  moveInventory: (from: number, to: number) => void;
  setSetting: (id: string, value: number) => void;
  resetGenre: () => void;
  itemById: (id: string | null) => GameUiState["items"][number] | undefined;
  /** Attempt to craft a recipe by id. Returns false (no mutation) unless the
   *  recipe resolves and every input is present. */
  craft: (recipeId: string) => boolean;
  /** Use (consume) the inventory item at `index`, applying its resource/heal
   *  effect. Returns the plan (incl. health to restore + def for VFX) so the
   *  caller can drive the engine-owned parts, or null if not usable. */
  useItem: (index: number) => UsePlan | null;
}

export function useGameUi(): GameUiApi {
  const [state, setState] = useState<GameUiState>(load);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    saveGameUi(JSON.stringify(state));
  }, [state]);

  const stats = deriveStats(state);

  const setGenre = useCallback((genre: Genre) => {
    // Preserve the user's chosen skin across a genre preset swap.
    setState((s) => ({ ...genrePreset(genre), theme: s.theme }));
  }, []);

  const setTheme = useCallback((theme: ThemeId) => {
    setState((s) => ({ ...s, theme }));
  }, []);

  const resetGenre = useCallback(() => {
    setState((s) => genrePreset(s.genre));
  }, []);

  const applyOps = useCallback((ops: GameUiOp[]) => {
    let count = 0;
    setState((prev) => {
      const { state: next, applied } = applyGameUiOps(prev, ops);
      count = applied;
      return next;
    });
    return count;
  }, []);

  const equipFromInventory = useCallback((index: number, slot: EquipSlot) => {
    setState((prev) => {
      const next = structuredClone(prev);
      const cell = next.inventory[index];
      if (!cell || !cell.itemId) return prev;
      const def = next.items.find((i) => i.id === cell.itemId);
      if (!def) return prev;
      if (def.slot && def.slot !== slot) return prev;
      if (!next.equipSlots.includes(slot)) return prev;
      const itemId = cell.itemId;
      cell.qty -= 1;
      if (cell.qty <= 0) {
        cell.itemId = null;
        cell.qty = 0;
      }
      const displaced = next.equipment[slot];
      next.equipment[slot] = itemId;
      if (displaced) {
        const empty = next.inventory.find((s) => s.itemId === null);
        if (empty) {
          empty.itemId = displaced;
          empty.qty = 1;
        }
      }
      return next;
    });
  }, []);

  const unequip = useCallback((slot: EquipSlot) => {
    setState((prev) => {
      const next = structuredClone(prev);
      const cur = next.equipment[slot];
      if (!cur) return prev;
      const empty = next.inventory.find((s) => s.itemId === null);
      if (!empty) return prev;
      next.equipment[slot] = null;
      empty.itemId = cur;
      empty.qty = 1;
      return next;
    });
  }, []);

  const moveInventory = useCallback((from: number, to: number) => {
    if (from === to) return;
    setState((prev) => {
      const next = structuredClone(prev);
      const a = next.inventory[from];
      const b = next.inventory[to];
      if (!a || !b) return prev;
      // merge same stackable item
      if (a.itemId && a.itemId === b.itemId) {
        const def = next.items.find((i) => i.id === a.itemId);
        if (def?.stackable) {
          const room = def.maxStack - b.qty;
          const move = Math.min(room, a.qty);
          b.qty += move;
          a.qty -= move;
          if (a.qty <= 0) {
            a.itemId = null;
            a.qty = 0;
          }
          return next;
        }
      }
      next.inventory[from] = b;
      next.inventory[to] = a;
      return next;
    });
  }, []);

  const setSetting = useCallback((id: string, value: number) => {
    setState((prev) => {
      const next = structuredClone(prev);
      const s = next.settings.find((x) => x.id === id);
      if (!s) return prev;
      s.value = Math.max(s.min, Math.min(s.max, value));
      return next;
    });
  }, []);

  const itemById = useCallback(
    (id: string | null) => (id ? state.items.find((i) => i.id === id) : undefined),
    [state.items],
  );

  // Craft transactionally: re-check canCraft against the LATEST state inside the
  // updater and only mutate there, so two crafts queued from one stale render
  // can't both pass a stale pre-check and duplicate the output (consumeItem is
  // per-op atomic but giveItem is unconditional, so a stale apply would grant a
  // free item). Returns whether the craft actually happened.
  const craft = useCallback((recipeId: string): boolean => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    let ok = false;
    setState((prev) => {
      if (!canCraft(prev, recipe)) return prev;
      const { state: next } = applyGameUiOps(prev, craftOps(recipe));
      ok = true;
      return next;
    });
    return ok;
  }, []);

  // Use an item transactionally: build the plan from the LATEST state inside the
  // updater so the consume is guaranteed valid against the state it mutates. The
  // returned plan (used to drive engine heal/VFX) is therefore only non-null
  // when the item was actually consumed — a stale double-use can't heal or fire
  // an effect without spending the item.
  const useItem = useCallback((index: number): UsePlan | null => {
    let result: UsePlan | null = null;
    setState((prev) => {
      const plan = useItemPlan(prev, index);
      if (!plan) return prev;
      const { state: next } = applyGameUiOps(prev, plan.ops);
      result = plan;
      return next;
    });
    return result;
  }, []);

  // keep equipment object keys constrained to valid slots
  useEffect(() => {
    for (const k of Object.keys(state.equipment)) {
      if (!ALL_SLOTS.includes(k as EquipSlot)) {
        setState((prev) => {
          const next = structuredClone(prev);
          delete next.equipment[k as EquipSlot];
          return next;
        });
        break;
      }
    }
  }, [state.equipment]);

  return {
    state,
    stats,
    setGenre,
    setTheme,
    applyOps,
    equipFromInventory,
    unequip,
    moveInventory,
    setSetting,
    resetGenre,
    itemById,
    craft,
    useItem,
  };
}
