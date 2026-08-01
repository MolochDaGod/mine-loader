// ---------------------------------------------------------------------------
// Manual creature rigging for the Character Builder.
//
// Lets a hand-built voxel creature be rigged WITHOUT a source skeleton: the user
// picks a skeleton template (biped / quadruped), the joints are seeded into the
// build's bounding box, dragged into place in the editor, and then turned into
// the exact {@link VoxelResult} + {@link LoadedModel} shape the existing GLB
// exporter / animated-preview already consume. Voxels bind to their nearest
// placed joint, a synthetic bone hierarchy carries those joints, and a small
// library of procedural clips (idle / walk / attack) animates the bones — so the
// rigid bone-attach + clip wiring in `voxelGlbExport.ts` is reused unchanged.
//
// Pure geometry/data. Never imports Engine.ts.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import type { LoadedModel } from "./modelImport";
import type { VoxelResult, VoxelRig } from "./voxelize";

export type RigTemplateId = "biped" | "quadruped";

/** A joint in a skeleton template, positioned in NORMALIZED build-AABB space. */
export interface JointSpec {
  name: string;
  parent: string | null;
  /** x,z in [0,1] (0.5 = centered); y in [0,1] (0 = feet, 1 = top); z+ = front. */
  nx: number;
  ny: number;
  nz: number;
}

/** A placed joint in editor WORLD space (the frame the static voxel mesh uses). */
export interface RigJoint {
  name: string;
  parent: string | null;
  pos: { x: number; y: number; z: number };
}

export const RIG_TEMPLATES: Record<
  RigTemplateId,
  { label: string; joints: JointSpec[] }
> = {
  biped: {
    label: "Biped",
    // Mixamo-style humanoid chain so every limb voxel binds to a dedicated joint
    // (no arm/leg voxels left out or grabbed by the torso) and the layout lines up
    // with Mixamo's bone hierarchy:
    //   root(feet) → hips → spine → head
    //   spine → shoulderL/R (clavicle) → armL/R (upper-arm swing) →
    //          foreArmL/R (elbow) → handL/R (wrist; the weapon/prop attach point)
    //   hips → legL/R (thigh swing pivot) → kneeL/R (shin) → footL/R
    // The hand joints give Mixamo-style wrist nodes so imported hand bones map
    // cleanly AND so bows/swords/etc. can be parented to a real hand bone.
    // Root at the FEET (ny:0) so the figure stands/pivots on the ground. The arm
    // swing happens at armL/armR (top of the actual arm) and the leg swing at
    // legL/legR (the thigh at the hip); the shoulders stay near-static connectors
    // and the knees/feet are children that follow their leg rigidly — so the new
    // joints give clean binding targets without any animation tearing.
    joints: [
      { name: "root", parent: null, nx: 0.5, ny: 0.0, nz: 0.5 },
      { name: "hips", parent: "root", nx: 0.5, ny: 0.46, nz: 0.5 },
      { name: "spine", parent: "hips", nx: 0.5, ny: 0.66, nz: 0.5 },
      { name: "head", parent: "spine", nx: 0.5, ny: 0.9, nz: 0.5 },
      { name: "shoulderL", parent: "spine", nx: 0.38, ny: 0.85, nz: 0.5 },
      { name: "armL", parent: "shoulderL", nx: 0.2, ny: 0.78, nz: 0.5 },
      { name: "foreArmL", parent: "armL", nx: 0.13, ny: 0.6, nz: 0.5 },
      { name: "handL", parent: "foreArmL", nx: 0.1, ny: 0.44, nz: 0.5 },
      { name: "shoulderR", parent: "spine", nx: 0.62, ny: 0.85, nz: 0.5 },
      { name: "armR", parent: "shoulderR", nx: 0.8, ny: 0.78, nz: 0.5 },
      { name: "foreArmR", parent: "armR", nx: 0.87, ny: 0.6, nz: 0.5 },
      { name: "handR", parent: "foreArmR", nx: 0.9, ny: 0.44, nz: 0.5 },
      { name: "legL", parent: "hips", nx: 0.42, ny: 0.44, nz: 0.5 },
      { name: "kneeL", parent: "legL", nx: 0.42, ny: 0.24, nz: 0.5 },
      { name: "footL", parent: "kneeL", nx: 0.42, ny: 0.04, nz: 0.55 },
      { name: "legR", parent: "hips", nx: 0.58, ny: 0.44, nz: 0.5 },
      { name: "kneeR", parent: "legR", nx: 0.58, ny: 0.24, nz: 0.5 },
      { name: "footR", parent: "kneeR", nx: 0.58, ny: 0.04, nz: 0.55 },
    ],
  },
  quadruped: {
    label: "Quadruped",
    // Root at the feet (ny:0) keeps the body grounded; the pelvis (hips) hangs
    // off it and the legs pivot at the hip/shoulder line.
    joints: [
      { name: "root", parent: null, nx: 0.5, ny: 0.0, nz: 0.34 },
      { name: "hips", parent: "root", nx: 0.5, ny: 0.52, nz: 0.34 },
      { name: "spine", parent: "hips", nx: 0.5, ny: 0.56, nz: 0.52 },
      { name: "neck", parent: "spine", nx: 0.5, ny: 0.62, nz: 0.72 },
      { name: "head", parent: "neck", nx: 0.5, ny: 0.66, nz: 0.88 },
      { name: "tail", parent: "hips", nx: 0.5, ny: 0.52, nz: 0.1 },
      { name: "legFL", parent: "spine", nx: 0.32, ny: 0.4, nz: 0.66 },
      { name: "legFR", parent: "spine", nx: 0.68, ny: 0.4, nz: 0.66 },
      { name: "legBL", parent: "hips", nx: 0.32, ny: 0.4, nz: 0.2 },
      { name: "legBR", parent: "hips", nx: 0.68, ny: 0.4, nz: 0.2 },
    ],
  },
};

