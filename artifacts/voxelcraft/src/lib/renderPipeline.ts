/**
 * Shared Three.js render + loader pipeline for Voxel Realms.
 *
 * Voxel-era kernel SSOT (lockstep): threejs-rapier-react-three-controller
 *   artifacts/animator/src/three/loaders/gltf.ts  — Draco 1.5.7 + Meshopt
 *   scripts/src/convert-character.mjs             — SI 1.8 m mixamorig GLB
 * Skill: voxel-era-grudox-client
 *
 * Goals:
 * - One GLTFLoader with Meshopt (+ optional DRACO) for all importers
 * - Consistent color space / tone mapping for readable combat lighting
 * - Boss telegraph meshes that read at a glance (fill + edge pulse)
 *
 * Keep this module free of engine game state — pure Three helpers.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** Public R2 CDN root for production GLBs (same layout as local /assets). */
export const CDN_ASSET_BASE =
  (typeof import.meta !== "undefined" &&
    (import.meta.env?.VITE_CDN_BASE as string | undefined)?.trim()) ||
  "https://assets.grudge-studio.com";

/** Google-hosted Draco wasm (versioned; matches three r185 docs). */
const DRACO_DECODER_PATH =
  "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";

let _manager: THREE.LoadingManager | null = null;
let _gltf: GLTFLoader | null = null;
let _draco: DRACOLoader | null = null;
let _tex: THREE.TextureLoader | null = null;

/**
 * Repair mangled URLs from THREE.Loader path+url races:
 *   /assets/stations/https://assets.grudge-studio.com/models/...
 *   /assets/stations/https:/assets.grudge-studio.com/models/...
 *   /assets/tools/https:/assets.grudge-studio.com/...
 */
