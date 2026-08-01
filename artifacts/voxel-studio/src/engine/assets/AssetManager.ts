import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { resolveAssetUrl } from "../../assets/cdn";

// ---------------------------------------------------------------------------
// AssetManager — a managed loader/cache for 3D models and textures.
// ---------------------------------------------------------------------------
// Loads (GLTF models, textures) are async so they never block the render loop.
// Each URL is loaded at most once: the in-flight Promise is cached so concurrent
// requests dedupe, and the resolved source is reused. Models are handed back as
// clones that SHARE the source's geometry and materials (Three's Object3D.clone
// copies geometry/material by reference) — so a hundred props cost one geometry
// + one material on the GPU. On failure a visible magenta fallback is returned
// instead of throwing, so a missing asset degrades gracefully.
//
// The manager OWNS every GPU resource it creates and frees them on dispose().
// Because clones share the source's geometry/material, callers must NOT dispose
// a clone's resources — just remove the clone from the scene (use `release`).
// ---------------------------------------------------------------------------

/** A parsed GLTF source: the original scene + its animation clips. */
export interface LoadedGltf {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private gltf = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();

  private modelCache = new Map<string, Promise<THREE.Object3D>>();
  private gltfCache = new Map<string, Promise<LoadedGltf>>();
  private texCache = new Map<string, Promise<THREE.Texture>>();

  // Tracked shared GPU resources (owned here, freed on dispose()).
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();

  private fallbackModelSource: THREE.Object3D | null = null;
  private disposed = false;

  /**
   * Run a loader with retries. Transient failures (dev-server restarts, brief
   * network hiccups) used to permanently poison the cache: every prop/creature
   * using that URL became a magenta box for the rest of the session even
   * though the file was fine. Retry a few times with backoff before giving up.
   */
  private async withRetry<T>(load: () => Promise<T>, url: string, what: string): Promise<T> {
    const delays = [500, 1500, 4000];
    let lastErr: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await load();
      } catch (err) {
        lastErr = err;
        if (this.disposed || attempt === delays.length) break;
        console.warn(
          `AssetManager: ${what} "${url}" failed (attempt ${attempt + 1}), retrying…`,
        );
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
    throw lastErr;
  }

  /**
   * Load a GLTF and return a fresh clone (sharing the cached geometry +
   * materials). Safe to call repeatedly for the same URL; the network/decode
   * work happens once.
   */
  async loadModel(rawUrl: string): Promise<THREE.Object3D> {
    const url = resolveAssetUrl(rawUrl);
    let pending = this.modelCache.get(url);
    if (!pending) {
      pending = this.withRetry(() => this.gltf.loadAsync(url), url, "load model")
        .then((gltf) => {
          const src = gltf.scene;
          this.normalizeMaterials(src);
          this.track(src);
          return src;
        })
        .catch((err) => {
          console.error(`AssetManager: failed to load model "${url}"`, err);
          // Don't poison the cache: a later request should retry the network.
          this.modelCache.delete(url);
          return this.fallbackModel();
        });
      this.modelCache.set(url, pending);
    }
    const source = await pending;
    // Clone shares geometry/material refs — independent transform, shared GPU.
    return source.clone(true);
  }

  /**
   * Load a GLTF and return the cached PARSED source (scene + animation clips),
   * NOT a clone. The animation layer needs the original scene to skeleton-clone
   * per instance (so skinned meshes share geometry/material yet get independent
   * bones), and the clips to build per-instance AnimationMixers. The network/
   * decode work happens once per URL; on failure a magenta fallback scene with
   * no clips is returned so a missing/animated asset still degrades gracefully.
   */
  async loadGltf(rawUrl: string): Promise<LoadedGltf> {
    const url = resolveAssetUrl(rawUrl);
    let pending = this.gltfCache.get(url);
    if (!pending) {
      pending = this.withRetry(() => this.gltf.loadAsync(url), url, "load gltf")
        .then((gltf) => {
          this.normalizeMaterials(gltf.scene);
          this.track(gltf.scene);
          return { scene: gltf.scene, animations: gltf.animations };
        })
        .catch((err) => {
          console.error(`AssetManager: failed to load gltf "${url}"`, err);
          this.gltfCache.delete(url);
          return { scene: this.fallbackModel(), animations: [] as THREE.AnimationClip[] };
        });
      this.gltfCache.set(url, pending);
    }
    return pending;
  }

  /**
   * Load a texture (cached, sRGB color space). Returns a shared instance; do not
   * dispose it directly — the manager frees it. On error a checker fallback is
   * returned so materials still render.
   */
  async loadTexture(rawUrl: string): Promise<THREE.Texture> {
    const url = resolveAssetUrl(rawUrl);
    let pending = this.texCache.get(url);
    if (!pending) {
      pending = this.withRetry(() => this.texLoader.loadAsync(url), url, "load texture")
        .then((tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          this.textures.add(tex);
          return tex;
        })
        .catch((err) => {
          console.error(`AssetManager: failed to load texture "${url}"`, err);
          this.texCache.delete(url);
          return this.fallbackTexture();
        });
      this.texCache.set(url, pending);
    }
    return pending;
  }

  /** Remove a model clone from the scene without touching shared GPU resources. */
  release(clone: THREE.Object3D): void {
    clone.parent?.remove(clone);
  }

  /**
   * Uniform the look of EVERY imported GLB in one place, so all assets share the
   * scene's design language regardless of which pack/exporter they came from.
   * The scene lights with punctual lights only (no environment map), so PBR
   * materials exported metallic (metalness≈1) have nothing to reflect and render
   * BLACK. Clamp metalness and give roughness a floor so everything responds to
   * the sun/hemisphere lights like the rest of the world, and force base-color
   * textures to sRGB + shared anisotropy for consistent texture rendering.
   */
  private normalizeMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as Partial<THREE.Mesh> & {
        material?: THREE.Material | THREE.Material[];
      };
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.metalness = Math.min(m.metalness, 0.25);
          m.roughness = Math.max(m.roughness, 0.55);
          if (m.map) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.anisotropy = 4;
          }
        }
      }
    });
  }

  // ------------------------------------------------------------- fallbacks
  private fallbackModel(): THREE.Object3D {
    if (!this.fallbackModelSource) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshStandardMaterial({ color: 0xff00ff, roughness: 1 });
      this.geometries.add(geo);
      this.materials.add(mat);
      const group = new THREE.Group();
      group.add(new THREE.Mesh(geo, mat));
      group.name = "asset-fallback";
      this.fallbackModelSource = group;
    }
    return this.fallbackModelSource;
  }

  private fallbackTexture(): THREE.Texture {
    const size = 8;
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const x = i % size;
      const y = Math.floor(i / size);
      const on = (x + y) % 2 === 0;
      data[i * 4] = on ? 255 : 30;
      data[i * 4 + 1] = 0;
      data[i * 4 + 2] = on ? 255 : 30;
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.textures.add(tex);
    return tex;
  }

  // ------------------------------------------------------------- tracking
  private track(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as Partial<THREE.Mesh> & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      if (mesh.geometry) this.geometries.add(mesh.geometry);
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => this.collectMaterial(m));
      else if (mat) this.collectMaterial(mat);
    });
  }

  private collectMaterial(mat: THREE.Material): void {
    this.materials.add(mat);
    // Track any textures hung off the material so they're freed too.
    for (const value of Object.values(mat as unknown as Record<string, unknown>)) {
      if (value instanceof THREE.Texture) this.textures.add(value);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
    this.modelCache.clear();
    this.gltfCache.clear();
    this.texCache.clear();
    this.fallbackModelSource = null;
  }
}