/** Convert grid cell coords -> editor world center (matches the static mesh). */
function cellWorld(cx: number, cy: number, cz: number, dim: number): THREE.Vector3 {
  return new THREE.Vector3(cx + 0.5 - dim / 2, cy + 0.5, cz + 0.5 - dim / 2);
}

/** Voxel AABB in grid coords (falls back to the full grid when empty). */
function cellsAabb(
  cells: number[],
  dim: number,
): { min: THREE.Vector3; max: THREE.Vector3 } {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i + 3 < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (!isFinite(minX)) {
    return {
      min: new THREE.Vector3(0, 0, 0),
      max: new THREE.Vector3(dim - 1, dim - 1, dim - 1),
    };
  }
  return {
    min: new THREE.Vector3(minX, minY, minZ),
    max: new THREE.Vector3(maxX, maxY, maxZ),
  };
}

/**
 * Seed a skeleton template into a build's bounding box, returning joints in
 * editor world space ready to hand to {@link CharacterEditor.enterRigMode}.
 */
export function templateToJoints(
  templateId: RigTemplateId,
  cells: number[],
  dim: number,
): RigJoint[] {
  const { min, max } = cellsAabb(cells, dim);
  const sx = max.x - min.x || 1;
  const sy = max.y - min.y || 1;
  const sz = max.z - min.z || 1;
  return RIG_TEMPLATES[templateId].joints.map((j) => {
    const gx = min.x + j.nx * sx;
    const gy = min.y + j.ny * sy;
    const gz = min.z + j.nz * sz;
    const w = cellWorld(gx, gy, gz, dim);
    return { name: j.name, parent: j.parent, pos: { x: w.x, y: w.y, z: w.z } };
  });
}

/** Cap on joints pulled from an imported skeleton (keeps the rig UI bounded). */
const MAX_MODEL_JOINTS = 64;

