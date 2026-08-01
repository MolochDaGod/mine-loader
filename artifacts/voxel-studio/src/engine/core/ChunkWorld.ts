import * as THREE from "three";
import { Chunk } from "./Chunk";
import {
  CHUNK_SIZE,
  colorOf,
  floorDiv,
  mod,
  packColor,
} from "./constants";
import { BlockRegistry } from "../blocks/BlockRegistry";
import { greedyMesh } from "../meshing/greedyMesher";
import { hexToInt, intToHex } from "../palette";
import { LiquidSurfaceMaterial } from "../water/LiquidSurfaceMaterial";

// ---------------------------------------------------------------------------
// ChunkWorld — the authoritative voxel store + render manager.
// ---------------------------------------------------------------------------
// Maps chunk coordinates to Chunk objects, exposes world-space get/set/remove
// plus collision queries, and keeps one Three.Mesh per chunk inside `group`.
// Only chunks marked dirty (the edited chunk and any neighbor whose boundary
// faces changed) are re-meshed, so a single block edit never re-meshes the
// whole world.
// ---------------------------------------------------------------------------

/**
 * Observer notified whenever a chunk's geometry is (re)built or removed. The
 * physics layer uses this to keep one static collider per chunk in lockstep
 * with the dirty-chunk meshing, so collision always matches what's rendered.
 */
export interface ChunkMeshObserver {
  onMesh(key: string, positions: Float32Array, indices: Uint32Array): void;
  onRemove(key: string): void;
}

export class ChunkWorld {
  readonly group = new THREE.Group();

  /** Optional listener kept in sync with chunk (re)meshing (see physics). */
  meshObserver: ChunkMeshObserver | null = null;

  /**
   * Optional listener invoked for every voxel write (the multiplayer layer uses
   * this to capture ALL edits — tools, brushes, generators, AI ops — through one
   * uniform path). `value` is the packed cell value (0 = removed); `prev` is the
   * packed value the cell held before this write (feeds the undo history).
   */
  onEdit:
    | ((x: number, y: number, z: number, value: number, prev: number) => void)
    | null = null;

  /** While true, `onEdit` is suppressed (applying remote/bulk changes). */
  suppressEdits = false;

  private chunks = new Map<string, Chunk>();
  private meshes = new Map<string, THREE.Mesh>();
  private dirty = new Set<string>();
  private material: THREE.MeshLambertMaterial;
  /** Shared translucent animated material for the liquid face group of meshes. */
  private liquidSurface: LiquidSurfaceMaterial;
  private total = 0;

  constructor(readonly registry: BlockRegistry) {
    this.group.name = "chunks";
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.liquidSurface = new LiquidSurfaceMaterial();
  }

  /** Advance the shared water-surface wave clock (call once per frame). */
  updateLiquid(dt: number): void {
    this.liquidSurface.update(dt);
  }

  private static key(cx: number, cy: number, cz: number): string {
    return `${cx},${cy},${cz}`;
  }

  // ------------------------------------------------------------ voxel access
  get(x: number, y: number, z: number): number {
    const c = this.chunks.get(
      ChunkWorld.key(floorDiv(x, CHUNK_SIZE), floorDiv(y, CHUNK_SIZE), floorDiv(z, CHUNK_SIZE)),
    );
    if (!c) return 0;
    return c.get(mod(x, CHUNK_SIZE), mod(y, CHUNK_SIZE), mod(z, CHUNK_SIZE));
  }

  has(x: number, y: number, z: number): boolean {
    return this.get(x, y, z) !== 0;
  }

  /** Solid for collision (consults the block registry). */
  isSolid(x: number, y: number, z: number): boolean {
    return this.registry.isSolid(this.get(x, y, z));
  }

