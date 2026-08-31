import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadEpicFight } from "./epicFightLoader";
import {
  CDN_ASSET_BASE,
  getGltfLoader,
  getLoadingManager,
  getTextureLoader,
} from "./renderPipeline";
import {
  CHARACTERS,
  PROPS,
  ANIMALS,
  CREATURES,
  TOOLS,
  WEAPONS,
  findModelDef,
  type ModelKind,
  type ModelDef,
} from "@workspace/asset-catalog";
import { tvsCharacterCdnKey } from "./tvsRegistry";
import { prepareClipsForGroundedKit } from "./animGrounding";
import { rematchClipTracks } from "./animRetarget";
import { isBipedLocomotion, locomotionClassFor } from "./locomotionClass";
import { buildGrudgeExplorerTemplate } from "./grudgeExplorerRig";

/* =====================================================
   MODEL LIBRARY
   Loads Synty-style FBX/OBJ assets and glTF (GLB) animals,
   normalises them to the voxel block scale (1 voxel = 1 world
   unit), caches the templates, and instantiates animated/static
   clones. GLB animals carry skeletal animation clips (Walk/Idle/
   Run/...), so their instances expose an AnimationMixer.
===================================================== */

/* Single seam for where the 3D asset library ("voxel mine") is served from.
   Defaults to the locally-bundled `${BASE_URL}assets/`. Set VITE_ASSET_BASE_URL
   (a full URL pointing at the assets root, e.g. an R2/CDN public bucket URL) to
   load every model/texture from there at runtime ΓÇö no code change needed, the
   curated library just has to be uploaded preserving the same folder layout. */
function resolveAssetBase(): string {
  const override = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined)?.trim();
  if (override) return override.endsWith("/") ? override : `${override}/`;
  return `${import.meta.env.BASE_URL}assets/`;
}

export const ASSET_BASE = resolveAssetBase();

/* ModelKind/ModelDef, the six catalog arrays, and findModelDef are the pure
   asset-catalog data layer ΓÇö they now live in the shared `@workspace/asset-catalog`
   lib (consumed by both this engine and the public asset-distribution API) and are
   re-exported here so existing engine/UI imports keep working unchanged. */
export type { ModelKind, ModelDef };
export { CHARACTERS, PROPS, ANIMALS, CREATURES, TOOLS, WEAPONS, findModelDef };

interface Template {
  raw: THREE.Object3D;
  scale: number;
  offset: THREE.Vector3;
  /** skeletal animation clips (GLB animals); empty for static models */
  animations: THREE.AnimationClip[];
}

const templateCache = new Map<string, Promise<Template | null>>();
const textureCache = new Map<string, THREE.Texture>();

/**
 * CDN / asset URL cache-bust epoch (world fleet deploy stamp or asset catalog).
 * Appended as `?v=` so re-uploaded same-path GLBs are not stuck in browser/CDN.
 */
let assetCacheEpoch = "";

export function setAssetCacheEpoch(epoch: string): void {
  assetCacheEpoch = (epoch || "").trim();
}

export function getAssetCacheEpoch(): string {
  return assetCacheEpoch;
}

/** Append deploy epoch query when set (idempotent if already present). */
export function withAssetCacheBust(url: string): string {
  if (!assetCacheEpoch || !url) return url;
  if (/[?&]v=/.test(url)) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(assetCacheEpoch)}`;
}

/**
 * Drop in-memory model templates + palette textures so the next load re-fetches
 * (uses current assetCacheEpoch for CDN URLs). Does not touch localStorage.
 */
export function clearModelTemplateCache(): void {
  templateCache.clear();
  gltfSourceCache.clear();
  for (const tex of textureCache.values()) {
    try {
      tex.dispose();
    } catch {
      /* ignore */
    }
  }
  textureCache.clear();
  try {
    THREE.Cache.clear();
  } catch {
    /* older three / no Cache */
  }
}

function loadPaletteTexture(dir: string, file: string): THREE.Texture {
  const url = withAssetCacheBust(`${ASSET_BASE}${dir}/${file}`);
  let tex = textureCache.get(url);
  if (!tex) {
    tex = getTextureLoader().load(url);
    // Pixel atlas art: nearest. World GLBs may override later.
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(url, tex);
  }
  return tex;
}

/** Local path under ASSET_BASE, or full CDN URL when def.cdnKey is set. */
function resolveModelUrls(def: ModelDef): { localDir: string; localFile: string; cdnUrl: string | null } {
  const localDir = `${ASSET_BASE}${def.dir}/`;
  const tvsKey = def.kind === "character" ? tvsCharacterCdnKey(def.key) : null;
  const key = def.cdnKey || tvsKey;
  const cdnUrl = key
    ? `${CDN_ASSET_BASE.replace(/\/$/, "")}/${key.replace(/^\//, "")}`
    : null;
  return { localDir, localFile: def.file, cdnUrl };
}

function pixelateTextures(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
      if (mat && mat.map) {
        mat.map.magFilter = THREE.NearestFilter;
        mat.map.minFilter = THREE.NearestFilter;
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
    }
  });
}

