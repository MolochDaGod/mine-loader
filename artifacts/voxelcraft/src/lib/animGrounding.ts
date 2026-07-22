/**
 * Animation grounding SSOT — grudge-character-correctness for Mine-Loader.
 *
 * Prevents: hip-float, looking-at-ground from hip pitch tracks, feet through
 * terrain, weapon skill root-motion skating.
 *
 * Rules (hard):
 * 1. Ground from skinned body AABB min.y — NEVER pelvis.y ≈ 0 as feet
 * 2. Strip .position tracks on hip/root when binding packs to a grounded kit
 * 3. Re-ground after first anim sample / equip / one-shot end
 * 4. Holder.world Y = terrain feet; model local offset holds feet at 0
 * 5. grudge6 + Mixamo + TVS share one pipeline (this module + CharacterAnimator)
 */
import * as THREE from "three";
import { SKELETON_BONE_ALIASES } from "./animRetarget";

/** Bones whose position tracks cause hip-float / ground skate when played on a grounded kit. */
const ROOT_MOTION_BONE_HINTS = [
  "hips",
  "hip",
  "pelvis",
  "root",
  "bip001",
  "mixamorighips",
  "mixamorig:hips",
  "armature",
  "character",
  "metarig",
];

/** Hip/root position tracks only — keep foot bone positions if present. */
function trackIsRootMotion(track: THREE.KeyframeTrack): boolean {
  const name = track.name;
  const lower = name.toLowerCase().replace(/\s+/g, "");
  // Must be a position channel
  if (!lower.endsWith(".position") && lower !== "position" && !lower.includes(".position")) {
    return false;
  }
  if (lower === "position") return true; // scene-root translation
  const bone = lower.replace(/\.position.*/, "").split("/").pop() || "";
  // Never strip pure foot/toe tracks
  if (bone.includes("foot") || bone.includes("toe") || bone.includes("ankle")) {
    return false;
  }
  return ROOT_MOTION_BONE_HINTS.some((h) => bone.includes(h));
}

/** Root scale tracks also skew AABB / "giant" 2H poses. */
function trackIsRootScale(track: THREE.KeyframeTrack): boolean {
  const lower = track.name.toLowerCase().replace(/\s+/g, "");
  if (!lower.endsWith(".scale") && lower !== "scale") return false;
  if (lower === "scale") return true;
  const bone = lower.replace(/\.scale.*/, "").split("/").pop() || "";
  return ROOT_MOTION_BONE_HINTS.some((h) => bone.includes(h));
}

/**
 * Clone clip with hip/root position (+ optional root scale) removed.
 * Use for ALL grounded biped kits unless true root-motion gameplay.
 *
 * LESSON (GreatSword / 2H / Headbutt):
 * Position tracks on hips + clampWhenFinished on deep end poses caused
 * feet-through-terrain and "pointing at ground" until idle restored.
 * Always strip hip position; never re-ground from a clamped attack pose.
 */
export function stripPositionTracks(
  clip: THREE.AnimationClip,
  opts?: { keepRootTranslationXZ?: boolean; stripRootScale?: boolean },
): THREE.AnimationClip {
  const keepXZ = opts?.keepRootTranslationXZ === true;
  const stripScale = opts?.stripRootScale !== false;
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of clip.tracks) {
    if (stripScale && trackIsRootScale(t)) continue;
    if (!trackIsRootMotion(t)) {
      tracks.push(t);
      continue;
    }
    if (keepXZ && t instanceof THREE.VectorKeyframeTrack) {
      const vals = t.values.slice();
      for (let i = 1; i < vals.length; i += 3) vals[i] = 0;
      tracks.push(
        new THREE.VectorKeyframeTrack(t.name, t.times.slice(), vals),
      );
    }
    // else drop track entirely
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
}

/** Apply stripPositionTracks to every clip in a list (idempotent). */
export function prepareClipsForGroundedKit(
  clips: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  return clips.map((c) => {
    const dirty =
      c.tracks.some(trackIsRootMotion) || c.tracks.some(trackIsRootScale);
    return dirty ? stripPositionTracks(c) : c;
  });
}

/**
 * Combat one-shots that often end in a deep bend / lunge (risk: look-down +
 * terrain pierce if clampWhenFinished freezes last frame).
 * Prefer Idle recover without holding end pose.
 */
export const COMBAT_ONESHOT_NO_CLAMP_END = [
  "GreatSword",
  "SwordAttack",
  "Punch",
  "Kick",
  "Headbutt",
  "HeadButt",
  "HeavyAttack",
  "2H_Attack",
  "Overhead",
  "Attack_Heavy",
  "Attack01",
  "Attack1",
  "Attack2",
  "Attack3",
  "MeleeAttack",
  "Slash",
  "MagicArea",
  "Dodge",
  "Roll",
  "Jump",
] as const;

export function isCombatOneShotNoClampEnd(clipName: string): boolean {
  const n = clipName.toLowerCase().replace(/[\s_-]+/g, "");
  return COMBAT_ONESHOT_NO_CLAMP_END.some(
    (c) => n.includes(c.toLowerCase().replace(/[\s_-]+/g, "")),
  );
}

/** Skinned body AABB (ignores weapons/props parented later). */
export function bodyBoxFromSkinned(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let n = 0;
  root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.visible) {
      // Prefer geometry bounding box in bind pose if available
      if (!sm.geometry.boundingBox) sm.geometry.computeBoundingBox();
      box.expandByObject(sm);
      n++;
    }
  });
  if (n === 0) box.setFromObject(root);
  return box;
}

/**
 * Shift model so feet sit at local Y = groundY (default 0).
 * Operates on the mesh under holder (or root itself).
 * Returns delta Y applied.
 */
