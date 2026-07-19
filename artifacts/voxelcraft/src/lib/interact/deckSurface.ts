/**
 * Build decks — placeable horizontal zones (raft deck, dock pad, building floor).
 * Items and chests can be built / stored on the deck bag.
 */

export interface DeckItemStack {
  itemId: string;
  name: string;
  emoji: string;
  count: number;
  model?: string;
}

export interface DeckSurface {
  id: string;
  /** World center of the deck pad */
  pos: { x: number; y: number; z: number };
  /** Half extents of placeable area */
  half: { x: number; z: number };
  /** Parent vehicle / building id (optional) */
  parentId?: string;
  /** Storage bag (chests + loose items on deck) */
  storage: DeckItemStack[];
  /** Max stacks */
  capacity: number;
  label: string;
}

export function createDeck(
  id: string,
  pos: { x: number; y: number; z: number },
  opts?: Partial<Pick<DeckSurface, "half" | "parentId" | "capacity" | "label">>,
): DeckSurface {
  return {
    id,
    pos: { ...pos },
    half: opts?.half ?? { x: 2.2, z: 3.5 },
    parentId: opts?.parentId,
    storage: [],
    capacity: opts?.capacity ?? 12,
    label: opts?.label ?? "Deck",
  };
}

/** True if world xz is on the deck pad. */
export function pointOnDeck(
  deck: DeckSurface,
  x: number,
  z: number,
): boolean {
  return (
    Math.abs(x - deck.pos.x) <= deck.half.x &&
    Math.abs(z - deck.pos.z) <= deck.half.z
  );
}

export function canPlaceOnDeck(deck: DeckSurface): boolean {
  return deck.storage.length < deck.capacity;
}

export function placeOnDeck(
  deck: DeckSurface,
  stack: DeckItemStack,
): DeckSurface | null {
  if (!canPlaceOnDeck(deck)) return null;
  // merge same itemId
  const next = deck.storage.map((s) => ({ ...s }));
  const i = next.findIndex((s) => s.itemId === stack.itemId);
  if (i >= 0) {
    next[i] = { ...next[i]!, count: next[i]!.count + stack.count };
  } else {
    next.push({ ...stack });
  }
  return { ...deck, storage: next };
}

export function buildChestOnDeck(deck: DeckSurface): DeckSurface | null {
  return placeOnDeck(deck, {
    itemId: "chest",
    name: "Deck Chest",
    emoji: "📦",
    count: 1,
    model: "chest",
  });
}

/** Default deck for a raft/boat at world position. */
export function deckForWatercraft(
  vehicleId: string,
  pos: { x: number; y: number; z: number },
  label = "Raft deck",
): DeckSurface {
  return createDeck(`deck_${vehicleId}`, pos, {
    parentId: vehicleId,
    half: { x: 1.6, z: 2.8 },
    capacity: 10,
    label,
  });
}