/**
 * Uniform scale so a mesh's AABB matches catalog targetHeight (and optional
 * structure footprint). Units cancel: cm- or m-authored meshes both work via
 * `target / measured` ΓÇö do NOT pre-multiply measured height by a decade
 * "unitFix" (that zeroed the scale and left raw 100-unit meshes unscaled).
 *
 * `displayOnly` packs (block atlas sheets, hat packs) normalize by max axis
 * so they stay tabletop dioramas instead of continent-sized mini-maps.
 */
export function computePlacementScale(
  size: { x: number; y: number; z: number },
  def: Pick<ModelDef, "targetHeight" | "structure" | "displayOnly">,
): number {
  const target = def.targetHeight > 0 ? def.targetHeight : 1.8;
  const sx = Math.max(size.x, 1e-6);
  const sy = Math.max(size.y, 1e-6);
  const sz = Math.max(size.z, 1e-6);

  let scale: number;
  if (def.displayOnly) {
    const maxDim = Math.max(sx, sy, sz);
    scale = Math.max(target, 2) / maxDim;
  } else {
    scale = target / sy;
    // Buildings: also fit the catalog footprint so wide villages aren't 100├ù
    // in X/Z when height alone looks "correct".
    const fp = def.structure?.footprint;
    if (fp && fp.w > 0 && fp.d > 0) {
      const scaleW = fp.w / sx;
      const scaleD = fp.d / sz;
      scale = Math.min(scale, scaleW * 1.02, scaleD * 1.02);
    }
  }

  if (!Number.isFinite(scale) || scale <= 0) scale = 1;
  // Characters ~2.4, big keeps ~16ΓÇô26; allow a little headroom for bosses
  return Math.min(32, Math.max(0.01, scale));
}

/**
 * Serialize all shared-GLTFLoader work. Concurrent setPath/loadAsync on one
 * singleton is what produced:
 *   /assets/stations/https:/assets.grudge-studio.com/models/grudge6/human.glb
 */
let _gltfLoadChain: Promise<unknown> = Promise.resolve();

