import { useCallback, useRef, useSyncExternalStore } from "react";
import type { GameUiApi } from "@/game-ui/useGameUi";

// ---------------------------------------------------------------------------
// Wagon stash — the React-owned storage for the towable wagon.
// ---------------------------------------------------------------------------
// The engine only reports wagon proximity/hitched state; what's INSIDE the
// wagon lives here, persisted to localStorage like the rest of the RPG
// progression layer. Transfers pair a bounded game-ui inventory op with a
// stash mutation. To keep the two sides from ever drifting (dupes on rapid
// double-clicks, capacity bypass), the stash is a SYNCHRONOUS store: every
// transfer validates against and mutates the same live snapshot in one call,
// and React merely subscribes to it (useSyncExternalStore). A per-store lock
// serializes re-entrant calls for good measure.
// ---------------------------------------------------------------------------

const STORE_KEY = "voxelforge.wagon.v1";

/** Max total quantity across every stack the wagon can hold. */
export const WAGON_CAPACITY = 60;

export type WagonStash = Record<string, number>;

/** The two game-ui capabilities a transfer needs (narrow for testability). */
export type StashUi = Pick<GameUiApi, "itemById" | "applyOps">;

function load(): WagonStash {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: WagonStash = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const qty = typeof v === "number" ? Math.floor(v) : 0;
      if (k && qty > 0) out[k] = Math.min(qty, WAGON_CAPACITY);
    }
    return out;
  } catch {
    return {};
  }
}

function save(stash: WagonStash) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(stash));
  } catch {
    /* storage full/unavailable — the in-memory stash still works */
  }
}

export function stashTotal(stash: WagonStash): number {
  let n = 0;
  for (const q of Object.values(stash)) n += q;
  return n;
}

export interface WagonStashStore {
  /** Current stash snapshot (stable reference between mutations). */
  get: () => WagonStash;
  subscribe: (listener: () => void) => () => void;
  /** Move one unit of an inventory item into the wagon. Atomic: the stash
   *  only grows if the paired consumeItem op actually applied. */
  deposit: (itemId: string, ui: StashUi) => boolean;
  /** Move one unit of a stashed item back into the inventory. Atomic: the
   *  stash only shrinks if the paired giveItem op actually applied. */
  withdraw: (itemId: string, ui: StashUi) => boolean;
}

/** Build a stash store. `initial` overrides the localStorage load (tests). */
export function createWagonStash(initial?: WagonStash): WagonStashStore {
  let stash: WagonStash = initial ? { ...initial } : load();
  let busy = false; // serializes re-entrant transfers (belt & braces)
  const listeners = new Set<() => void>();

  const commit = (next: WagonStash) => {
    stash = next;
    save(next);
    for (const l of listeners) l();
  };

  const deposit = (itemId: string, ui: StashUi): boolean => {
    if (busy) return false;
    busy = true;
    try {
      // Validate against the LIVE snapshot — the same one we mutate below.
      if (!ui.itemById(itemId)) return false;
      if (stashTotal(stash) >= WAGON_CAPACITY) return false;
      // consumeItem is atomic: it applies 0 ops if the player doesn't actually
      // hold the item, so the stash only grows on a real transfer.
      if (ui.applyOps([{ op: "consumeItem", id: itemId, qty: 1 }]) < 1) return false;
      commit({ ...stash, [itemId]: (stash[itemId] ?? 0) + 1 });
      return true;
    } finally {
      busy = false;
    }
  };

  const withdraw = (itemId: string, ui: StashUi): boolean => {
    if (busy) return false;
    busy = true;
    try {
      if ((stash[itemId] ?? 0) <= 0) return false;
      if (ui.applyOps([{ op: "giveItem", id: itemId, qty: 1 }]) < 1) return false;
      const qty = (stash[itemId] ?? 0) - 1;
      const next = { ...stash };
      if (qty > 0) next[itemId] = qty;
      else delete next[itemId];
      commit(next);
      return true;
    } finally {
      busy = false;
    }
  };

  return {
    get: () => stash,
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    deposit,
    withdraw,
  };
}

export interface UseWagonStash {
  stash: WagonStash;
  /** Total quantity stored (vs WAGON_CAPACITY). */
  total: number;
  /** Move one unit of an inventory item into the wagon. */
  deposit: (itemId: string) => boolean;
  /** Move one unit of a stashed item back into the inventory. */
  withdraw: (itemId: string) => boolean;
}

/** Hook pairing the wagon stash store with the shared game-ui inventory. */
export function useWagonStash(gameUi: GameUiApi): UseWagonStash {
  const storeRef = useRef<WagonStashStore | null>(null);
  if (!storeRef.current) storeRef.current = createWagonStash();
  const store = storeRef.current;

  const stash = useSyncExternalStore(store.subscribe, store.get);

  const deposit = useCallback(
    (itemId: string) => store.deposit(itemId, gameUi),
    [store, gameUi],
  );
  const withdraw = useCallback(
    (itemId: string) => store.withdraw(itemId, gameUi),
    [store, gameUi],
  );

  return { stash, total: stashTotal(stash), deposit, withdraw };
}
