// ---------------------------------------------------------------------------
// Authoritative server-side voxel store (pure data — no THREE.js).
// ---------------------------------------------------------------------------
// The browser engine keeps the rich chunk/mesh representation; the server only
// needs the source of truth for "which cell holds which color". This is a
// sparse map keyed by "x,y,z", with last-write-wins semantics so concurrent
// edits from different players reconcile deterministically. Every write is
// bounds-checked and the total count is capped.
// ---------------------------------------------------------------------------

import type { Cell } from "./types";
import { MAX_WORLD_CELLS, REMOVE, inBounds } from "./constants";

function key(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export class ServerVoxelWorld {
  private cells = new Map<string, number>();

  get size(): number {
    return this.cells.size;
  }

  /**
   * Apply a batch of edits. Out-of-bounds cells are dropped, RGB is masked to
   * 24 bits, and new voxels are refused once the world hits its cap (existing
   * cells can still be repainted/removed). Returns the sanitized cells that
   * actually changed state — that's exactly what should be broadcast on.
   */
  apply(input: Cell[]): Cell[] {
    const out: Cell[] = [];
    for (const c of input) {
      if (!Array.isArray(c) || c.length < 4) continue;
      const x = Math.round(c[0]);
      const y = Math.round(c[1]);
      const z = Math.round(c[2]);
      if (!inBounds(x, y, z)) continue;
      const k = key(x, y, z);
      const v = Math.round(c[3]);
      if (v < 0) {
        if (this.cells.delete(k)) out.push([x, y, z, REMOVE]);
      } else {
        const rgb = v & 0xffffff;
        if (!this.cells.has(k) && this.cells.size >= MAX_WORLD_CELLS) continue;
        this.cells.set(k, rgb);
        out.push([x, y, z, rgb]);
      }
    }
    return out;
  }

  clear(): void {
    this.cells.clear();
  }

  /** Full world as a flat cell list (used for join snapshots). */
  snapshot(): Cell[] {
    const out: Cell[] = [];
    for (const [k, v] of this.cells) {
      const [x, y, z] = k.split(",").map(Number);
      out.push([x, y, z, v]);
    }
    return out;
  }
}
