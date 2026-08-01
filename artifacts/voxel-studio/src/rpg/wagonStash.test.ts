import { describe, it, expect } from "vitest";
import {
  createWagonStash,
  stashTotal,
  WAGON_CAPACITY,
  type StashUi,
} from "./wagonStash";

// A tiny synchronous stand-in for the game-ui inventory: consumeItem fails
// (applies 0 ops) when the player doesn't hold the item, giveItem always
// succeeds — matching the real applyOps semantics the stash relies on.
function fakeUi(inventory: Record<string, number>): StashUi & {
  inv: Record<string, number>;
  gives: number;
} {
  const known = new Set(Object.keys(inventory));
  const state = {
    inv: { ...inventory },
    gives: 0,
    itemById: (id: string | null) =>
      id && known.has(id) ? ({ id } as ReturnType<StashUi["itemById"]>) : undefined,
    applyOps: (ops: Parameters<StashUi["applyOps"]>[0]) => {
      let count = 0;
      for (const op of ops) {
        if (op.op === "consumeItem") {
          if ((state.inv[op.id] ?? 0) >= (op.qty ?? 1)) {
            state.inv[op.id] -= op.qty ?? 1;
            count++;
          }
        } else if (op.op === "giveItem") {
          state.inv[op.id] = (state.inv[op.id] ?? 0) + (op.qty ?? 1);
          state.gives++;
          count++;
        }
      }
      return count;
    },
  };
  return state;
}

describe("wagon stash transfer atomicity", () => {
  it("deposits move exactly one unit and stop when the inventory runs out", () => {
    const ui = fakeUi({ honey: 2 });
    const store = createWagonStash({});
    expect(store.deposit("honey", ui)).toBe(true);
    expect(store.deposit("honey", ui)).toBe(true);
    // Third rapid click: inventory empty → consumeItem applies 0 ops → no stash growth.
    expect(store.deposit("honey", ui)).toBe(false);
    expect(store.get().honey).toBe(2);
    expect(ui.inv.honey).toBe(0);
  });

  it("double-click withdraw at qty=1 gives the item exactly once", () => {
    const ui = fakeUi({ leather: 0 });
    const store = createWagonStash({ leather: 1 });
    expect(store.withdraw("leather", ui)).toBe(true);
    // Second rapid click sees the already-mutated snapshot → rejected.
    expect(store.withdraw("leather", ui)).toBe(false);
    expect(ui.gives).toBe(1);
    expect(ui.inv.leather).toBe(1);
    expect(store.get().leather).toBeUndefined();
  });

  it("repeated deposits at the capacity edge never exceed WAGON_CAPACITY", () => {
    const ui = fakeUi({ raw_meat: 5 });
    const store = createWagonStash({ raw_meat: WAGON_CAPACITY - 1 });
    expect(store.deposit("raw_meat", ui)).toBe(true); // fills the last slot
    expect(store.deposit("raw_meat", ui)).toBe(false); // full → rejected
    expect(store.deposit("raw_meat", ui)).toBe(false);
    expect(stashTotal(store.get())).toBe(WAGON_CAPACITY);
    expect(ui.inv.raw_meat).toBe(4); // only one unit actually left the inventory
  });

  it("unknown items are rejected without touching the inventory", () => {
    const ui = fakeUi({ honey: 1 });
    const store = createWagonStash({});
    expect(store.deposit("no_such_item", ui)).toBe(false);
    expect(stashTotal(store.get())).toBe(0);
  });
});
