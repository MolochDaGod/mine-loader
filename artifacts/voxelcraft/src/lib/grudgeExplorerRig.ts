/**
 * GRUDOX explorer play body — Mixamo skeleton + voxel boxes (tvs-explorer-skeleton).
 * CDN: assets.grudge-studio.com/voxgrudge/models/anims/*
 * Scale 0.028 (author cm→m). SI fit to 1.8 m. One mixer. Not box_hero.
 *
 * Mixer must bind to the FBX group (Mixamo bones as descendants), not a
 * wrapper Group — clip tracks are `mixamorigHips.*`. See tvs-explorer-skeleton.
 */
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { rematchClipTracks } from "./animRetarget";

export const EXPLORER_CDN = "https://assets.grudge-studio.com/voxgrudge/models/anims";
export const EXPLORER_SKEL_SCALE = 0.028;
export const EXPLORER_HEIGHT_M = 1.8;

const ANIM_FILES: Record<string, string> = {
  Idle: "idle.fbx",
  Walk: "walk-forward.fbx",
  Run: "run-forward.fbx",
  Jump: "jump.fbx",
  Dodge: "dodge-forward.fbx",
  Attack: "sword-shield-attack.fbx",
  Punch: "Attack.fbx",
  Hit: "hit-react.fbx",
  Death: "death-forward.fbx",
  Climb: "climb.fbx",
};

/** Loco only at template time — extra FBX clips starve nature getTemplate. */
const CORE = ["Idle", "Walk", "Run"] as const;

function loadFbx(url: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    const loader = new FBXLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(url, (g) => resolve(g), undefined, reject);
  });
}

function parseHex(c: unknown, fallback: number): number {
  if (typeof c === "number" && Number.isFinite(c)) return c >>> 0;
  if (typeof c === "string") {
    const s = c.trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{6}$/.test(s)) return parseInt(s, 16);
  }
  return fallback;
}

function findBones(skel: THREE.Object3D): Record<string, THREE.Object3D> {
  const bones: Record<string, THREE.Object3D> = {};
  skel.traverse((c) => {
    const n = (c.name || "").toLowerCase();
    if (n.includes("spine2") && !bones.torso) bones.torso = c;
    else if (n.includes("spine1") && !bones.torso) bones.torso = c;
    else if (n.includes("spine") && !bones.torso && !n.includes("spine0"))
      bones.torso = c;
    if (
      n.includes("head") &&
      !n.includes("end") &&
      !n.includes("top") &&
      !bones.head
    )
      bones.head = c;
    if (n.includes("leftupleg") && !bones.legL) bones.legL = c;
    if (n.includes("rightupleg") && !bones.legR) bones.legR = c;
    if (n.includes("leftarm") && !n.includes("fore") && !bones.armL)
      bones.armL = c;
    if (n.includes("rightarm") && !n.includes("fore") && !bones.armR)
      bones.armR = c;
    if (n.includes("hips") || n === "mixamorighips") bones.hips = c;
  });
  return bones;
}