export function repairAssetUrl(url: string): string {
  if (!url) return url;
  // Already a clean absolute CDN/http URL
  if (/^https?:\/\/assets\.grudge-studio\.com\//i.test(url)) return url;
  if (/^https?:\/\//i.test(url) && !url.includes("/assets/") ) return url;

  // path-prefixed absolute CDN (single or double slash after protocol)
  const mangled = url.match(
    /(?:^|\/)assets\/[^?]*?(https?:\/{0,2})((?:assets\.grudge-studio\.com|\w[\w.-]+)\/.+)$/i,
  );
  if (mangled) {
    const hostAndPath = mangled[2]!.replace(/^\/+/, "");
    const fixed = `https://${hostAndPath}`;
    if (fixed !== url) {
      console.info("[renderPipeline] repaired mangled asset URL →", fixed);
    }
    return fixed;
  }
  return url;
}

export function getLoadingManager(): THREE.LoadingManager {
  if (!_manager) {
    _manager = new THREE.LoadingManager();
    _manager.setURLModifier((url) => repairAssetUrl(url));
    _manager.onError = (url) => {
      console.warn("[renderPipeline] load failed:", repairAssetUrl(url));
    };
  }
  return _manager;
}

/**
 * Singleton GLTFLoader with Meshopt always on and Draco on demand.
 * Callers should not construct their own loaders — share this for cache + decode workers.
 * Always clear path/resourcePath on borrow — concurrent setPath races caused
 * /assets/dir/https://cdn... 404s under multi-prop scene load.
 */
export function getGltfLoader(): GLTFLoader {
  if (!_gltf) {
    const loader = new GLTFLoader(getLoadingManager());
    loader.setMeshoptDecoder(MeshoptDecoder);
    if (!_draco) {
      _draco = new DRACOLoader(getLoadingManager());
      _draco.setDecoderPath(DRACO_DECODER_PATH);
      // Prefer WASM; falls back to JS if wasm fails.
      _draco.preload();
    }
    loader.setDRACOLoader(_draco);
    _gltf = loader;
  }
  // Every borrow: force clean path so concurrent loads cannot stick stations/tools/
  _gltf.setPath("");
  _gltf.setResourcePath("");
  return _gltf;
}

export function getTextureLoader(): THREE.TextureLoader {
  if (!_tex) _tex = new THREE.TextureLoader(getLoadingManager());
  return _tex;
}

/** Max anisotropy for world textures (clamped by GPU). */
export function maxAnisotropy(renderer: THREE.WebGLRenderer): number {
  return Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

/**
 * Production WebGLRenderer defaults for voxel + boss combat:
 * - high-performance GPU preference
 * - pixel ratio cap for fill-rate
 * - ACES filmic + sRGB output for consistent albedo/emissive read
 * - soft shadows without 2k maps
 */
export function configureGameRenderer(
  renderer: THREE.WebGLRenderer,
  opts?: { maxPixelRatio?: number },
): void {
  const maxPr = opts?.maxPixelRatio ?? 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Slightly below 1 so emissive telegraphs / fire FX pop without washing terrain.
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Avoid auto-clear fighting the sky canvas underlay when alpha is used.
  renderer.setClearColor(0x000000, 0);
}

/**
 * Create a WebGLRenderer with safe fallbacks (headless / weak GPU).
 */
export function createGameRenderer(
  canvas: HTMLCanvasElement,
): THREE.WebGLRenderer {
  const base = {
    canvas,
    alpha: true,
    powerPreference: "high-performance" as const,
    stencil: false,
    depth: true,
  };
  try {
    const r = new THREE.WebGLRenderer({ ...base, antialias: false });
    configureGameRenderer(r);
    return r;
  } catch {
    // Last resort: no alpha (some software GL)
    const r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
    });
    configureGameRenderer(r, { maxPixelRatio: 1 });
    return r;
  }
}

/** Dispose DRACO workers when tearing down the whole SPA (rare). */
export function disposeSharedLoaders(): void {
  _draco?.dispose();
  _draco = null;
  _gltf = null;
  _tex = null;
  _manager = null;
}

/* -------------------------------------------------------------------------- */
/* Boss telegraph (readable ground slam)                                      */
/* -------------------------------------------------------------------------- */

export interface BossTelegraph {
  root: THREE.Group;
  /** Update fill radius + intensity. progress 0..1, radius world units. */
  set: (x: number, y: number, z: number, radius: number, progress: number) => void;
  hide: () => void;
  dispose: () => void;
}

/**
 * Dual-layer AOE ring: semi-filled danger disk + bright edge that pulses as
 * the slam approaches — readable even in third-person at distance.
 */
export function createBossTelegraph(): BossTelegraph {
  const root = new THREE.Group();
  root.visible = false;
  root.renderOrder = 999;

  // Unit disk (scale = radius)
  const fillGeo = new THREE.CircleGeometry(1, 48);
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xffaa22,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.renderOrder = 998;

  // Unit ring (inner 0.88 → outer 1.0) — edge of danger zone
  const edgeGeo = new THREE.RingGeometry(0.86, 1, 48);
  const edgeMat = new THREE.MeshBasicMaterial({
    color: 0xff3311,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.rotation.x = -Math.PI / 2;
  edge.renderOrder = 1000;

  // Inner expanding “impact” ring for timing read
  const pulseGeo = new THREE.RingGeometry(0.4, 0.55, 32);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulse = new THREE.Mesh(pulseGeo, pulseMat);
  pulse.rotation.x = -Math.PI / 2;
  pulse.renderOrder = 1001;

  root.add(fill, edge, pulse);

  return {
    root,
    set(x, y, z, radius, progress) {
      const r = Math.max(0.15, radius);
      const p = Math.max(0, Math.min(1, progress));
      root.position.set(x, y, z);
      fill.scale.set(r, r, r);
      edge.scale.set(r, r, r);
      // Pulse expands from center → edge as windup completes
      const pr = r * (0.2 + p * 0.85);
      pulse.scale.set(pr, pr, pr);
      // Yellow → orange → red by stage progress
      fillMat.color.setRGB(1, 0.85 - p * 0.7, 0.05);
      edgeMat.color.setRGB(1, 0.45 - p * 0.4, 0.05 + (1 - p) * 0.1);
      fillMat.opacity = 0.12 + p * 0.28;
      edgeMat.opacity = 0.4 + p * 0.5;
      pulseMat.opacity = 0.15 + p * 0.55;
      root.visible = true;
    },
    hide() {
      root.visible = false;
    },
    dispose() {
      fillGeo.dispose();
      edgeGeo.dispose();
      pulseGeo.dispose();
      fillMat.dispose();
      edgeMat.dispose();
      pulseMat.dispose();
      root.clear();
    },
  };
}

/**
 * Tight directional shadow frustum centered on a world point (player).
 * Keeps 1024 maps sharp in boss arenas without covering the whole world.
 */
export function focusDirectionalShadow(
  light: THREE.DirectionalLight,
  targetX: number,
  targetY: number,
  targetZ: number,
  halfExtent = 42,
): void {
  light.target.position.set(targetX, targetY, targetZ);
  light.target.updateMatrixWorld();
  const cam = light.shadow.camera;
  cam.left = -halfExtent;
  cam.right = halfExtent;
  cam.top = halfExtent;
  cam.bottom = -halfExtent;
  cam.near = 1;
  cam.far = halfExtent * 4 + 80;
  cam.updateProjectionMatrix();
}