export function groundFeetLocal(
  model: THREE.Object3D,
  groundY = 0,
): number {
  model.updateMatrixWorld(true);
  const box = bodyBoxFromSkinned(model);
  if (!Number.isFinite(box.min.y)) return 0;
  const dy = groundY - box.min.y;
  if (Math.abs(dy) < 1e-5) return 0;
  model.position.y += dy;
  return dy;
}

/** Center XZ on hips/pelvis if found; else geometric center. */
export function centerXZOnPelvis(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  const pelvis = findBoneObject(model, "hips");
  if (pelvis) {
    const w = new THREE.Vector3();
    pelvis.getWorldPosition(w);
    const parent = model.parent;
    if (parent) {
      const local = parent.worldToLocal(w.clone());
      model.position.x -= local.x - model.position.x;
      model.position.z -= local.z - model.position.z;
    } else {
      model.position.x -= w.x;
      model.position.z -= w.z;
    }
    return;
  }
  const box = bodyBoxFromSkinned(model);
  const c = new THREE.Vector3();
  box.getCenter(c);
  model.position.x -= c.x;
  model.position.z -= c.z;
}

export function findBoneObject(
  root: THREE.Object3D,
  role: keyof typeof SKELETON_BONE_ALIASES,
): THREE.Object3D | null {
  const names = SKELETON_BONE_ALIASES[role] || [];
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (found) return;
    const n = o.name;
    if (!n) return;
    for (const a of names) {
      if (n === a || n.endsWith(a) || n.replace(/:/g, "") === a.replace(/:/g, "")) {
        found = o;
        return;
      }
    }
  });
  return found;
}

/**
 * After mixer has sampled a pose, re-ground feet (hip tracks / one-shots).
 * Call after forceBase, playOnce start sample, or equip.
 * Local only — pair with placeFeetOnTerrain for world terrain Y.
 */
export function reGroundAfterAnimSample(
  holder: THREE.Object3D,
  groundY = 0,
): number {
  // Prefer first child model (standard instantiate layout)
  const model = holder.children[0] ?? holder;
  return groundFeetLocal(model, groundY);
}

/**
 * BEST PRACTICE: feet on terrain.
 * 1) Local model: skinned body min.y → 0 (never pelvis)
 * 2) Holder world Y = terrain surface (capsule feet / surfaceY)
 *
 * Use this for players, NPCs, foes, allies, remotes — one script path.
 */
export function placeFeetOnTerrain(
  holder: THREE.Object3D,
  terrainY: number,
  opts?: { regroundLocal?: boolean },
): void {
  if (opts?.regroundLocal !== false) {
    reGroundAfterAnimSample(holder, 0);
  }
  holder.position.y = terrainY;
}

/** True if world feet are within epsilon of terrain (for debug/QA). */
export function feetMatchTerrain(
  holder: THREE.Object3D,
  terrainY: number,
  eps = 0.15,
): boolean {
  return Math.abs(holder.position.y - terrainY) <= eps;
}

/** Full deploy grounding pass for a newly instantiated humanoid. */
export function deployGroundHumanoid(
  holder: THREE.Group,
  opts?: { faceYaw?: number; groundY?: number },
): { height: number; feetError: number } {
  const model = holder.children[0] ?? holder;
  if (opts?.faceYaw) model.rotation.y += opts.faceYaw;
  model.updateMatrixWorld(true);
  // Feet to 0 first from bind/rest
  groundFeetLocal(model, opts?.groundY ?? 0);
  model.updateMatrixWorld(true);
  const box = bodyBoxFromSkinned(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const feetError = Math.abs(box.min.y - (opts?.groundY ?? 0));
  return { height: size.y, feetError };
}

export interface CharacterLookReport {
  ok: boolean;
  height: number;
  feetMinY: number;
  hasPelvis: boolean;
  hasHandR: boolean;
  errors: string[];
}

export function diagnoseCharacterLook(holder: THREE.Object3D): CharacterLookReport {
  const model = holder.children[0] ?? holder;
  model.updateMatrixWorld(true);
  const box = bodyBoxFromSkinned(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const errors: string[] = [];
  if (size.y < 1.2 || size.y > 3.2) {
    errors.push(`height ${size.y.toFixed(2)}m outside human band [1.2, 3.2]`);
  }
  if (Math.abs(box.min.y) > 0.12) {
    errors.push(`feet minY=${box.min.y.toFixed(3)} (want ~0) — hip-float or sink`);
  }
  const pelvis = findBoneObject(model, "hips");
  const handR = findBoneObject(model, "handR");
  if (!pelvis) errors.push("pelvis/hips bone not found");
  return {
    ok: errors.length === 0,
    height: size.y,
    feetMinY: box.min.y,
    hasPelvis: !!pelvis,
    hasHandR: !!handR,
    errors,
  };
}

/**
 * Weapon skill / combat one-shot names that often ship with root translation.
 * Always strip when binding. Keep in sync with COMBAT_ONESHOT_NO_CLAMP_END.
 */
export const HIGH_RISK_ROOT_MOTION_CLIPS = [
  "SwordAttack",
  "GreatSword",
  "Punch",
  "Kick",
  "Headbutt",
  "HeadButt",
  "HeavyAttack",
  "2H_Attack",
  "Overhead",
  "Attack01",
  "Attack1",
  "Attack2",
  "Attack3",
  "MeleeAttack",
  "Slash",
  "Dodge",
  "Roll",
  "MagicCast",
  "MagicArea",
  "BowDraw",
  "RifleRun",
  "Jump",
  "Death",
] as const;