function enqueueGltfLoad<T>(fn: () => Promise<T>): Promise<T> {
  const run = _gltfLoadChain.then(fn, fn);
  // Keep chain alive even when a load fails
  _gltfLoadChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** One parse per CDN/local file — mossy_rock + woods_* share huge pack GLBs. */
const gltfSourceCache = new Map<
  string,
  Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>
>();

function gltfSourceKey(localDir: string, file: string, cdnUrl: string | null): string {
  return cdnUrl
    ? `cdn:${cdnUrl.replace(/\?.*$/, "")}`
    : `local:${localDir}${file}`;
}

/**
 * THREE.Loader always concatenates `path + url`. Never pass an absolute
 * https:// URL while path is non-empty. Prefer CDN when catalog has cdnKey
 * (grudge6 / fleet shells are not in the SPA /assets tree).
 */
async function loadGltfWithFallback(
  localDir: string,
  file: string,
  cdnUrl: string | null,
): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  return enqueueGltfLoad(async () => {
    const loader = getGltfLoader();
    const dir = localDir.endsWith("/") ? localDir : `${localDir}/`;
    const localUrl = withAssetCacheBust(`${dir}${file}`);

    const loadAbs = async (url: string) => {
      // Absolute URL only ΓÇö path must stay empty (getGltfLoader already clears)
      loader.setPath("");
      loader.setResourcePath("");
      return loader.loadAsync(url);
    };

    // Prefer CDN first when we have a catalog CDN key ΓÇö avoids guaranteed
    // local 404 storms for grudge6 / world-fleet / nature packs.
    if (cdnUrl) {
      const abs = withAssetCacheBust(cdnUrl);
      try {
        const gltf = await loadAbs(abs);
        return { scene: gltf.scene, animations: gltf.animations ?? [] };
      } catch (cdnErr) {
        // Fall through to local SPA copy if CDN fails
        console.warn(
          `[modelLibrary] CDN miss, try local: ${abs}`,
          (cdnErr as Error)?.message || cdnErr,
        );
      }
    }

    try {
      const gltf = await loadAbs(localUrl);
      return { scene: gltf.scene, animations: gltf.animations ?? [] };
    } catch (localErr) {
      if (!cdnUrl) throw localErr;
      // Last attempt: CDN again (in case first was flaky)
      const abs = withAssetCacheBust(cdnUrl);
      const gltf = await loadAbs(abs);
      return { scene: gltf.scene, animations: gltf.animations ?? [] };
    }
  });
}

async function loadRaw(
  def: ModelDef,
): Promise<{ obj: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const { localDir, localFile, cdnUrl } = resolveModelUrls(def);
  if (def.format === "efjson") {
    const tex = def.paletteOverride ? loadPaletteTexture(def.dir, def.paletteOverride) : null;
    const { object, animations } = await loadEpicFight(`${localDir}${localFile}`, {
      clipName: def.key,
      texture: tex,
      animationUrls: (def.animationFiles ?? []).map((a) => ({
        name: a.name,
        url: `${localDir}${a.file}`,
      })),
    });
    return { obj: object, animations };
  }
  if (def.format === "glb" || def.format === "gltf") {
    // Shared GLTFLoader: Meshopt + DRACO (renderPipeline). Uncompressed OK.
    // Clone per catalog key so mesh isolation cannot hide siblings' meshes.
    const srcKey = gltfSourceKey(localDir, localFile, cdnUrl);
    let pending = gltfSourceCache.get(srcKey);
    if (!pending) {
      pending = loadGltfWithFallback(localDir, localFile, cdnUrl).catch((err) => {
        gltfSourceCache.delete(srcKey);
        throw err;
      });
      gltfSourceCache.set(srcKey, pending);
    }
    const { scene, animations } = await pending;
    return { obj: cloneSkeleton(scene), animations };
  }
  if (def.format === "fbx") {
    const loader = new FBXLoader(getLoadingManager());
    loader.setPath(localDir);
    loader.setResourcePath(localDir);
    const obj = await loader.loadAsync(withAssetCacheBust(localFile));
    return { obj, animations: [] };
  }
  // OBJ + optional sibling MTL. rpg_weapons ship OBJ-only (no .mtl in public/) ΓÇö
  // probing missing MTLs floods 404s and steals bandwidth from box_hero under load.
  const skipMtl =
    /rpg_weapons|pixel_tools|tools[/\\]/i.test(localDir) ||
    /rpg_weapons|pixel_tools/i.test(def.dir || "");
  let materials: MTLLoader.MaterialCreator | null = null;
  if (!skipMtl) {
    const mtlName = localFile.replace(/\.obj$/i, ".mtl");
    const mtlLoader = new MTLLoader(getLoadingManager());
    mtlLoader.setPath(localDir);
    try {
      materials = await mtlLoader.loadAsync(withAssetCacheBust(mtlName));
      materials.preload();
    } catch {
      materials = null;
    }
  }
  const objLoader = new OBJLoader(getLoadingManager());
  objLoader.setPath(localDir);
  if (materials) objLoader.setMaterials(materials);
  const obj = await objLoader.loadAsync(withAssetCacheBust(localFile));
  // OBJ-only packs: ensure a visible default material (no black voids)
  if (!materials) {
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!mesh.material) {
        mesh.material = new THREE.MeshStandardMaterial({
          color: 0xc0c4cc,
          roughness: 0.55,
          metalness: 0.15,
        });
      }
    });
  }
  return { obj, animations: [] };
}

