import * as THREE from "three";
import { AssetManager } from "./AssetManager";

// ---------------------------------------------------------------------------
// EntityModels — the runtime model layer for living entities (creatures, units,
// avatars), built on top of the AssetManager's GLTF cache.
// ---------------------------------------------------------------------------
// Loaded models arrive at arbitrary scale/orientation, so each source is
// normalized ONCE to a canonical pose: unit height (1), feet at y=0, centered on
// x/z. Consumers then:
//   - acquire(url, { targetHeight, tintHex }) -> a fresh clone (sharing the
//     cached geometry/materials) scaled to the wanted height and optionally
//     tinted. Tinted materials are cloned at most once per (url, material, hex)
//     and cached, so a hundred blue units cost one extra material set, not a
//     hundred. Plain (untinted) clones reuse the AssetManager's shared materials.
//   - buildMergedGeometry(url) -> a single position+normal BufferGeometry baked
//     from all of a model's meshes, for use in an InstancedMesh (e.g. a flock or
//     a unit horde) where per-instance color comes from instanceColor.
//
// The AssetManager owns the source geometry/materials; this layer owns only the
// tinted-material clones and merged geometries it creates, and frees them on
// dispose(). It never reaches back into Engine.ts.
// ---------------------------------------------------------------------------

interface Source {
  /** Normalized model (unit height, feet at y=0, centered), or null on failure. */
  root: THREE.Object3D | null;
}

export class EntityModels {
  private sources = new Map<string, Source>();
  private loading = new Map<string, Promise<void>>();
  private tintCache = new Map<string, THREE.Material>();
  private mergedCache = new Map<string, THREE.BufferGeometry>();
  private disposed = false;

  constructor(private readonly assets: AssetManager) {}

  /** Load + normalize a set of model URLs (idempotent, deduped). */
  preload(urls: string[]): Promise<void> {
    return Promise.all(urls.map((u) => this.load(u))).then(() => undefined);
  }

  /** True once a URL has finished loading (whether it succeeded or failed). */
  isLoaded(url: string): boolean {
    return this.sources.has(url);
  }

  private load(url: string): Promise<void> {
    if (this.sources.has(url)) return Promise.resolve();
    const existing = this.loading.get(url);
    if (existing) return existing;
    const p = this.assets
      .loadModel(url)
      .then((obj) => {
        if (this.disposed) return;
        this.sources.set(url, { root: this.normalize(obj) });
      })
      .catch(() => {
        this.sources.set(url, { root: null });
      })
      .finally(() => {
        this.loading.delete(url);
      });
    this.loading.set(url, p);
    return p;
  }

  /** Scale to unit height, drop feet to y=0, center on x/z. Returns a wrapper. */
  private normalize(obj: THREE.Object3D): THREE.Object3D {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const h = size.y > 1e-4 ? size.y : 1;
    const s = 1 / h;
    obj.scale.multiplyScalar(s);
    obj.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((m as { isMesh?: boolean }).isMesh) m.castShadow = true;
    });
    const wrap = new THREE.Group();
    wrap.add(obj);
    return wrap;
  }

  /**
   * A fresh clone scaled to `targetHeight` (default 1), optionally tinted (the
   * tint multiplies each material's base color). Returns null if the model isn't
   * loaded yet or failed to load — callers should keep a fallback for that case.
   */
  acquire(
    url: string,
    opts: { targetHeight?: number; tintHex?: number } = {},
  ): THREE.Object3D | null {
    const src = this.sources.get(url);
    if (!src || !src.root) return null;
    const clone = src.root.clone(true);
    if (opts.targetHeight !== undefined) clone.scale.multiplyScalar(opts.targetHeight);
    if (opts.tintHex !== undefined) this.applyTint(clone, url, opts.tintHex);
    return clone;
  }

  private applyTint(root: THREE.Object3D, url: string, hex: number): void {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m as { isMesh?: boolean }).isMesh) return;
      const mat = m.material;
      if (Array.isArray(mat)) m.material = mat.map((x) => this.tintedMat(url, x, hex));
      else if (mat) m.material = this.tintedMat(url, mat, hex);
    });
  }

  private tintedMat(url: string, mat: THREE.Material, hex: number): THREE.Material {
    const key = `${url}|${mat.uuid}|${hex.toString(16)}`;
    let tinted = this.tintCache.get(key);
    if (!tinted) {
      tinted = mat.clone();
      const sm = tinted as THREE.MeshStandardMaterial;
      if (sm.color) sm.color.multiply(new THREE.Color(hex));
      this.tintCache.set(key, tinted);
    }
    return tinted;
  }

  /**
   * Bake all of a model's meshes into one position+normal geometry, normalized
   * to unit height (feet at y=0), for an InstancedMesh. Cached per URL. Returns
   * null if the model isn't loaded / has no geometry.
   */
  buildMergedGeometry(url: string): THREE.BufferGeometry | null {
    const cached = this.mergedCache.get(url);
    if (cached) return cached;
    const src = this.sources.get(url);
    if (!src || !src.root) return null;
    src.root.updateMatrixWorld(true);

    const positions: number[] = [];
    const normals: number[] = [];
    src.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as { isMesh?: boolean }).isMesh || !mesh.geometry) return;
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      // Bake the mesh's world transform (incl. the normalization) into the verts.
      g.applyMatrix4(mesh.matrixWorld);
      const pos = g.getAttribute("position");
      const nor = g.getAttribute("normal");
      for (let i = 0; i < pos.count; i++) {
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      }
      g.dispose();
    });
    if (positions.length === 0) return null;

    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    this.mergedCache.set(url, merged);
    return merged;
  }

  dispose(): void {
    this.disposed = true;
    for (const m of this.tintCache.values()) m.dispose();
    for (const g of this.mergedCache.values()) g.dispose();
    this.tintCache.clear();
    this.mergedCache.clear();
    this.sources.clear();
    this.loading.clear();
  }
}