/**
 * Extract a named-joint skeleton from an ATTACHED model's bone hierarchy and fit
 * it into the build's bounding box. Lets a user import a rigged model and reuse
 * its joint layout as the starting rig for a voxel creature (then drag to refine).
 * Bone names are kept (de-duplicated) and the parent chain is preserved across any
 * truncated bones. Returns [] when the model exposes no usable skeleton.
 */
export function modelToJoints(
  model: LoadedModel,
  cells: number[],
  dim: number,
): RigJoint[] {
  const all = model.skeleton?.bones ?? [];
  if (all.length === 0) return [];
  const used = all.slice(0, MAX_MODEL_JOINTS);
  const inSet = new Set<THREE.Bone>(used);

  // Stable, de-duplicated joint name per bone.
  const nameOf = new Map<THREE.Bone, string>();
  const seen = new Set<string>();
  used.forEach((b, i) => {
    const base = (b.name || `joint${i}`).trim() || `joint${i}`;
    let nm = base;
    let k = 1;
    while (seen.has(nm)) nm = `${base}_${k++}`;
    seen.add(nm);
    nameOf.set(b, nm);
  });

  // Bone world positions, then their AABB (in model space).
  model.root.updateMatrixWorld(true);
  const wp = used.map((b) => b.getWorldPosition(new THREE.Vector3()));
  const bmin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const bmax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const p of wp) {
    bmin.min(p);
    bmax.max(p);
  }
  const bsx = bmax.x - bmin.x || 1;
  const bsy = bmax.y - bmin.y || 1;
  const bsz = bmax.z - bmin.z || 1;

  // Fit the normalized bone cloud into the voxel build's AABB (same as templates).
  const { min, max } = cellsAabb(cells, dim);
  const sx = max.x - min.x || 1;
  const sy = max.y - min.y || 1;
  const sz = max.z - min.z || 1;

  return used.map((b, i) => {
    const p = wp[i];
    const gx = min.x + ((p.x - bmin.x) / bsx) * sx;
    const gy = min.y + ((p.y - bmin.y) / bsy) * sy;
    const gz = min.z + ((p.z - bmin.z) / bsz) * sz;
    const w = cellWorld(gx, gy, gz, dim);
    // Parent = nearest ancestor bone still in the kept set (skips truncated bones).
    let parent: string | null = null;
    let pn: THREE.Object3D | null = b.parent;
    while (pn) {
      if (pn instanceof THREE.Bone && inSet.has(pn)) {
        parent = nameOf.get(pn) ?? null;
        break;
      }
      pn = pn.parent;
    }
    return { name: nameOf.get(b)!, parent, pos: { x: w.x, y: w.y, z: w.z } };
  });
}

/** Build a bone hierarchy (index-aligned to `joints`) in editor world space. */
function buildBones(joints: RigJoint[]): {
  root: THREE.Object3D;
  boneNames: string[];
  boneWorldBind: THREE.Matrix4[];
} {
  const root = new THREE.Object3D();
  root.name = "CreatureRig";
  const byName = new Map<string, THREE.Bone>();
  const bones: THREE.Bone[] = [];
  for (const j of joints) {
    const b = new THREE.Bone();
    b.name = j.name;
    bones.push(b);
    byName.set(j.name, b);
  }
  // Parent + set local position = world(joint) - world(parent).
  joints.forEach((j, i) => {
    const b = bones[i];
    const parent = j.parent ? byName.get(j.parent) : undefined;
    if (parent && j.parent) {
      const pj = joints.find((p) => p.name === j.parent);
      parent.add(b);
      b.position.set(
        j.pos.x - (pj?.pos.x ?? 0),
        j.pos.y - (pj?.pos.y ?? 0),
        j.pos.z - (pj?.pos.z ?? 0),
      );
    } else {
      root.add(b);
      b.position.set(j.pos.x, j.pos.y, j.pos.z);
    }
  });
  root.updateMatrixWorld(true);
  const boneNames = joints.map((j) => j.name);
  const boneWorldBind = bones.map((b) => b.matrixWorld.clone());
  return { root, boneNames, boneWorldBind };
}

