import { useEffect, useState } from "react";
import * as THREE from "three";
import { findModelDef, getTemplate, instantiate, type ModelDef } from "./modelLibrary";

/* =====================================================
   MODEL ICON RENDERER
   Renders a model (e.g. a tool/weapon) to a small PNG data-URL for use as an
   inventory/hotbar icon. One shared offscreen WebGLRenderer is reused for every
   icon and results are cached per model key. If WebGL isn't available the
   renderer stays null and callers fall back to the item emoji.
===================================================== */

const ICON_SIZE = 128;
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let initTried = false;

function init(): boolean {
  if (initTried) return renderer !== null;
  initTried = true;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ICON_SIZE;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.95));
    const dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(3, 5, 4);
    scene.add(dir);
    camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  } catch {
    renderer = null;
  }
  return renderer !== null;
}

async function render(def: ModelDef): Promise<string | null> {
  if (!init() || !renderer || !scene || !camera) return null;
  try {
    const tmpl = await getTemplate(def);
    if (!tmpl) return null;
    const { holder } = instantiate(def, tmpl);
    // Detach in `finally` so a throw in render()/toDataURL() (e.g. context loss)
    // can't orphan the holder in the shared icon scene.
    scene.add(holder);
    try {
      const box = new THREE.Box3().setFromObject(holder);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const dist = maxDim * 2.1;
      // three-quarter view so the tool's shape reads clearly
      camera.position.set(center.x + dist * 0.85, center.y + dist * 0.55, center.z + dist * 0.95);
      camera.lookAt(center);
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    } finally {
      scene.remove(holder);
    }
  } catch {
    return null;
  }
}

/** Render (or return cached) PNG data-URL icon for a model key, or null. */
export function getModelIcon(modelKey: string): Promise<string | null> {
  const hit = cache.get(modelKey);
  if (hit !== undefined) return Promise.resolve(hit);
  const inflight = pending.get(modelKey);
  if (inflight) return inflight;
  const def = findModelDef(modelKey);
  if (!def) return Promise.resolve(null);
  const p = render(def).then((url) => {
    if (url) cache.set(modelKey, url);
    pending.delete(modelKey);
    return url;
  });
  pending.set(modelKey, p);
  return p;
}

/** React hook: returns the rendered icon data-URL for a model key (or null
 *  while loading / when unavailable). Safe to call with an undefined key. */
export function useModelIcon(modelKey?: string): string | null {
  const [url, setUrl] = useState<string | null>(
    modelKey ? cache.get(modelKey) ?? null : null,
  );
  useEffect(() => {
    let alive = true;
    if (!modelKey) {
      setUrl(null);
      return;
    }
    const cached = cache.get(modelKey);
    if (cached !== undefined) {
      setUrl(cached);
      return;
    }
    getModelIcon(modelKey).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [modelKey]);
  return url;
}
