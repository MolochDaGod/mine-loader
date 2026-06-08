import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

/* =====================================================
   MODEL LIBRARY
   Loads Synty-style FBX/OBJ assets, normalises them to the
   voxel block scale (1 voxel = 1 world unit), caches the
   templates, and instantiates animated/static clones.
===================================================== */

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;

export type ModelKind = "character" | "prop";

export interface ModelDef {
  key: string;
  kind: ModelKind;
  format: "fbx" | "obj";
  /** subfolder under /assets and the file name */
  dir: string;
  file: string;
  /** desired height in voxel blocks once placed in-world */
  targetHeight: number;
  /** force this texture (in the same dir) onto every material — used for
   *  MagicaVoxel/Synty palette characters whose per-part PNGs are missing */
  paletteOverride?: string;
  /** extra yaw applied so the model faces a sensible default direction */
  yaw?: number;
}

interface Template {
  raw: THREE.Object3D;
  scale: number;
  offset: THREE.Vector3;
}

/* ---------- CATALOG ---------- */
export const CHARACTERS: ModelDef[] = [
  { key: "hero", kind: "character", format: "fbx", dir: "characters", file: "Character_Hero.fbx", targetHeight: 2.6 },
  { key: "zombie", kind: "character", format: "fbx", dir: "characters", file: "Character_Zombie.fbx", targetHeight: 2.6 },
  { key: "villager0", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager1", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character01.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager2", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character02.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager3", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character03.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager4", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character04.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager5", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character05.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
];

export const PROPS: ModelDef[] = [
  // beach / tropical / village
  { key: "palm", kind: "prop", format: "fbx", dir: "props", file: "PalmTree.fbx", targetHeight: 9 },
  { key: "rock4", kind: "prop", format: "fbx", dir: "props", file: "Rock_4.fbx", targetHeight: 3 },
  { key: "building", kind: "prop", format: "fbx", dir: "props", file: "Building_1.fbx", targetHeight: 7 },
  { key: "bridge", kind: "prop", format: "fbx", dir: "props", file: "Bridge_2.fbx", targetHeight: 3 },
  { key: "chest", kind: "prop", format: "fbx", dir: "props", file: "Chest.fbx", targetHeight: 1.4 },
  { key: "lantern", kind: "prop", format: "fbx", dir: "props", file: "Lantern_1.fbx", targetHeight: 2.2 },
  { key: "boat", kind: "prop", format: "fbx", dir: "props", file: "Boat.fbx", targetHeight: 4 },
  { key: "rowboat", kind: "prop", format: "fbx", dir: "props", file: "Rowboat.fbx", targetHeight: 1.6 },
  // mountain / barren
  { key: "rock3", kind: "prop", format: "fbx", dir: "props", file: "Rock_3.fbx", targetHeight: 4 },
  { key: "rock10", kind: "prop", format: "fbx", dir: "props", file: "Rock_10.fbx", targetHeight: 5 },
  { key: "rock11", kind: "prop", format: "fbx", dir: "props", file: "Rock_11.fbx", targetHeight: 6 },
  { key: "rock12", kind: "prop", format: "fbx", dir: "props", file: "Rock_12.fbx", targetHeight: 4 },
  // dungeon (MagicaVoxel OBJ)
  { key: "knight_statue", kind: "prop", format: "obj", dir: "dungeon", file: "knight_statue.obj", targetHeight: 4 },
  { key: "pillar", kind: "prop", format: "obj", dir: "dungeon", file: "pillar.obj", targetHeight: 5 },
  { key: "dungeon_chest", kind: "prop", format: "obj", dir: "dungeon", file: "chest.obj", targetHeight: 1.4 },
  { key: "door_frame", kind: "prop", format: "obj", dir: "dungeon", file: "door_frame.obj", targetHeight: 4 },
];

const templateCache = new Map<string, Promise<Template | null>>();
const textureCache = new Map<string, THREE.Texture>();

function loadPaletteTexture(dir: string, file: string): THREE.Texture {
  const url = `${ASSET_BASE}${dir}/${file}`;
  let tex = textureCache.get(url);
  if (!tex) {
    tex = new THREE.TextureLoader().load(url);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(url, tex);
  }
  return tex;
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

async function loadRaw(def: ModelDef): Promise<{ obj: THREE.Object3D }> {
  const dirUrl = `${ASSET_BASE}${def.dir}/`;
  if (def.format === "fbx") {
    const loader = new FBXLoader();
    loader.setPath(dirUrl);
    loader.setResourcePath(dirUrl);
    const obj = await loader.loadAsync(def.file);
    return { obj };
  }
  // OBJ + sibling MTL
  const mtlName = def.file.replace(/\.obj$/i, ".mtl");
  const mtlLoader = new MTLLoader();
  mtlLoader.setPath(dirUrl);
  let materials: MTLLoader.MaterialCreator | null = null;
  try {
    materials = await mtlLoader.loadAsync(mtlName);
    materials.preload();
  } catch {
    materials = null;
  }
  const objLoader = new OBJLoader();
  objLoader.setPath(dirUrl);
  if (materials) objLoader.setMaterials(materials);
  const obj = await objLoader.loadAsync(def.file);
  return { obj };
}

async function loadTemplate(def: ModelDef): Promise<Template | null> {
  try {
    const { obj } = await loadRaw(def);

    if (def.paletteOverride) {
      const tex = loadPaletteTexture(def.dir, def.paletteOverride);
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mesh.material = mats.map((m) => {
          const nm = (m as THREE.MeshPhongMaterial)?.clone?.() ?? new THREE.MeshLambertMaterial();
          (nm as THREE.MeshPhongMaterial).map = tex;
          (nm as THREE.MeshPhongMaterial).color = new THREE.Color(0xffffff);
          nm.needsUpdate = true;
          return nm;
        });
      });
    }

    pixelateTextures(obj);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const h = size.y || 1;
    const scale = def.targetHeight / h;
    const center = new THREE.Vector3();
    box.getCenter(center);
    // offset (in scaled world units) that puts the base at y=0 and centres x/z
    const offset = new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale);

    return { raw: obj, scale, offset };
  } catch {
    return null;
  }
}

export function getTemplate(def: ModelDef): Promise<Template | null> {
  if (!templateCache.has(def.key)) templateCache.set(def.key, loadTemplate(def));
  return templateCache.get(def.key)!;
}

/* ---------- INSTANTIATION ----------
   NOTE: the bundled character meshes are static (no skeleton) and the bundled
   animation clips are skeleton-only (no mesh), so the two cannot be retargeted
   onto each other. Characters are therefore placed as static posed meshes;
   motion (e.g. enemy patrols) is driven by transforming the holder, not by a
   skeletal mixer. */
export interface Instance {
  holder: THREE.Group;
}

export function instantiate(def: ModelDef, template: Template): Instance {
  const holder = new THREE.Group();
  // SkeletonUtils.clone safely deep-clones both skinned and plain meshes
  const model = cloneSkeleton(template.raw) as THREE.Object3D;
  model.scale.setScalar(template.scale);
  model.position.copy(template.offset);
  if (def.yaw) holder.rotation.y = def.yaw;
  holder.add(model);
  return { holder };
}
