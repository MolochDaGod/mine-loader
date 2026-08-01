import * as THREE from "three";

// ---------------------------------------------------------------------------
// rigMap.ts — the ONE humanoid bone-role resolver for the whole engine.
// ---------------------------------------------------------------------------
// Every rig family we ship uses different bone names for the same anatomy:
//   Mixamo  : "mixamorig:LeftUpLeg" (GLTFLoader strips the colon)
//   Meshy   : "LeftArm", "Spine2", …
//   Manual  : "armL", "handR", "foreArmL" (creatureRig template)
// This module maps any rig onto a canonical set of HUMANOID roles by tolerant
// name matching, so retargeting, weapon attach, and hit-proxies can all speak
// roles instead of rig-specific names. Pure THREE + strings; never imports
// Engine.ts.
// ---------------------------------------------------------------------------

export type HumanBoneRole =
  | "hips" | "spine" | "chest" | "neck" | "head"
  | "shoulderL" | "shoulderR"
  | "armL" | "armR" | "foreArmL" | "foreArmR" | "handL" | "handR"
  | "legL" | "legR" | "kneeL" | "kneeR" | "footL" | "footR";

export type RigMap = Partial<Record<HumanBoneRole, string>>;

/** Roles that must resolve for a rig to count as a retargetable humanoid. */
const CORE_ROLES: HumanBoneRole[] = ["hips", "armL", "armR", "legL", "legR"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Side detection on a NORMALIZED name (no separators left). Mixamo/Meshy use
// "left"/"right"; manual rigs suffix a single l/r ("armL" → "arml").
const isL = (n: string) => n.includes("left") || /l$/.test(n);
const isR = (n: string) => n.includes("right") || /r$/.test(n);

const isHand = (n: string) => /hand|wrist|fist|palm/.test(n);
const isForearm = (n: string) => /forearm|lowerarm|elbow/.test(n);
const isShoulder = (n: string) => /shoulder|clavicle|collar/.test(n);
const isArm = (n: string) => /arm/.test(n) && !isHand(n);
const isFoot = (n: string) => /foot|ankle|toe/.test(n);
const isKnee = (n: string) => /knee|shin|calf|(?:^|g)leg$|lowerleg/.test(n) || /leg\d/.test(n);
const isUpLeg = (n: string) => /upleg|upperleg|thigh|hip(?!s)/.test(n);
const isLeg = (n: string) => /leg|thigh/.test(n);

/**
 * Resolve the humanoid role → bone NAME map for a rig. Collects every named
 * node under `root` (bones and plain nodes — donor rigs are sometimes
 * node-hierarchies) and claims each at most once, most-specific roles first.
 * Returns names as they appear in the scene graph (usable in track names).
 */
export function resolveRigMap(root: THREE.Object3D): RigMap {
  const nodes: { name: string; n: string; depth: number }[] = [];
  const walk = (o: THREE.Object3D, depth: number) => {
    if (o.name) nodes.push({ name: o.name, n: norm(o.name), depth });
    for (const c of o.children) walk(c, depth + 1);
  };
  walk(root, 0);

  const out: RigMap = {};
  const claimed = new Set<string>();
  const pick = (role: HumanBoneRole, pred: (n: string) => boolean) => {
    if (out[role]) return;
    // Prefer the shallowest match — e.g. "Spine" over "Spine2's" children.
    const hit = nodes
      .filter((j) => !claimed.has(j.name) && pred(j.n))
      .sort((a, b) => a.depth - b.depth)[0];
    if (hit) {
      out[role] = hit.name;
      claimed.add(hit.name);
    }
  };

  pick("hips", (n) => /hips|pelvis/.test(n) || n === "root" || n.endsWith("hip"));
  pick("head", (n) => /head|skull/.test(n) && !/headtop|headend/.test(n));
  pick("neck", (n) => /neck/.test(n));
  // Chest = the LAST spine link (Spine2 / chest / upperchest), spine = first.
  pick("chest", (n) => /chest|spine2|spine02|upperspine/.test(n));
  pick("spine", (n) => /spine|torso|body(?!.)/.test(n));

  pick("handL", (n) => isHand(n) && isL(n));
  pick("handR", (n) => isHand(n) && isR(n));
  pick("foreArmL", (n) => isForearm(n) && isL(n));
  pick("foreArmR", (n) => isForearm(n) && isR(n));
  pick("shoulderL", (n) => isShoulder(n) && isL(n));
  pick("shoulderR", (n) => isShoulder(n) && isR(n));
  pick("armL", (n) => isArm(n) && !isForearm(n) && !isShoulder(n) && isL(n));
  pick("armR", (n) => isArm(n) && !isForearm(n) && !isShoulder(n) && isR(n));

  pick("footL", (n) => isFoot(n) && isL(n) && !/end|top/.test(n));
  pick("footR", (n) => isFoot(n) && isR(n) && !/end|top/.test(n));
  // Explicit knee names first (manual rigs: "kneeL" contains no "leg" at all),
  // then the thigh (Mixamo "LeftUpLeg" / anything named thigh), then the
  // manual-template thigh ("legL"), and finally the leftover lower-leg link
  // (Mixamo's confusingly-named "LeftLeg") lands on the knee role.
  pick("kneeL", (n) => /knee|shin|calf|lowerleg/.test(n) && isL(n));
  pick("kneeR", (n) => /knee|shin|calf|lowerleg/.test(n) && isR(n));
  pick("legL", (n) => isUpLeg(n) && isL(n));
  pick("legR", (n) => isUpLeg(n) && isR(n));
  pick("legL", (n) => isLeg(n) && !isFoot(n) && isL(n));
  pick("legR", (n) => isLeg(n) && !isFoot(n) && isR(n));
  pick("kneeL", (n) => isLeg(n) && !isFoot(n) && isL(n));
  pick("kneeR", (n) => isLeg(n) && !isFoot(n) && isR(n));

  return out;
}

/** True when the map covers enough of a biped to retarget onto. */
export function isHumanoidRig(map: RigMap): boolean {
  return CORE_ROLES.every((r) => map[r] !== undefined);
}
