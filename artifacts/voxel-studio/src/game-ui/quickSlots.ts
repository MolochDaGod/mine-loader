// ---------------------------------------------------------------------------
// Quick item slots — the 3 consumable shortcuts on the right side of the MMO
// bottom bar (hotkeys B / N / M). Pure helpers + localStorage persistence so
// the assignment survives reloads and stays headless-testable. Slots store an
// item ID (not an inventory index) so they keep working as stacks move around.
// ---------------------------------------------------------------------------

export const QUICK_SLOT_COUNT = 3;

/** Canonical KeyboardEvent.code per quick slot (free keys in play mode). */
export const QUICK_SLOT_CODES = ["KeyB", "KeyN", "KeyM"] as const;

/** Display label per quick slot hotkey. */
export const QUICK_SLOT_LABELS = ["B", "N", "M"] as const;

export type QuickSlots = (string | null)[];

const STORAGE_KEY = "voxelforge.quickslots.v1";

/** Clamp arbitrary parsed data into a valid 3-slot array. */
export function normalizeQuickSlots(raw: unknown): QuickSlots {
  const out: QuickSlots = [];
  const arr = Array.isArray(raw) ? raw : [];
  for (let i = 0; i < QUICK_SLOT_COUNT; i++) {
    const v = arr[i];
    out.push(typeof v === "string" && v.length > 0 ? v : null);
  }
  return out;
}

export function loadQuickSlots(): QuickSlots {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeQuickSlots(null);
    return normalizeQuickSlots(JSON.parse(raw));
  } catch {
    return normalizeQuickSlots(null);
  }
}

export function saveQuickSlots(slots: QuickSlots): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeQuickSlots(slots)));
  } catch {
    /* storage full/unavailable — assignment just won't persist */
  }
}

/**
 * Assign `itemId` to `slot` (null clears). Pure: returns a new array. The same
 * item is removed from any other slot so a consumable never occupies two keys.
 */
export function assignQuickSlot(
  slots: QuickSlots,
  slot: number,
  itemId: string | null,
): QuickSlots {
  const next = normalizeQuickSlots(slots);
  if (slot < 0 || slot >= QUICK_SLOT_COUNT) return next;
  if (itemId) {
    for (let i = 0; i < next.length; i++) {
      if (i !== slot && next[i] === itemId) next[i] = null;
    }
  }
  next[slot] = itemId;
  return next;
}

/** Total quantity of `itemId` across all inventory stacks. */
export function quickSlotQty(
  inventory: { itemId: string | null; qty: number }[],
  itemId: string,
): number {
  let total = 0;
  for (const cell of inventory) {
    if (cell.itemId === itemId && cell.qty > 0) total += cell.qty;
  }
  return total;
}

/**
 * Decide whether a keydown should trigger a quick slot. Returns the slot
 * index, or null when the event must be ignored: key repeats (holding B must
 * consume ONE item), text-editing focus, or an open overlay/panel.
 */
export function quickSlotForKeyEvent(ev: {
  code: string;
  repeat: boolean;
  editableFocused: boolean;
  uiOpen: boolean;
}): number | null {
  if (ev.repeat || ev.editableFocused || ev.uiOpen) return null;
  const idx = (QUICK_SLOT_CODES as readonly string[]).indexOf(ev.code);
  return idx >= 0 ? idx : null;
}

/**
 * The inventory index a quick-slot use should consume from (first non-empty
 * stack of the item), or null when the player has none left.
 */
export function quickSlotUseIndex(
  inventory: { itemId: string | null; qty: number }[],
  itemId: string,
): number | null {
  for (let i = 0; i < inventory.length; i++) {
    const cell = inventory[i];
    if (cell && cell.itemId === itemId && cell.qty > 0) return i;
  }
  return null;
}
