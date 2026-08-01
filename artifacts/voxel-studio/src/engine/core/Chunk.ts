import { CHUNK_SIZE, CHUNK_VOLUME } from "./constants";

// ---------------------------------------------------------------------------
// Chunk — a fixed-size cube of voxels backed by a single flat Uint32Array.
// ---------------------------------------------------------------------------
// Storing block data in a typed array (rather than a Map of string keys) keeps
// memory tight and iteration cache-friendly, which is what lets large worlds
// mesh quickly. Each chunk also tracks how many cells are occupied so the world
// can cheaply know its total block count and discard empty chunks.
// ---------------------------------------------------------------------------
export class Chunk {
  /** Flat voxel storage: index = lx + ly*S + lz*S*S. */
  readonly data = new Uint32Array(CHUNK_VOLUME);
  /** Number of non-air cells (kept in sync by set()). */
  count = 0;

  constructor(
    readonly cx: number,
    readonly cy: number,
    readonly cz: number,
  ) {}

  /** Local (in-chunk) coordinates -> flat array index. */
  static index(lx: number, ly: number, lz: number): number {
    return lx + ly * CHUNK_SIZE + lz * CHUNK_SIZE * CHUNK_SIZE;
  }

  get(lx: number, ly: number, lz: number): number {
    return this.data[Chunk.index(lx, ly, lz)];
  }

  /** Returns true if the cell actually changed. */
  set(lx: number, ly: number, lz: number, value: number): boolean {
    const i = Chunk.index(lx, ly, lz);
    const prev = this.data[i];
    if (prev === value) return false;
    if (prev === 0 && value !== 0) this.count++;
    else if (prev !== 0 && value === 0) this.count--;
    this.data[i] = value;
    return true;
  }
}