  setValue(x: number, y: number, z: number, value: number): void {
    if (y < 0) return; // keep the ground plane meaningful
    const cx = floorDiv(x, CHUNK_SIZE);
    const cy = floorDiv(y, CHUNK_SIZE);
    const cz = floorDiv(z, CHUNK_SIZE);
    const key = ChunkWorld.key(cx, cy, cz);
    let c = this.chunks.get(key);
    if (!c) {
      if (value === 0) return; // nothing to clear in a non-existent chunk
      c = new Chunk(cx, cy, cz);
      this.chunks.set(key, c);
    }
    const lx = mod(x, CHUNK_SIZE);
    const ly = mod(y, CHUNK_SIZE);
    const lz = mod(z, CHUNK_SIZE);
    const before = c.count;
    const prev = c.get(lx, ly, lz);
    if (!c.set(lx, ly, lz, value)) return;
    this.total += c.count - before;

    if (this.onEdit && !this.suppressEdits) this.onEdit(x, y, z, value, prev);

    this.markDirty(cx, cy, cz);
    // A boundary edit can change the visible faces of the neighboring chunk.
    if (lx === 0) this.markDirty(cx - 1, cy, cz);
    if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cy, cz);
    if (ly === 0) this.markDirty(cx, cy - 1, cz);
    if (ly === CHUNK_SIZE - 1) this.markDirty(cx, cy + 1, cz);
    if (lz === 0) this.markDirty(cx, cy, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cy, cz + 1);
  }

  setColor(x: number, y: number, z: number, rgb: number): void {
    this.setValue(x, y, z, packColor(rgb));
  }

  setHex(x: number, y: number, z: number, hex: string): void {
    this.setValue(x, y, z, packColor(hexToInt(hex)));
  }

  remove(x: number, y: number, z: number): void {
    this.setValue(x, y, z, 0);
  }

  clear(): void {
    for (const [key, mesh] of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      this.meshObserver?.onRemove(key);
    }
    this.meshes.clear();
    this.chunks.clear();
    this.dirty.clear();
    this.total = 0;
  }

  get count(): number {
    return this.total;
  }

  recolor(fromHex: string, toHex: string): number {
    const from = packColor(hexToInt(fromHex));
    const to = packColor(hexToInt(toHex));
    if (from === to) return 0;
    let changed = 0;
    for (const [key, chunk] of this.chunks) {
      let touched = false;
      for (let i = 0; i < chunk.data.length; i++) {
        if (chunk.data[i] === from) {
          chunk.data[i] = to;
          changed++;
          touched = true;
        }
      }
      if (touched) {
        const [cx, cy, cz] = key.split(",").map(Number);
        this.markDirty(cx, cy, cz);
      }
    }
    return changed;
  }

  // ------------------------------------------------------------- meshing
  private markDirty(cx: number, cy: number, cz: number): void {
    const key = ChunkWorld.key(cx, cy, cz);
    if (this.chunks.has(key)) this.dirty.add(key);
  }

  needsRebuild(): boolean {
    return this.dirty.size > 0;
  }

  /** Re-mesh every dirty chunk. Cheap when only a few cells changed. */
  flush(): void {
    if (this.dirty.size === 0) return;
    for (const key of this.dirty) this.meshChunk(key);
    this.dirty.clear();
  }

  /** Force a full re-mesh (used after bulk loads). */
  rebuildAll(): void {
    this.dirty.clear();
    for (const key of this.chunks.keys()) this.meshChunk(key);
  }

  private meshChunk(key: string): void {
    const chunk = this.chunks.get(key);
    const existing = this.meshes.get(key);
    if (existing) {
      this.group.remove(existing);
      existing.geometry.dispose();
      this.meshes.delete(key);
    }
    if (!chunk || chunk.count === 0) {
      // empty chunk: drop it so iteration/meshing stays sparse
      if (chunk && chunk.count === 0) this.chunks.delete(key);
      this.meshObserver?.onRemove(key);
      return;
    }
    const ox = chunk.cx * CHUNK_SIZE;
    const oy = chunk.cy * CHUNK_SIZE;
    const oz = chunk.cz * CHUNK_SIZE;
    const data = greedyMesh(
      (x, y, z) => this.get(x, y, z),
      (v) => this.registry.isTransparent(v),
      (colorInt) => this.registry.isLiquid(packColor(colorInt)),
      ox,
      oy,
      oz,
      CHUNK_SIZE,
    );
    if (!data) {
      this.meshObserver?.onRemove(key);
      return;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.computeBoundingSphere();
    // CONTRACT: chunk geometry is already in WORLD space (the greedy mesher bakes
    // ox/oy/oz into every vertex). The mesh transform MUST stay identity — never
    // set mesh.position here, or the chunk double-offsets. Physics colliders and
    // raycast picking read these same world-space positions, so they stay aligned.
    // Liquid faces get their own translucent animated material via a second
    // geometry group; chunks with no liquid stay single-material (cheaper).
    let mesh: THREE.Mesh;
    if (data.liquidCount > 0) {
      geo.addGroup(0, data.solidCount, 0);
      geo.addGroup(data.solidCount, data.liquidCount, 1);
      mesh = new THREE.Mesh(geo, [this.material, this.liquidSurface.material]);
    } else {
      mesh = new THREE.Mesh(geo, this.material);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `chunk:${key}`;
    this.group.add(mesh);
    this.meshes.set(key, mesh);
    this.meshObserver?.onMesh(key, data.positions, data.indices);
  }

  /** Meshes for raycasting (picking / shooting). */
  get pickables(): THREE.Object3D[] {
    return this.group.children;
  }

  // ------------------------------------------------------------- iteration
  /** Visit every occupied voxel (world coords + RGB color). */
  forEach(cb: (x: number, y: number, z: number, rgb: number) => void): void {
    for (const chunk of this.chunks.values()) {
      if (chunk.count === 0) continue;
      const ox = chunk.cx * CHUNK_SIZE;
      const oy = chunk.cy * CHUNK_SIZE;
      const oz = chunk.cz * CHUNK_SIZE;
      const data = chunk.data;
      for (let i = 0; i < data.length; i++) {
        const v = data[i];
        if (v === 0) continue;
        const lx = i % CHUNK_SIZE;
        const ly = Math.floor(i / CHUNK_SIZE) % CHUNK_SIZE;
        const lz = Math.floor(i / (CHUNK_SIZE * CHUNK_SIZE));
        cb(ox + lx, oy + ly, oz + lz, colorOf(v));
      }
    }
  }

  /** Highest occupied y at a column (or -1 if none). Used for spawning. */
  columnTop(x: number, z: number, maxY = 256): number {
    for (let y = maxY; y >= 0; y--) if (this.has(x, y, z)) return y;
    return -1;
  }

  /**
   * Highest non-liquid solid voxel in a column (a valid standing surface).
   * Unlike `columnTop`, this skips water so entities snap to the ground under
   * shallow water rather than perching on the surface. Returns -1 if the column
   * has no solid ground at all.
   */
  surfaceTop(x: number, z: number, maxY = 256): number {
    for (let y = maxY; y >= 0; y--) {
      if (!this.has(x, y, z)) continue;
      const v = this.get(x, y, z);
      if (this.registry.isLiquid(v)) continue;
      if (!this.registry.isSolid(v)) continue;
      return y;
    }
    return -1;
  }

  /** True when liquid sits above the highest solid ground in this column. */
  isWet(x: number, z: number, maxY = 256): boolean {
    return this.columnTop(x, z, maxY) > this.surfaceTop(x, z, maxY);
  }

  /**
   * Find the nearest column to (x,z) whose ground is dry land (no liquid on
   * top). Spirals outward up to `maxR` cells; returns the original cell if none
   * is found so callers always get a usable position.
   */
  nearestDry(x: number, z: number, maxR = 6): { x: number; z: number } {
    if (!this.isWet(x, z)) return { x, z };
    for (let r = 1; r <= maxR; r++) {
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = x + dx;
          const nz = z + dz;
          if (this.surfaceTop(nx, nz) >= 0 && !this.isWet(nx, nz)) return { x: nx, z: nz };
        }
    }
    return { x, z };
  }

  // ------------------------------------------------------------- persistence
  serialize(): string {
    const arr: [number, number, number, string][] = [];
    this.forEach((x, y, z, rgb) => arr.push([x, y, z, intToHex(rgb)]));
    return JSON.stringify(arr);
  }

  load(json: string): void {
    this.clear();
    try {
      const arr = JSON.parse(json) as [number, number, number, string][];
      for (const [x, y, z, hex] of arr) this.setHex(x, y, z, hex);
    } catch {
      /* ignore corrupt data */
    }
    this.rebuildAll();
  }

  /** Compact text summary used as context for the AI ally. */
  summary(): string {
    if (this.total === 0) return "The world is empty.";
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    const colorCount = new Map<number, number>();
    this.forEach((x, y, z, rgb) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
      colorCount.set(rgb, (colorCount.get(rgb) ?? 0) + 1);
    });
    const top = [...colorCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([c, n]) => `${intToHex(c)} (${n})`)
      .join(", ");
    return (
      `${this.total} blocks. ` +
      `Bounds x[${minX}..${maxX}] y[${minY}..${maxY}] z[${minZ}..${maxZ}]. ` +
      `Dominant colors: ${top}.`
    );
  }

  dispose(): void {
    this.clear();
    this.material.dispose();
    this.liquidSurface.dispose();
  }
}