/** Bind each filled cell to its nearest placed joint (by world distance). */
function bindCells(
  cells: number[],
  dim: number,
  joints: RigJoint[],
): Map<number, number> {
  const boneOfCell = new Map<number, number>();
  const jp = joints.map((j) => new THREE.Vector3(j.pos.x, j.pos.y, j.pos.z));
  // The template's structural feet "root" (parentless, named "root") is an origin
  // only — it must not win voxels, or the lowest leg/foot cubes would bind to it
  // (static) and never swing. Scoped to that exact joint so an IMPORTED skeleton's
  // own bones (incl. a deforming bone named "root") stay bindable. Indices stay
  // aligned to `joints`. Fallback: if a rig has NO other joints, keep root bindable
  // so binding is never empty.
  const bindable = joints.map((j) => !(j.parent === null && j.name === "root"));
  const useFilter = bindable.some(Boolean);
  const p = new THREE.Vector3();
  for (let i = 0; i + 3 < cells.length; i += 4) {
    const cx = cells[i], cy = cells[i + 1], cz = cells[i + 2];
    p.copy(cellWorld(cx, cy, cz, dim));
    let best = -1;
    let bestD = Infinity;
    for (let b = 0; b < jp.length; b++) {
      if (useFilter && !bindable[b]) continue;
      const d = p.distanceToSquared(jp[b]);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best >= 0) boneOfCell.set(cx + cy * dim + cz * dim * dim, best);
  }
  return boneOfCell;
}

// ---- procedural clip library ------------------------------------------------

/** Build a quaternion track for a bone from a series of XYZ-euler keyframes. */
function rotTrack(
  bone: string,
  times: number[],
  eulers: [number, number, number][],
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, "XYZ");
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
}

type RigRole =
  | "spine" | "head" | "neck" | "tail"
  | "shoulderL" | "shoulderR"
  | "armL" | "armR" | "foreArmL" | "foreArmR" | "handL" | "handR"
  | "legL" | "legR"
  | "kneeL" | "kneeR" | "footL" | "footR"
  | "legFL" | "legFR" | "legBL" | "legBR";

const CANON_ROLES: RigRole[] = [
  "spine", "head", "neck", "tail",
  "shoulderL", "shoulderR",
  "armL", "armR", "foreArmL", "foreArmR", "handL", "handR",
  "legL", "legR",
  "kneeL", "kneeR", "footL", "footR",
  "legFL", "legFR", "legBL", "legBR",
];

/**
 * Map placed joints onto animation roles. Template joints already use the canonical
 * role names (matched exactly first, so template behavior is unchanged); an IMPORTED
 * skeleton's bones (e.g. `mixamorig:LeftUpLeg`) are matched fuzzily by keyword + side
 * so the same procedural clips still drive them.
 */
