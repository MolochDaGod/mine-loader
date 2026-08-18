/**
 * GRUDOX explorer play body — Mixamo skeleton + voxel boxes (tvs-explorer-skeleton).
 * CDN: assets.grudge-studio.com/voxgrudge/models/anims/*
 * Scale 0.028 (author cm→m). SI fit to 1.8 m. One mixer. Not box_hero.
 */
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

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

const CORE = ["Idle", "Walk", "Run", "Jump", "Dodge", "Attack"] as const;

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

function stripHipPosition(clip: THREE.AnimationClip): THREE.AnimationClip {
  clip.tracks = clip.tracks.filter((t) => !/hips?\.position$/i.test(t.name));
  return clip;
}

let skelPromise: Promise<THREE.Group> | null = null;

function ensureSkeleton(): Promise<THREE.Group> {
  if (!skelPromise) {
    skelPromise = loadFbx(`${EXPLORER_CDN}/idle.fbx`)
      .then((fbx) => {
        fbx.scale.setScalar(EXPLORER_SKEL_SCALE);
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

    const skel = cloneSkeleton(skelTpl);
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

    const root = new THREE.Group();
    root.name = `GrudgeExplorer_${raceId}`;
    root.add(skel);
    root.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(root);
    const size0 = box0.getSize(new THREE.Vector3());
    if (size0.y > 1e-4) {
      root.scale.setScalar(heightM / size0.y);
      root.updateMatrixWorld(true);
      const box1 = new THREE.Box3().setFromObject(root);
      root.position.y -= box1.min.y;
    }

    const animations: THREE.AnimationClip[] = [];
    const idleClips = (skelTpl as THREE.Group).animations;
    if (idleClips?.[0]) {
      const c = idleClips[0].clone();
      c.name = "Idle";
      animations.push(stripHipPosition(c));
    }

    await Promise.all(
      CORE.filter((n) => n !== "Idle").map(async (name) => {
        const file = ANIM_FILES[name];
        if (!file) return;
        try {
          const fbx = await loadFbx(`${EXPLORER_CDN}/${file}`);
          const raw = fbx.animations?.[0];
          if (!raw) return;
          const clip = raw.clone();
          clip.name = name;
          animations.push(stripHipPosition(clip));
        } catch {
          /* clip optional */
        }
      }),
    );

    return {
      raw: root,
      scale: 1,
      offset: new THREE.Vector3(0, 0, 0),
      animations,
    };
  } catch (err) {
    console.warn("[grudgeExplorerRig] build failed", err);
    return null;
  }
}