function boxMesh(
  w: number,
  h: number,
  d: number,
  col: number,
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  m.castShadow = true;
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

/**
 * Sync placeholder until Mixamo explorer FBX lands — Steve boxes, feet at Y=0,
 * SI height 1.8 m. Not a production hero; attachExplorerMixamo replaces it.
 */
export function buildVoxelPlayBody(opts: {
  raceId?: string;
  heightM?: number;
  look?: Record<string, unknown> | null;
  tintHex?: number;
  name?: string;
}): THREE.Group {
  const h = opts.heightM && opts.heightM > 0.5 ? opts.heightM : EXPLORER_HEIGHT_M;
  const s = h / EXPLORER_HEIGHT_M;
  const tint =
    typeof opts.tintHex === "number" && Number.isFinite(opts.tintHex)
      ? opts.tintHex >>> 0
      : 0x5a8f3a;
  const skin = 0xc68642;
  const g = new THREE.Group();
  g.name = opts.name ? `voxel_play_${opts.name}` : "voxel_play_body";
  const legH = 0.7 * s;
  const torsoH = 0.65 * s;
  const headH = 0.32 * s;
  const armH = 0.6 * s;
  const legL = boxMesh(0.22 * s, legH, 0.22 * s, 0x3d5c9a);
  legL.position.set(-0.12 * s, legH / 2, 0);
  legL.name = "legL";
  const legR = boxMesh(0.22 * s, legH, 0.22 * s, 0x3d5c9a);
  legR.position.set(0.12 * s, legH / 2, 0);
  legR.name = "legR";
  const torso = boxMesh(0.44 * s, torsoH, 0.24 * s, tint);
  torso.position.set(0, legH + torsoH / 2, 0);
  torso.name = "torso";
  const head = boxMesh(0.32 * s, headH, 0.32 * s, skin);
  head.position.set(0, legH + torsoH + headH / 2, 0);
  head.name = "head";
  const armL = boxMesh(0.16 * s, armH, 0.16 * s, skin);
  armL.position.set(-0.3 * s, legH + torsoH - 0.08 * s, 0);
  armL.name = "armL";
  const armR = boxMesh(0.16 * s, armH, 0.16 * s, skin);
  armR.position.set(0.3 * s, legH + torsoH - 0.08 * s, 0);
  armR.name = "armR";
  g.add(legL, legR, torso, head, armL, armR);
  g.userData.voxelBox = true;
  g.userData.heightM = h;
  g.userData.era = "voxel";
  return g;
}

/** Walk-cycle limb swing for the voxel-box placeholder (Mixamo mixer skips this). */
export function tickVoxelPlayLimbs(
  root: THREE.Object3D,
  dt: number,
  speed: number,
  onGround: boolean,
): void {
  if (!root.userData?.voxelBox) return;
  const t = (root.userData.limbT =
    (Number(root.userData.limbT) || 0) + dt * Math.min(8, 4 + speed));
  const amp = onGround && speed > 0.4 ? Math.min(0.55, speed * 0.18) : 0;
  const swing = Math.sin(t) * amp;
  const armL = root.getObjectByName("armL");
  const armR = root.getObjectByName("armR");
  const legL = root.getObjectByName("legL");
  const legR = root.getObjectByName("legR");
  if (armL) armL.rotation.x = swing;
  if (armR) armR.rotation.x = -swing;
  if (legL) legL.rotation.x = -swing;
  if (legR) legR.rotation.x = swing;
}

function stripHipPosition(clip: THREE.AnimationClip): THREE.AnimationClip {
  clip.tracks = clip.tracks.filter((t) => {
    const n = t.name.toLowerCase();
    return n !== "position" && !n.endsWith(".position");
  });
  return clip;
}

/** FBX AmbientColor / empty slots trip "Texture marked for update but no image data". */
function stripEmptyMaps(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      const m = mat as THREE.MeshStandardMaterial & Record<string, unknown>;
      for (const key of [
        "map",
        "normalMap",
        "emissiveMap",
        "aoMap",
        "roughnessMap",
        "metalnessMap",
        "alphaMap",
        "bumpMap",
        "specularMap",
      ]) {
        const tex = m[key] as THREE.Texture | undefined;
        if (tex && !tex.image) {
          m[key] = null;
          mat.needsUpdate = true;
        }
      }
    }
  });
}

let skelPromise: Promise<THREE.Group> | null = null;

function ensureSkeleton(): Promise<THREE.Group> {
  if (!skelPromise) {
    skelPromise = loadFbx(`${EXPLORER_CDN}/idle.fbx`)
      .then((fbx) => {
        fbx.scale.setScalar(EXPLORER_SKEL_SCALE);
        stripEmptyMaps(fbx);
        fbx.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) c.visible = false;
        });
        return fbx;
      })
      .catch((err) => {
        skelPromise = null;
        throw err;
      });
  }
  return skelPromise;
}

