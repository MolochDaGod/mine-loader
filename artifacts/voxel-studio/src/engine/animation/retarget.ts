import * as THREE from "three";
import { resolveRigMap, type HumanBoneRole, type RigMap } from "./rigMap";

// ---------------------------------------------------------------------------
// retarget.ts — copy rotation animation from a donor rig onto a DIFFERENT
// skinned target rig (world-space rotation-delta retargeting).
// ---------------------------------------------------------------------------
// The donor (a Blockbench/Minecraft-style "third-person shooter" pistol rig) is
// NODE-animated, not skinned: its clips rotate a handful of named cube nodes
// (one whole-arm segment per arm, head, torso, one whole-leg segment per leg)
// plus an embedded gun. The targets are multi-segment SKINNED humanoids
// (Mixamo / Meshy) whose bones rest in a completely different pose. There is no
// skin to transfer, so we retarget ROTATION only, per the limb map below.
//
// For each mapped limb we capture, at REST, the donor node's world rotation and
// the target bone's (and its parent's) world rotation. Then for every keyframe
// we take the donor bone's world-space rotation DELTA from its own rest and
// re-apply that same world delta on top of the target bone's rest, converting
// the result back into the target bone's LOCAL space:
//
//   qSourceWorld(t) = qSourceParentRest * qLocal(t)
//   qDelta(t)       = qSourceWorld(t) * inv(qSourceRest)        // world delta
//   qTargetWorld(t) = qDelta(t) * qTargetRest
//   qLocal_target(t)= inv(qTargetParentRest) * qTargetWorld(t)
//
// This handles the very different rest poses far better than copying local
// rotations verbatim. It is still APPROXIMATE: the donor's single-segment arms
// drive only the target UpperArm (the forearm/hand keep their rest pose) and
// the donor's source-parent animation is ignored, so the result is deliberately
// "rough" — good enough to read as a pistol stance, not a polished hand pose.
//
// Pure THREE math; never imports Engine.ts.
// ---------------------------------------------------------------------------

/** Canonical limbs we know how to retarget between the donor and a humanoid. */
export type LimbKey = "head" | "spine" | "rightArm" | "leftArm" | "rightLeg" | "leftLeg";

/** Target bone name per limb for a specific rig (tolerant-matched). */
export type LimbBoneMap = Partial<Record<LimbKey, string>>;

/** Spec passed to AnimatedCharacter to retarget a donor clip set onto its rig. */
export interface RetargetSpec {
  /** Donor GLB url (loaded via AssetManager, shared/cached, read at rest). */
  url: string;
  /** Target bone name per limb for the host rig. */
  boneByLimb: LimbBoneMap;
  /** Prefix prepended to each donor clip name (e.g. "pistol_"). */
  prefix: string;
}

// Donor node name per limb in the TPS pistol rig (from GLB inspection).
const SOURCE_NODE_BY_LIMB: Record<LimbKey, string> = {
  head: "Head_16",
  spine: "group_18",
  rightArm: "Rightarm_14",
  leftArm: "Leftarm_19",
  rightLeg: "RightLeg_21",
  leftLeg: "Leftleg_23",
};

/** Normalize a node/bone name for tolerant matching (lowercase, alphanumerics
 *  only) — GLTFLoader strips reserved chars like the "mixamorig:" colon. */
function normName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findByName(root: THREE.Object3D, name: string): THREE.Object3D | null {
  const target = normName(name);
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (found) return;
    if (normName(o.name) === target) found = o;
  });
  return found;
}

interface Binding {
  /** Exact target bone `.name` used to build the output track. */
  targetTrackName: string;
  qSourceRest: THREE.Quaternion;
  qSourceParentRest: THREE.Quaternion;
  qTargetRest: THREE.Quaternion;
  qTargetParentRestInv: THREE.Quaternion;
}

/**
 * Retarget the donor's rotation clips onto `targetRoot`, returning NEW clips
 * whose tracks address the target's bones. Both `sourceScene` and `targetRoot`
 * MUST be at their rest pose when this is called (no clip applied yet).
 *
 * Unmapped donor nodes (the gun parts) and non-rotation tracks are dropped;
 * clips that end up with zero usable tracks are skipped. Returns [] when the
 * limb map resolves nothing (e.g. donor/bone names missing) so the caller keeps
 * its base clips.
 */