function resolveRoles(joints: RigJoint[]): Partial<Record<RigRole, string>> {
  const names = joints.map((j) => j.name);
  const out: Partial<Record<RigRole, string>> = {};
  const claimed = new Set<string>();
  const claim = (role: RigRole, name: string) => {
    out[role] = name;
    claimed.add(name);
  };
  // 1) Exact canonical names (the template path — unchanged behavior).
  for (const r of CANON_ROLES) {
    const hit = names.find((n) => n === r && !claimed.has(n));
    if (hit) claim(r, hit);
  }
  // 2) Fuzzy fill any unresolved roles from the remaining bones.
  const lc = names.map((n) => ({ name: n, n: n.toLowerCase() }));
  const sep = "[._:\\- ]";
  const isL = (n: string) => n.includes("left") || new RegExp(`(^|${sep})l(${sep}|$)`).test(n) || n.endsWith("l");
  const isR = (n: string) => n.includes("right") || new RegExp(`(^|${sep})r(${sep}|$)`).test(n) || n.endsWith("r");
  const isFront = (n: string) => n.includes("front") || n.includes("fore") || new RegExp(`(^|${sep})f`).test(n);
  const isBack = (n: string) => n.includes("back") || n.includes("hind") || n.includes("rear") || new RegExp(`(^|${sep})b`).test(n);
  const isLeg = (n: string) => /leg|thigh|shin|calf|knee|foot|paw/.test(n);
  const isArm = (n: string) => /arm|hand|shoulder|clavicle|elbow|wrist/.test(n);
  const pick = (role: RigRole, pred: (n: string) => boolean) => {
    if (out[role]) return;
    const hit = lc.find((j) => !claimed.has(j.name) && pred(j.n));
    if (hit) claim(role, hit.name);
  };
  const isShoulder = (n: string) => n.includes("shoulder") || n.includes("clavicle");
  const isFoot = (n: string) => n.includes("foot") || n.includes("ankle") || n.includes("toe");
  const isKnee = (n: string) => n.includes("knee") || n.includes("shin") || n.includes("calf");
  const isHand = (n: string) => n.includes("hand") || n.includes("wrist") || n.includes("fist") || n.includes("claw");
  const isForearm = (n: string) => n.includes("forearm") || n.includes("lowerarm") || n.includes("elbow");
  pick("head", (n) => n.includes("head") || n.includes("skull"));
  pick("neck", (n) => n.includes("neck"));
  pick("tail", (n) => n.includes("tail"));
  pick("spine", (n) => n.includes("spine") || n.includes("chest") || n.includes("torso"));
  // Specific limb segments first (shoulder/foot/knee) so they aren't swallowed by
  // the broad isArm/isLeg picks below — e.g. an imported "LeftFoot" must claim
  // footL, not the generic legL.
  pick("shoulderL", (n) => isShoulder(n) && isL(n));
  pick("shoulderR", (n) => isShoulder(n) && isR(n));
  pick("footL", (n) => isFoot(n) && isL(n));
  pick("footR", (n) => isFoot(n) && isR(n));
  pick("kneeL", (n) => isKnee(n) && isL(n));
  pick("kneeR", (n) => isKnee(n) && isR(n));
  // Leg ROOT (thigh) picks must exclude feet/knees, or e.g. a Mixamo "LeftFoot"
  // (isLeg includes "foot", isFront matches a leading "f") could be claimed as
  // legFL and wrongly flip a biped into the quadruped gait.
  const isLegRoot = (n: string) => isLeg(n) && !isFoot(n) && !isKnee(n);
  pick("legFL", (n) => isLegRoot(n) && isFront(n) && isL(n));
  pick("legFR", (n) => isLegRoot(n) && isFront(n) && isR(n));
  pick("legBL", (n) => isLegRoot(n) && isBack(n) && isL(n));
  pick("legBR", (n) => isLegRoot(n) && isBack(n) && isR(n));
  // Hand/forearm BEFORE the generic upper-arm pick so a Mixamo "LeftHand" /
  // "LeftForeArm" claims the wrist/elbow role instead of being swallowed as the
  // upper arm; armL/armR then exclude hand/forearm/shoulder to keep the upper arm.
  pick("handL", (n) => isHand(n) && isL(n));
  pick("handR", (n) => isHand(n) && isR(n));
  pick("foreArmL", (n) => isForearm(n) && isL(n));
  pick("foreArmR", (n) => isForearm(n) && isR(n));
  const isUpperArm = (n: string) => isArm(n) && !isHand(n) && !isForearm(n) && !isShoulder(n);
  pick("armL", (n) => isUpperArm(n) && isL(n));
  pick("armR", (n) => isUpperArm(n) && isR(n));
  pick("legL", (n) => isLegRoot(n) && isL(n));
  pick("legR", (n) => isLegRoot(n) && isR(n));
  return out;
}