async function loadTemplate(def: ModelDef): Promise<Template | null> {
  if (def.key === "grudge_explorer") {
    return buildGrudgeExplorerTemplate();
  }
  try {
    const { obj, animations } = await loadRaw(def);

    if (def.paletteOverride) {
      const tex = loadPaletteTexture(def.dir, def.paletteOverride);
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const wasArray = Array.isArray(mesh.material);
        const mats = wasArray ? (mesh.material as THREE.Material[]) : [mesh.material];
        const swapped = mats.map((m) => {
          const nm = (m as THREE.MeshPhongMaterial)?.clone?.() ?? new THREE.MeshLambertMaterial();
          (nm as THREE.MeshPhongMaterial).map = tex;
          (nm as THREE.MeshPhongMaterial).color = new THREE.Color(0xffffff);
          nm.needsUpdate = true;
          return nm;
        });
        // Keep scalar material scalar: an array material on geometry without
        // groups renders NOTHING in THREE (single-material OBJs have no groups).
        mesh.material = wasArray ? swapped : swapped[0];
      });
    }

    // Multi-mesh packs: isolate meshName (or first of meshNames) so a realm
    // never loads 3ΓÇô6 complete maps from one GLB as a single prop.
    if (def.meshName || (def.meshNames && def.meshNames.length > 0)) {
      const want = new Set(
        [def.meshName, ...(def.meshNames ?? [])].filter(Boolean) as string[],
      );
      // Prefer exact meshName; otherwise keep only the first listed mesh + children
      const preferred = def.meshName ?? def.meshNames![0]!;
      const keepRoots: THREE.Object3D[] = [];
      obj.traverse((o) => {
        if (want.has(o.name) || o.name === preferred) keepRoots.push(o);
      });
      if (keepRoots.length > 0) {
        const keeper = keepRoots.find((k) => k.name === preferred) ?? keepRoots[0]!;
        // Detach siblings: hide everything not under keeper
        obj.traverse((o) => {
          if (o === obj || o === keeper) return;
          let p: THREE.Object3D | null = o;
          let under = false;
          while (p) {
            if (p === keeper) {
              under = true;
              break;
            }
            p = p.parent;
          }
          if (!under && o !== keeper) o.visible = false;
        });
        keeper.visible = true;
      }
    }

    pixelateTextures(obj);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!mesh.visible) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Skinned bind-pose bounds are wrong; distance-cull at game layer.
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      // Ensure color maps stay in sRGB for ACES tone mapping.
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const mat of mats) {
        const m = mat as THREE.MeshStandardMaterial;
        if (m.map && m.map.isTexture) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
      }
    });

    // MagicaVoxel OBJ arsenal (rpg_weapons/): plant so the denser "grip" end sits
    // at min.y. Those packs often export tip-down; flipping 180┬░ on X before
    // measuring puts the pommel/handle at the base so hand attach is upright.
    if (def.kind === "tool" && def.format === "obj" && def.dir === "rpg_weapons") {
      obj.updateMatrixWorld(true);
      const pre = new THREE.Box3().setFromObject(obj);
      const preSize = new THREE.Vector3();
      pre.getSize(preSize);
      // Only flip when the long axis is mostly Y (vertical sword/staff)
      if (preSize.y >= preSize.x * 0.85 && preSize.y >= preSize.z * 0.85) {
        obj.rotation.x += Math.PI;
      }
    }

    // Prefer skinned body AABB (props/weapons inflate full-object boxes ΓåÆ 100├ù scale).
    obj.updateMatrixWorld(true);
    let box = new THREE.Box3();
    let skinned = 0;
    obj.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.visible) {
        box.expandByObject(o);
        skinned++;
      }
    });
    if (skinned === 0) box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = computePlacementScale(size, def);
    const center = new THREE.Vector3();
    box.getCenter(center);
    // offset (in scaled world units) that puts the base at y=0 and centres x/z
    // Must use the same scale as model.scale ΓÇö never "unit-fix" height alone
    // (that cancelled scale and left cm meshes 100├ù tall).
    const offset = new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale);

    // BIPED only: strip hip/root position (weapon skills / loco packs).
    // Flyers (dragons/birds) + ground animals keep their own skeleton clips.
    const loco = locomotionClassFor(def.kind, def.key);
    const safeAnims = isBipedLocomotion(loco)
      ? prepareClipsForGroundedKit(animations)
      : animations;

    return { raw: obj, scale, offset, animations: safeAnims };
  } catch {
    return null;
  }
}

