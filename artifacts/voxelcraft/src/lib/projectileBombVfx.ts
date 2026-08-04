/**
 * projectilebomb.glb loader + clone helpers for gun seeker / beam muzzle FX.
 * Local: /assets/models/projectilebomb.glb
 * CDN fallback: assets.grudge-studio.com
 */
import * as THREE from "three";
import { ASSET_BASE } from "./modelLibrary";
import { getGltfLoader } from "./renderPipeline";
import { SEEKER_MESH_SCALE } from "./gunCombat";

// ASSET_BASE already ends with /assets/ — never join with a leading slash
export const PROJECTILE_BOMB_LOCAL = `${ASSET_BASE.replace(/\/?$/, "/")}models/projectilebomb.glb`;
export const PROJECTILE_BOMB_CDN =
  "https://assets.grudge-studio.com/models/vfx/projectilebomb.glb";

let loadPromise: Promise<THREE.Object3D | null> | null = null;
let template: THREE.Object3D | null = null;

function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    }
  });
}

async function loadOnce(url: string): Promise<THREE.Object3D | null> {
  const loader = getGltfLoader();
  // Shared loader may retain path from a prior relative load — clear it
  loader.setPath("");
  loader.setResourcePath("");
  try {
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) return null;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : mesh.material
            ? [mesh.material]
            : [];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if ("emissive" in std) {
            std.emissive = std.emissive ?? new THREE.Color(0x224466);
            std.emissiveIntensity = Math.max(std.emissiveIntensity ?? 0, 0.55);
          }
          mat.transparent = false;
          mat.depthWrite = true;
        }
      }
    });
    return root;
  } catch {
    return null;
  }
}

/** Cached load of projectilebomb.glb (local then CDN). */
export function loadProjectileBombTemplate(): Promise<THREE.Object3D | null> {
  if (template) return Promise.resolve(template);
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    // CDN first — local /assets/models/projectilebomb.glb is often missing on SPA
    let root = await loadOnce(PROJECTILE_BOMB_CDN);
    if (!root) root = await loadOnce(PROJECTILE_BOMB_LOCAL);
    if (!root) {
      // Non-fatal: gun VFX falls back to procedural spheres
      return null;
    }
    template = root;
    return template;
  })();
  return loadPromise;
}

/** Clone a small seeker bomb mesh; falls back to a glowing sphere. */
export function cloneSeekerMesh(scale = SEEKER_MESH_SCALE): THREE.Object3D {
  if (template) {
    const c = template.clone(true);
    c.scale.setScalar(scale);
    c.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((m) => m.clone())
          : mesh.material.clone();
      }
    });
    return c;
  }
  const geo = new THREE.SphereGeometry(0.12, 10, 10);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x66ccff,
    emissive: 0x2288aa,
    emissiveIntensity: 0.9,
    metalness: 0.35,
    roughness: 0.35,
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.setScalar(scale / SEEKER_MESH_SCALE);
  return m;
}

/** Spin / emissive pulse for live seeker bombs. */
export function tickSeekerMesh(mesh: THREE.Object3D, dt: number, t: number) {
  mesh.rotation.x += dt * 4.2;
  mesh.rotation.y += dt * 6.5;
  mesh.traverse((o) => {
    const meshO = o as THREE.Mesh;
    if (!meshO.isMesh) return;
    const mats = Array.isArray(meshO.material)
      ? meshO.material
      : [meshO.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if ("emissiveIntensity" in std) {
        std.emissiveIntensity = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 14));
      }
    }
  });
}

/** Optional teardown of shared template (dispose path). */
export function disposeProjectileBombTemplate() {
  if (template) {
    disposeObject(template);
    template = null;
  }
  loadPromise = null;
}