/**
 * A small animation library for the placed skeleton. Emits idle / walk / attack
 * clips, including only tracks for roles that resolve to a joint, so a template,
 * an imported skeleton, or a partial rig all animate sensibly.
 */
function makeCreatureClips(joints: RigJoint[]): THREE.AnimationClip[] {
  const roles = resolveRoles(joints);
  const r = (role: RigRole) => roles[role];
  const quad = !!(roles.legFL || roles.legFR || roles.legBL || roles.legBR);
  const clips: THREE.AnimationClip[] = [];

  // ---- idle: gentle sway ----
  {
    const t = [0, 0.6, 1.2, 1.8, 2.4];
    const tr: THREE.KeyframeTrack[] = [];
    if (r("spine")) tr.push(rotTrack(r("spine")!, t, [[0, 0, 0], [0.05, 0, 0], [0, 0, 0], [-0.03, 0, 0], [0, 0, 0]]));
    if (r("head")) tr.push(rotTrack(r("head")!, t, [[0, 0, 0], [0.04, 0.05, 0], [0, 0, 0], [-0.04, -0.05, 0], [0, 0, 0]]));
    if (r("armL")) tr.push(rotTrack(r("armL")!, t, [[0, 0, 0.08], [0, 0, 0.16], [0, 0, 0.08], [0, 0, 0.16], [0, 0, 0.08]]));
    if (r("armR")) tr.push(rotTrack(r("armR")!, t, [[0, 0, -0.08], [0, 0, -0.16], [0, 0, -0.08], [0, 0, -0.16], [0, 0, -0.08]]));
    if (r("tail")) tr.push(rotTrack(r("tail")!, t, [[0, 0, 0], [0, 0.25, 0], [0, 0, 0], [0, -0.25, 0], [0, 0, 0]]));
    if (tr.length) clips.push(new THREE.AnimationClip("idle", 2.4, tr));
  }

  // ---- walk: limb swing ----
  {
    const t = [0, 0.25, 0.5, 0.75, 1];
    const tr: THREE.KeyframeTrack[] = [];
    const fwd: [number, number, number][] = [[0, 0, 0], [0.6, 0, 0], [0, 0, 0], [-0.6, 0, 0], [0, 0, 0]];
    const bwd: [number, number, number][] = [[0, 0, 0], [-0.6, 0, 0], [0, 0, 0], [0.6, 0, 0], [0, 0, 0]];
    if (quad) {
      // Diagonal gait: FL+BR in phase, FR+BL the opposite phase.
      if (r("legFL")) tr.push(rotTrack(r("legFL")!, t, fwd));
      if (r("legBR")) tr.push(rotTrack(r("legBR")!, t, fwd));
      if (r("legFR")) tr.push(rotTrack(r("legFR")!, t, bwd));
      if (r("legBL")) tr.push(rotTrack(r("legBL")!, t, bwd));
      if (r("head")) tr.push(rotTrack(r("head")!, t, [[0, 0, 0], [0.05, 0, 0], [0, 0, 0], [0.05, 0, 0], [0, 0, 0]]));
      if (r("tail")) tr.push(rotTrack(r("tail")!, t, [[0, 0.2, 0], [0, -0.2, 0], [0, 0.2, 0], [0, -0.2, 0], [0, 0.2, 0]]));
    } else {
      if (r("legL")) tr.push(rotTrack(r("legL")!, t, fwd));
      if (r("legR")) tr.push(rotTrack(r("legR")!, t, bwd));
      // Arms counter-swing the legs.
      if (r("armL")) tr.push(rotTrack(r("armL")!, t, bwd));
      if (r("armR")) tr.push(rotTrack(r("armR")!, t, fwd));
      if (r("spine")) tr.push(rotTrack(r("spine")!, t, [[0, 0.05, 0], [0, -0.05, 0], [0, 0.05, 0], [0, -0.05, 0], [0, 0.05, 0]]));
    }
    if (tr.length) clips.push(new THREE.AnimationClip("walk", 1, tr));
  }

  // ---- attack: lunge / strike ----
  {
    const t = [0, 0.2, 0.45, 0.7];
    const tr: THREE.KeyframeTrack[] = [];
    if (quad) {
      if (r("neck")) tr.push(rotTrack(r("neck")!, t, [[0, 0, 0], [0.4, 0, 0], [0.5, 0, 0], [0, 0, 0]]));
      if (r("head")) tr.push(rotTrack(r("head")!, t, [[0, 0, 0], [0.5, 0, 0], [0.6, 0, 0], [0, 0, 0]]));
      if (r("legFL")) tr.push(rotTrack(r("legFL")!, t, [[0, 0, 0], [-0.5, 0, 0], [0.3, 0, 0], [0, 0, 0]]));
      if (r("legFR")) tr.push(rotTrack(r("legFR")!, t, [[0, 0, 0], [-0.5, 0, 0], [0.3, 0, 0], [0, 0, 0]]));
    } else {
      if (r("armL")) tr.push(rotTrack(r("armL")!, t, [[0, 0, 0], [-1.4, 0, 0], [-1.1, 0, 0], [0, 0, 0]]));
      if (r("armR")) tr.push(rotTrack(r("armR")!, t, [[0, 0, 0], [-1.4, 0, 0], [-1.1, 0, 0], [0, 0, 0]]));
      // Elbow snap so a sword/bow held in the hand reads as a real strike.
      if (r("foreArmL")) tr.push(rotTrack(r("foreArmL")!, t, [[0, 0, 0], [-0.7, 0, 0], [-0.2, 0, 0], [0, 0, 0]]));
      if (r("foreArmR")) tr.push(rotTrack(r("foreArmR")!, t, [[0, 0, 0], [-0.7, 0, 0], [-0.2, 0, 0], [0, 0, 0]]));
      if (r("spine")) tr.push(rotTrack(r("spine")!, t, [[0, 0, 0], [0.2, 0, 0], [0.1, 0, 0], [0, 0, 0]]));
    }
    if (tr.length) clips.push(new THREE.AnimationClip("attack", 0.7, tr));
  }

  return clips;
}