/** Hang-break for local files. CDN nature packs are large — give them longer. */
const TEMPLATE_LOAD_TIMEOUT_MS = 12_000;
const TEMPLATE_CDN_TIMEOUT_MS = 30_000;

/**
 * Load + cache a model template. Never hangs forever: after timeout returns
 * null and records a failed entry so scene apply can finish (was stuck at 85%).
 */
export function getTemplate(
  def: ModelDef,
  opts?: { timeoutMs?: number },
): Promise<Template | null> {
  if (!templateCache.has(def.key)) {
    templateCache.set(def.key, loadTemplate(def));
  }
  const pending = templateCache.get(def.key)!;
  const ms =
    opts?.timeoutMs ??
    (def.cdnKey ? TEMPLATE_CDN_TIMEOUT_MS : TEMPLATE_LOAD_TIMEOUT_MS);
  if (ms <= 0) return pending;

  return new Promise<Template | null>((resolve) => {
    let settled = false;
    const finish = (v: Template | null) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    const timer = setTimeout(() => {
      console.warn(
        `[modelLibrary] getTemplate timeout ${ms}ms for "${def.key}" — still loading, not restarting`,
      );
      // Keep the in-flight promise. Deleting it restarted the same 20–40 MB
      // nature pack and stacked 12s timeouts (mossy_rock / redwood_tree / …).
      finish(null);
    }, ms);
    pending
      .then((t) => {
        clearTimeout(timer);
        if (!t && templateCache.get(def.key) === pending) {
          templateCache.delete(def.key);
        }
        finish(t);
      })
      .catch(() => {
        clearTimeout(timer);
        if (templateCache.get(def.key) === pending) {
          templateCache.delete(def.key);
        }
        finish(null);
      });
  });
}

/* ---------- INSTANTIATION ----------
   NOTE: the bundled FBX character meshes are static (no skeleton) and their
   bundled animation clips are skeleton-only (no mesh), so the two cannot be
   retargeted onto each other ΓÇö those characters are placed as static posed
   meshes and any motion is driven by transforming the holder.
   GLB animals, by contrast, ARE skinned and ship their own clips, so their
   instances expose an AnimationMixer + named actions for real animation. */
export interface Instance {
  holder: THREE.Group;
  /** present only for animated (GLB) models */
  mixer?: THREE.AnimationMixer;
  /** clip name -> action (e.g. "Walk", "Idle", "Run") */
  actions?: Record<string, THREE.AnimationAction>;
}

export function instantiate(def: ModelDef, template: Template): Instance {
  const holder = new THREE.Group();
  // SkeletonUtils.clone safely deep-clones both skinned and plain meshes
  const model = cloneSkeleton(template.raw) as THREE.Object3D;
  model.scale.setScalar(template.scale);
  model.position.copy(template.offset);
  if (def.yaw) holder.rotation.y = def.yaw;
  holder.add(model);

  if (template.animations.length) {
    // Skinned meshes' bind-pose bounds make THREE's frustum cull wrongly hide
    // animated animals; we do our own distance culling, so disable it here.
    model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    });
    const mixer = new THREE.AnimationMixer(model);
    // Biped clips may be double-prepared (idempotent strip); animals/flyers raw
    const loco = locomotionClassFor(def.kind, def.key);
    const clips = isBipedLocomotion(loco)
      ? prepareClipsForGroundedKit(template.animations)
      : template.animations;
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of clips) {
      const bound = rematchClipTracks(clip, model);
      actions[clip.name] = mixer.clipAction(bound);
    }
    return { holder, mixer, actions };
  }
  return { holder };
}