export function retargetClips(
  sourceScene: THREE.Object3D,
  sourceClips: THREE.AnimationClip[],
  targetRoot: THREE.Object3D,
  boneByLimb: LimbBoneMap,
  prefix: string,
): THREE.AnimationClip[] {
  sourceScene.updateMatrixWorld(true);
  targetRoot.updateMatrixWorld(true);

  // key = normalized donor node name -> binding
  const bindings = new Map<string, Binding>();
  for (const limb of Object.keys(SOURCE_NODE_BY_LIMB) as LimbKey[]) {
    const tgtName = boneByLimb[limb];
    if (!tgtName) continue;
    const srcNode = findByName(sourceScene, SOURCE_NODE_BY_LIMB[limb]);
    const tgtBone = findByName(targetRoot, tgtName);
    if (!srcNode || !tgtBone) continue;

    const qSourceRest = srcNode.getWorldQuaternion(new THREE.Quaternion());
    const qSourceParentRest = srcNode.parent
      ? srcNode.parent.getWorldQuaternion(new THREE.Quaternion())
      : new THREE.Quaternion();
    const qTargetRest = tgtBone.getWorldQuaternion(new THREE.Quaternion());
    const qTargetParentRest = tgtBone.parent
      ? tgtBone.parent.getWorldQuaternion(new THREE.Quaternion())
      : new THREE.Quaternion();

    bindings.set(normName(srcNode.name), {
      targetTrackName: tgtBone.name,
      qSourceRest,
      qSourceParentRest,
      qTargetRest,
      qTargetParentRestInv: qTargetParentRest.clone().invert(),
    });
  }
  if (bindings.size === 0) return [];

  const qLocal = new THREE.Quaternion();
  const qSourceWorld = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const qTargetWorld = new THREE.Quaternion();
  const qTargetLocal = new THREE.Quaternion();
  const invSourceRest = new THREE.Quaternion();

  const out: THREE.AnimationClip[] = [];
  for (const clip of sourceClips) {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue;
      const dot = track.name.lastIndexOf(".");
      const nodePart = dot >= 0 ? track.name.slice(0, dot) : track.name;
      const b = bindings.get(normName(nodePart));
      if (!b) continue; // unmapped donor node (e.g. the gun) — drop

      invSourceRest.copy(b.qSourceRest).invert();
      const times = track.times;
      const values = track.values;
      const outValues = new Float32Array(values.length);
      for (let i = 0; i < times.length; i++) {
        const o = i * 4;
        qLocal.set(values[o], values[o + 1], values[o + 2], values[o + 3]);
        qSourceWorld.copy(b.qSourceParentRest).multiply(qLocal);
        qDelta.copy(qSourceWorld).multiply(invSourceRest);
        qTargetWorld.copy(qDelta).multiply(b.qTargetRest);
        qTargetLocal.copy(b.qTargetParentRestInv).multiply(qTargetWorld).normalize();
        outValues[o] = qTargetLocal.x;
        outValues[o + 1] = qTargetLocal.y;
        outValues[o + 2] = qTargetLocal.z;
        outValues[o + 3] = qTargetLocal.w;
      }
      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${b.targetTrackName}.quaternion`,
          Array.from(times),
          Array.from(outValues),
        ),
      );
    }
    if (tracks.length > 0) {
      out.push(new THREE.AnimationClip(`${prefix}${clip.name}`, clip.duration, tracks));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Skinned → skinned retargeting (Mixamo donors onto arbitrary humanoid rigs)
// ---------------------------------------------------------------------------
// Unlike the node-rig path above (fixed donor node names), this pairs donor and
// target bones by canonical HUMANOID ROLE (see rigMap.ts), so ANY Mixamo-named
// donor drives ANY rig whose bones resolve — Meshy imports, the canonical
// characterMale, manual creatureRig templates, and Character Builder voxel
// exports alike. Same world-space rotation-delta math as retargetClips, plus
// the hips POSITION track (scaled by the rigs' hips-height ratio) so runs and
// deaths keep their root motion instead of animating in place.
// ---------------------------------------------------------------------------

/** Roles worth carrying rotation for (fingers/twists are dropped on purpose —
 *  voxel rigs don't have them and partial hands read as broken). */
const RETARGET_ROLES: HumanBoneRole[] = [
  "hips", "spine", "chest", "neck", "head",
  "shoulderL", "shoulderR",
  "armL", "armR", "foreArmL", "foreArmR", "handL", "handR",
  "legL", "legR", "kneeL", "kneeR", "footL", "footR",
];

/**
 * Retarget `sourceClips` from a skinned donor onto `targetRoot` by humanoid
 * role. Both hierarchies must be at REST. Rig maps are resolved automatically
 * when not provided. Returns [] when either side fails to resolve a humanoid
 * core, so callers keep their base clips.
 */
export function retargetSkinnedClips(
  sourceScene: THREE.Object3D,
  sourceClips: THREE.AnimationClip[],
  targetRoot: THREE.Object3D,
  opts: { prefix?: string; sourceMap?: RigMap; targetMap?: RigMap } = {},
): THREE.AnimationClip[] {
  sourceScene.updateMatrixWorld(true);
  targetRoot.updateMatrixWorld(true);

  const srcMap = opts.sourceMap ?? resolveRigMap(sourceScene);
  const tgtMap = opts.targetMap ?? resolveRigMap(targetRoot);
  const prefix = opts.prefix ?? "";

  interface B {
    targetTrackName: string;
    qSourceRest: THREE.Quaternion;
    qSourceParentRest: THREE.Quaternion;
    qTargetRest: THREE.Quaternion;
    qTargetParentRestInv: THREE.Quaternion;
  }
  // key = normalized donor bone name → binding
  const bindings = new Map<string, B>();
  let srcHips: THREE.Object3D | null = null;
  let tgtHips: THREE.Object3D | null = null;
  for (const role of RETARGET_ROLES) {
    const sName = srcMap[role];
    const tName = tgtMap[role];
    if (!sName || !tName) continue;
    const src = findByName(sourceScene, sName);
    const tgt = findByName(targetRoot, tName);
    if (!src || !tgt) continue;
    if (role === "hips") {
      srcHips = src;
      tgtHips = tgt;
    }
    bindings.set(normName(src.name), {
      targetTrackName: tgt.name,
      qSourceRest: src.getWorldQuaternion(new THREE.Quaternion()),
      qSourceParentRest: src.parent
        ? src.parent.getWorldQuaternion(new THREE.Quaternion())
        : new THREE.Quaternion(),
      qTargetRest: tgt.getWorldQuaternion(new THREE.Quaternion()),
      qTargetParentRestInv: (tgt.parent
        ? tgt.parent.getWorldQuaternion(new THREE.Quaternion())
        : new THREE.Quaternion()
      ).invert(),
    });
  }
  if (bindings.size < 5) return []; // not enough of a biped on either side

  // Hips translation scale: how far the target's hips sit above its feet vs the
  // donor's. World Y at rest is a fair proxy for both (feet rest at origin).
  const srcHipsY = srcHips ? srcHips.getWorldPosition(new THREE.Vector3()).y : 0;
  const tgtHipsY = tgtHips ? tgtHips.getWorldPosition(new THREE.Vector3()).y : 0;
  const posScale = srcHipsY > 1e-4 ? tgtHipsY / srcHipsY : 0;
  const srcHipsRest = srcHips ? srcHips.position.clone() : new THREE.Vector3();
  const tgtHipsRest = tgtHips ? tgtHips.position.clone() : new THREE.Vector3();
  const srcHipsNorm = srcHips ? normName(srcHips.name) : "";

  const qLocal = new THREE.Quaternion();
  const qSourceWorld = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const qTargetWorld = new THREE.Quaternion();
  const qTargetLocal = new THREE.Quaternion();
  const invSourceRest = new THREE.Quaternion();

  const out: THREE.AnimationClip[] = [];
  for (const clip of sourceClips) {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf(".");
      const nodePart = normName(dot >= 0 ? track.name.slice(0, dot) : track.name);

      if (track instanceof THREE.VectorKeyframeTrack && track.name.endsWith(".position")) {
        // Only the hips carry translation; everything else stays bone-local.
        if (nodePart !== srcHipsNorm || !tgtHips || posScale === 0) continue;
        const times = track.times;
        const values = track.values;
        const outValues = new Float32Array(values.length);
        for (let i = 0; i < times.length; i++) {
          const o = i * 3;
          // Delta from the donor's rest hips, scaled, re-applied on the target's.
          outValues[o] = tgtHipsRest.x + (values[o] - srcHipsRest.x) * posScale;
          outValues[o + 1] = tgtHipsRest.y + (values[o + 1] - srcHipsRest.y) * posScale;
          outValues[o + 2] = tgtHipsRest.z + (values[o + 2] - srcHipsRest.z) * posScale;
        }
        tracks.push(
          new THREE.VectorKeyframeTrack(
            `${tgtHips.name}.position`,
            Array.from(times),
            Array.from(outValues),
          ),
        );
        continue;
      }

      if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue;
      const b = bindings.get(nodePart);
      if (!b) continue;
      invSourceRest.copy(b.qSourceRest).invert();
      const times = track.times;
      const values = track.values;
      const outValues = new Float32Array(values.length);
      for (let i = 0; i < times.length; i++) {
        const o = i * 4;
        qLocal.set(values[o], values[o + 1], values[o + 2], values[o + 3]);
        qSourceWorld.copy(b.qSourceParentRest).multiply(qLocal);
        qDelta.copy(qSourceWorld).multiply(invSourceRest);
        qTargetWorld.copy(qDelta).multiply(b.qTargetRest);
        qTargetLocal.copy(b.qTargetParentRestInv).multiply(qTargetWorld).normalize();
        outValues[o] = qTargetLocal.x;
        outValues[o + 1] = qTargetLocal.y;
        outValues[o + 2] = qTargetLocal.z;
        outValues[o + 3] = qTargetLocal.w;
      }
      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${b.targetTrackName}.quaternion`,
          Array.from(times),
          Array.from(outValues),
        ),
      );
    }
    if (tracks.length > 0) {
      out.push(new THREE.AnimationClip(`${prefix}${clip.name}`, clip.duration, tracks));
    }
  }
  return out;
}