/**
 * Assemble a manual-rig {@link VoxelResult} + a synthetic {@link LoadedModel}
 * (bone hierarchy + procedural clips) from placed joints. The pair plugs into
 * `buildRiggedRoot` / `buildVoxelGlb` exactly like an imported rigged model.
 */
export function assembleManualRig(
  cells: number[],
  dim: number,
  joints: RigJoint[],
): { result: VoxelResult; model: LoadedModel } {
  const voxelCount = Math.floor(cells.length / 4);
  const { root, boneNames, boneWorldBind } = buildBones(joints);
  const boneOfCell = bindCells(cells, dim, joints);

  // bind-world == editor world: world = min + (c + 0.5 - off)/scale.
  const rig: VoxelRig = {
    boneOfCell,
    boneWorldBind,
    boneNames,
    min: new THREE.Vector3(0, 0, 0),
    scale: 1,
    off: new THREE.Vector3(dim / 2, 0, dim / 2),
  };
  const result: VoxelResult = {
    dim,
    cells: cells.slice(),
    voxelCount,
    rig,
    capped: false,
  };

  const clips = makeCreatureClips(joints);
  const model: LoadedModel = {
    root,
    meshes: [],
    skinned: [],
    skeleton: null,
    clips,
    info: {
      format: "glb",
      meshCount: 0,
      triangleCount: 0,
      boneCount: joints.length,
      clips: clips.map((c) => ({ name: c.name, duration: c.duration })),
      hasTextures: false,
    },
    dispose: () => {
      /* bones carry no GPU resources */
    },
  };

  return { result, model };
}