export async function buildGrudgeExplorerTemplate(opts?: {
  raceId?: string;
  heightM?: number;
  look?: Record<string, unknown> | null;
  tintHex?: number;
}): Promise<{
  raw: THREE.Object3D;
  scale: number;
  offset: THREE.Vector3;
  animations: THREE.AnimationClip[];
} | null> {
  try {
    const skelTpl = await ensureSkeleton();
    const raceId = String(opts?.raceId || "explorer").toLowerCase();
    const look = opts?.look || {};
    const heightM = opts?.heightM && opts.heightM > 0.5 ? opts.heightM : EXPLORER_HEIGHT_M;
    const skin = parseHex(look.skin, 0xd9a066);
    const shirt = parseHex(look.shirt ?? opts?.tintHex, 0xc0392b);
    const pants = parseHex(look.pants, 0x2e3440);
    const hat = parseHex(look.hatColor, 0xb03030);
    const bulk =
      raceId === "orc" ? 1.12 : raceId === "dwarf" ? 1.15 : raceId === "elf" ? 0.92 : 1;

    // Same as tvs-explorer-skeleton: Object3D.clone, not SkeletonUtils.
    // instantiate() will SkeletonUtils.clone this FBX group and bind the mixer
    // on that clone so mixamorig* tracks resolve.
    const skel = skelTpl.clone(true);
    skel.name = `GrudgeExplorer_${raceId}`;
    skel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) c.visible = false;
    });
    const bones = findBones(skel);
    if (bones.torso)
      bones.torso.add(boxMesh(1.2 * bulk, 1.4, 0.8 * bulk, shirt));
    if (bones.head) {
      bones.head.add(boxMesh(0.9 * bulk, 0.9 * bulk, 0.9 * bulk, skin));
      if (raceId === "orc") bones.head.add(boxMesh(0.12, 0.25, 0.12, 0xe8e0c8));
      else if (raceId === "dwarf") bones.head.add(boxMesh(0.7, 0.35, 0.35, 0x6b3a1a));
      else if (raceId === "elf") bones.head.add(boxMesh(0.15, 0.35, 0.1, skin));
      else if (raceId === "barbarian") bones.head.add(boxMesh(1.0, 0.2, 1.0, hat));
      else if (raceId === "undead") bones.head.add(boxMesh(0.6, 0.08, 0.08, 0x2b2e35));
    }
    if (bones.legL) bones.legL.add(boxMesh(0.5 * bulk, 1.2, 0.5 * bulk, pants));
    if (bones.legR) bones.legR.add(boxMesh(0.5 * bulk, 1.2, 0.5 * bulk, pants));
    if (bones.armL) bones.armL.add(boxMesh(0.4 * bulk, 1.1, 0.4 * bulk, shirt));
    if (bones.armR) bones.armR.add(boxMesh(0.4 * bulk, 1.1, 0.4 * bulk, shirt));

    // instantiate() overwrites model.scale / position — bake SI into those.
    skel.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(skel);
    const size0 = box0.getSize(new THREE.Vector3());
    const combined =
      size0.y > 1e-4 ? EXPLORER_SKEL_SCALE * (heightM / size0.y) : EXPLORER_SKEL_SCALE;
    skel.scale.setScalar(combined);
    skel.updateMatrixWorld(true);
    const box1 = new THREE.Box3().setFromObject(skel);
    const center = box1.getCenter(new THREE.Vector3());
    const offset = new THREE.Vector3(-center.x, -box1.min.y, -center.z);
    skel.scale.setScalar(1);
    skel.position.set(0, 0, 0);

    const bindClip = (clip: THREE.AnimationClip, name: string) => {
      const c = rematchClipTracks(clip.clone(), skel);
      c.name = name;
      return stripHipPosition(c);
    };

    const animations: THREE.AnimationClip[] = [];
    const idleClips = (skelTpl as THREE.Group).animations;
    if (idleClips?.[0]) animations.push(bindClip(idleClips[0], "Idle"));

    await Promise.all(
      CORE.filter((n) => n !== "Idle").map(async (name) => {
        const file = ANIM_FILES[name];
        if (!file) return;
        try {
          const fbx = await loadFbx(`${EXPLORER_CDN}/${file}`);
          stripEmptyMaps(fbx);
          const raw = fbx.animations?.[0];
          if (!raw) return;
          animations.push(bindClip(raw, name));
        } catch {
          /* clip optional */
        }
      }),
    );

    return {
      raw: skel,
      scale: combined,
      offset,
      animations,
    };
  } catch (err) {
    console.warn("[grudgeExplorerRig] build failed", err);
    return null;
  }
}
