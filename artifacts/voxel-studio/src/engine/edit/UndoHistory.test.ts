import { describe, expect, it } from "vitest";

import { UndoHistory } from "./UndoHistory";

/** Tiny voxel store the history replays into. */
function makeStore() {
  const cells = new Map<string, number>();
  return {
    cells,
    get: (x: number, y: number, z: number) => cells.get(`${x},${y},${z}`) ?? 0,
    write: (x: number, y: number, z: number, v: number) => {
      if (v === 0) cells.delete(`${x},${y},${z}`);
      else cells.set(`${x},${y},${z}`, v);
    },
  };
}

describe("UndoHistory", () => {
  it("undoes and redoes a committed transaction", () => {
    const s = makeStore();
    const h = new UndoHistory();
    h.begin();
    h.record(1, 2, 3, 0, 7);
    s.write(1, 2, 3, 7);
    h.commit();

    expect(h.canUndo).toBe(true);
    expect(h.undo(s.write)).toBe(true);
    expect(s.get(1, 2, 3)).toBe(0);
    expect(h.canRedo).toBe(true);
    expect(h.redo(s.write)).toBe(true);
    expect(s.get(1, 2, 3)).toBe(7);
  });

  it("keeps first prev and last next when a cell is written twice in one tx", () => {
    const s = makeStore();
    s.write(0, 0, 0, 5);
    const h = new UndoHistory();
    h.begin();
    h.record(0, 0, 0, 5, 9);
    h.record(0, 0, 0, 9, 11);
    s.write(0, 0, 0, 11);
    h.commit();

    h.undo(s.write);
    expect(s.get(0, 0, 0)).toBe(5); // first prev restored, not the interim 9
    h.redo(s.write);
    expect(s.get(0, 0, 0)).toBe(11); // last next re-applied
  });

  it("drops net no-op transactions", () => {
    const h = new UndoHistory();
    h.begin();
    h.record(4, 4, 4, 3, 3); // prev === next
    h.commit();
    expect(h.canUndo).toBe(false);
  });

  it("does not record outside a transaction or while applying", () => {
    const h = new UndoHistory();
    h.record(0, 0, 0, 0, 1); // no begin()
    expect(h.isOpen).toBe(false);

    h.begin();
    h.record(0, 0, 0, 0, 1);
    h.commit();
    // While replaying, sinks calling record() again must be ignored.
    h.begin();
    h.undo((x, y, z, v) => h.record(x, y, z, v, 99));
    h.commit();
    expect(h.canUndo).toBe(false); // the replay recorded nothing
    expect(h.canRedo).toBe(true);
  });

  it("a new commit invalidates the redo branch", () => {
    const s = makeStore();
    const h = new UndoHistory();
    h.begin();
    h.record(0, 0, 0, 0, 1);
    h.commit();
    h.undo(s.write);
    expect(h.canRedo).toBe(true);

    h.begin();
    h.record(0, 0, 0, 0, 2);
    h.commit();
    expect(h.canRedo).toBe(false);
  });

  it("cancel discards the open transaction", () => {
    const h = new UndoHistory();
    h.begin();
    h.record(0, 0, 0, 0, 1);
    h.cancel();
    expect(h.canUndo).toBe(false);
  });

  it("caps the number of retained transactions", () => {
    const s = makeStore();
    const h = new UndoHistory(3);
    for (let i = 1; i <= 5; i++) {
      h.begin();
      h.record(i, 0, 0, 0, i);
      s.write(i, 0, 0, i);
      h.commit();
    }
    let undone = 0;
    while (h.undo(s.write)) undone++;
    expect(undone).toBe(3); // oldest two evicted
    expect(s.get(1, 0, 0)).toBe(1); // evicted tx no longer undoable
    expect(s.get(5, 0, 0)).toBe(0);
  });

  it("caps retained cell volume (keeps at least one transaction)", () => {
    const h = new UndoHistory(100, 10);
    h.begin();
    for (let i = 0; i < 8; i++) h.record(i, 0, 0, 0, 1);
    h.commit();
    h.begin();
    for (let i = 0; i < 8; i++) h.record(i, 1, 0, 0, 1);
    h.commit();
    // 16 cells retained > cap of 10 — the older tx is evicted.
    const writes: number[] = [];
    while (h.undo((_x, y) => writes.push(y)));
    expect(new Set(writes)).toEqual(new Set([1])); // only the newer tx remains
  });

  it("clear drops everything including an open transaction", () => {
    const h = new UndoHistory();
    h.begin();
    h.record(0, 0, 0, 0, 1);
    h.clear();
    expect(h.isOpen).toBe(false);
    h.commit(); // commit after clear must not resurrect the tx
    expect(h.canUndo).toBe(false);
  });
});
