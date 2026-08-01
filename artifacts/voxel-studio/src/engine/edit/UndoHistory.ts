/**
 * Transactional cell-delta undo/redo history, shared by the world editor and
 * the character editor. Framework-free and engine-agnostic: callers open a
 * transaction around each user gesture (a click, a box sweep, an AI op batch),
 * feed it (prev, next) values per touched cell, and apply undo/redo through a
 * setter callback they own. Never imports Engine.
 *
 * Recording is self-gating: `record()` is a no-op unless a transaction is open
 * and the history is not currently replaying (`applying`), so edit sinks can
 * call it unconditionally.
 */

export interface CellDelta {
  x: number;
  y: number;
  z: number;
  /** Packed cell value before the transaction touched this cell. */
  prev: number;
  /** Packed cell value after the transaction (last write wins). */
  next: number;
}

/** Writer used to replay deltas back into the voxel store. */
export type CellWriter = (x: number, y: number, z: number, value: number) => void;

const DEFAULT_MAX_TRANSACTIONS = 128;
const DEFAULT_MAX_CELLS = 1_500_000;

export class UndoHistory {
  private undoStack: CellDelta[][] = [];
  private redoStack: CellDelta[][] = [];
  /** Open transaction; first write per cell keeps `prev`, last keeps `next`. */
  private open: Map<string, CellDelta> | null = null;
  /** Total cells retained on the undo stack (memory bound). */
  private retained = 0;
  /** True while undo/redo replays cells (so sinks don't re-record them). */
  applying = false;

  constructor(
    private readonly maxTransactions = DEFAULT_MAX_TRANSACTIONS,
    private readonly maxCells = DEFAULT_MAX_CELLS,
  ) {}

  get isOpen(): boolean {
    return this.open !== null;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Open a transaction (idempotent — nested begins join the open one). */
  begin(): void {
    if (!this.open) this.open = new Map();
  }

  /** Record one cell write. No-op unless a transaction is open. */
  record(x: number, y: number, z: number, prev: number, next: number): void {
    if (!this.open || this.applying) return;
    const key = `${x},${y},${z}`;
    const d = this.open.get(key);
    if (d) d.next = next;
    else this.open.set(key, { x, y, z, prev, next });
  }

  /** Close the transaction; net no-op transactions are dropped. */
  commit(): void {
    const open = this.open;
    this.open = null;
    if (!open) return;
    const tx: CellDelta[] = [];
    for (const d of open.values()) if (d.prev !== d.next) tx.push(d);
    if (tx.length === 0) return;
    this.undoStack.push(tx);
    this.retained += tx.length;
    this.redoStack = []; // a fresh edit invalidates the redo branch
    while (
      this.undoStack.length > this.maxTransactions ||
      (this.retained > this.maxCells && this.undoStack.length > 1)
    ) {
      const dropped = this.undoStack.shift();
      if (!dropped) break;
      this.retained -= dropped.length;
    }
  }

  /** Abort the open transaction without recording it. */
  cancel(): void {
    this.open = null;
  }

  /** Revert the most recent transaction through `write`. */
  undo(write: CellWriter): boolean {
    const tx = this.undoStack.pop();
    if (!tx) return false;
    this.retained -= tx.length;
    this.applying = true;
    try {
      for (let i = tx.length - 1; i >= 0; i--) {
        const d = tx[i];
        write(d.x, d.y, d.z, d.prev);
      }
    } finally {
      this.applying = false;
    }
    this.redoStack.push(tx);
    return true;
  }

  /** Re-apply the most recently undone transaction through `write`. */
  redo(write: CellWriter): boolean {
    const tx = this.redoStack.pop();
    if (!tx) return false;
    this.applying = true;
    try {
      for (const d of tx) write(d.x, d.y, d.z, d.next);
    } finally {
      this.applying = false;
    }
    this.undoStack.push(tx);
    this.retained += tx.length;
    return true;
  }

  /** Drop all history (world replaced wholesale — coords no longer valid). */
  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.open = null;
    this.retained = 0;
  }
}
