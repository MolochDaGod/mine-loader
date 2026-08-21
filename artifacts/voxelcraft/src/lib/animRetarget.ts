/**
 * Animation library retargeting ΓÇö shared skeleton + clip aliases for
 * explorer, box_hero, and Grudge modular characters (Bip001 / Mixamo).
 *
 * Best practices:
 * 1. One canonical locomotion clip set (Idle/Walk/Run/Jump/ΓÇª)
 * 2. Resolve clips through ordered aliases so any baked pack still plays
 * 3. Prefer shared Mixamo / Bip001 bind pose height (~2.4m) before retarget
 * 4. Attach weapons via bone candidates, never hard-coded single names
 * 5. One-shots (Attack/Hit/Death) overlay locomotion; never replace mixer
 */
import * as THREE from "three";

/** Canonical clip ids every player/AI humanoid should answer. */
export const CANON_LOCO = [
  "Idle",
  "Walk",
  "WalkBack",
  "Run",
  "StrafeLeft",
  "StrafeRight",
  "Jump",
  "Dodge",
  "Swim",
  "Climb",
] as const;

export const CANON_COMBAT = [
  "Punch",
  "Kick",
  "Headbutt",
  "Hit",
  "Death",
  "SwordIdle",
  "SwordRun",
  "SwordAttack",
  "SwordBlock",
  "GreatSword",
  "MagicCast",
  "MagicArea",
  "RifleIdle",
  "RifleRun",
  "BowAim",
  "BowDraw",
] as const;

/**
 * Alias map: requested clip ΓåÆ candidates (first match wins).
 * Covers Mixamo box_hero, explorer packs, and grudge6 Bip001 exports.
 */
export const CLIP_ALIASES: Record<string, string[]> = {
  Idle: [
    "Idle",
    "idle",
    "Idle_Loop",
    "Bip001_Idle",
    "Stand",
    "sword_shield_idle",
    "SS_Idle",
    "CombatIdle",
    "walk-fwd",
  ],
  Walk: [
    "Walk",
    "walk",
    "walk-fwd",
    "Walk_Fwd",
    "Bip001_Walk",
    "Locomotion",
    "sword_shield_walk",
    "SS_Walk",
  ],
  WalkBack: ["WalkBack", "Walk_Bwd", "walk_back", "BackWalk"],
  Run: [
    "Run",
    "run",
    "Sprint",
    "run-fwd",
    "Run_Fwd",
    "Bip001_Run",
    "sword_shield_run",
    "SS_Run",
  ],
  StrafeLeft: ["StrafeLeft", "Strafe_L", "WalkLeft"],
  StrafeRight: ["StrafeRight", "Strafe_R", "WalkRight"],
  Jump: ["Jump", "jump", "Jump_Start", "Bip001_Jump"],
  Dodge: ["Dodge", "Roll", "Evade", "dodge", "dodge-fwd", "dodge-back", "sword_shield_dodge"],
  Swim: ["Swim", "swim", "Swim_Fwd", "Tread"],
  Climb: ["Climb", "climb", "Ladder", "Climb_Up"],
  Punch: ["Punch", "Attack", "Unarmed_Attack", "Jab", "unarmed_attack"],
  Kick: ["Kick", "kick"],
  Hit: ["Hit", "HitReact", "Damage", "Hurt", "flinch", "GetHit"],
  Death: ["Death", "Die", "Dead", "death", "Die01"],
  SwordIdle: [
    "SwordIdle",
    "CombatIdle",
    "Idle_Sword",
    "WeaponIdle",
    "sword_shield_idle",
    "SS_Idle",
  ],
  SwordRun: [
    "SwordRun",
    "Run_Sword",
    "CombatRun",
    "Run",
    "sword_shield_run",
    "SS_Run",
  ],
  SwordAttack: [
    "SwordAttack",
    "Attack_Sword",
    "Slash",
    "MeleeAttack",
    "sword_shield_attack",
    "Sword_And_Shield_Attack",
    "SS_Attack",
    "Attack01",
    "Attack1",
  ],
  SwordBlock: ["SwordBlock", "Block", "Guard", "Parry", "sword_shield_block"],
  GreatSword: [
    "GreatSword",
    "HeavyAttack",
    "2H_Attack",
    "Overhead",
    "2h_melee_attack",
    "Attack_Heavy",
    "GreatSwordSlash",
    "TwoHandAttack",
    "2H_Sword_Attack",
  ],
  Headbutt: ["Headbutt", "HeadButt", "Head_Butt", "HeadBash", "HeadAttack"],
  MagicCast: [
    "MagicCast",
    "Cast",
    "Spell_Cast",
    "Channel",
    "magic_cast",
    "CastSpell",
  ],
  MagicArea: ["MagicArea", "AOE", "Spell_AOE", "AreaCast", "magic_aoe"],
  RifleIdle: ["RifleIdle", "GunIdle", "AimIdle", "Idle_Rifle", "rifle_idle"],
  RifleRun: ["RifleRun", "GunRun", "Run_Rifle", "Run", "rifle_run"],
  BowAim: ["BowAim", "Aim", "BowIdle", "longbow_aim", "Aiming"],
  BowDraw: [
    "BowDraw",
    "Draw",
    "Shoot",
    "BowAttack",
    "Fire",
    "longbow_shoot",
    "Bow_Attack",
  ],
  Axe: ["Axe", "Chop", "Harvest", "SwordAttack", "GreatSword", "Attack"],
  Chop: ["Chop", "Axe", "SwordAttack", "Attack"],
  Pickaxe: ["Pickaxe", "Mine", "Harvest", "SwordAttack", "Attack"],
  Mine: ["Mine", "Pickaxe", "Harvest", "Attack"],
  Hoe: ["Hoe", "Harvest", "Gather", "Axe", "Attack"],
  Harvest: ["Harvest", "Hoe", "Gather", "Axe", "Chop", "Attack"],
  Gather: ["Gather", "Harvest", "Hoe", "Pickup", "Attack"],
};

/** Mixamo + Bip001 + generic bone aliases for retarget / attach. */
export const SKELETON_BONE_ALIASES: Record<string, string[]> = {
  hips: ["mixamorigHips", "mixamorig:Hips", "Hips", "Bip001", "Bip001 Pelvis", "pelvis"],
  spine: ["mixamorigSpine", "mixamorig:Spine", "Spine", "Bip001 Spine", "spine"],
  chest: [
    "mixamorigSpine2",
    "mixamorig:Spine2",
    "Spine2",
    "Bip001 Spine2",
    "chest",
  ],
  head: ["mixamorigHead", "mixamorig:Head", "Head", "Bip001 Head", "head"],
  handR: [
    "mixamorigRightHand",
    "mixamorig:RightHand",
    "RightHand",
    "Bip001 R Hand",
    "hand_r",
    "R_Hand",
  ],
  handL: [
    "mixamorigLeftHand",
    "mixamorig:LeftHand",
    "LeftHand",
    "Bip001 L Hand",
    "hand_l",
    "L_Hand",
  ],
  footL: [
    "mixamorigLeftFoot",
    "mixamorig:LeftFoot",
    "LeftFoot",
    "Bip001 L Foot",
    "foot_l",
  ],
  footR: [
    "mixamorigRightFoot",
    "mixamorig:RightFoot",
    "RightFoot",
    "Bip001 R Foot",
    "foot_r",
  ],
};

/** Ordered clip candidates for a logical name. */
export function clipCandidates(name: string | string[]): string[] {
  if (Array.isArray(name)) {
    const out: string[] = [];
    for (const n of name) out.push(...clipCandidates(n));
    return out;
  }
  const aliases = CLIP_ALIASES[name];
  if (aliases) return [...aliases];
  return [name];
}

/**
 * Pick the first available action name from a mixer action map.
 * Use for both explorer and grudge characters without forking anim graphs.
 */
export function resolveClipName(
  available: Record<string, unknown> | Set<string> | string[],
  wanted: string | string[],
): string | null {
  const has = (n: string) => {
    if (Array.isArray(available)) return available.includes(n);
    if (available instanceof Set) return available.has(n);
    return available[n] != null;
  };
  for (const c of clipCandidates(wanted)) {
    if (has(c)) return c;
  }
  return null;
}

/**
 * Rebind Mixamo clip tracks to the names actually on `root`.
 * FBXLoader often authors tracks as `mixamorigHips` while the bone graph
 * is `mixamorig:Hips` (or the reverse). PropertyBinding is exact-name only.
 */
export function rematchClipTracks(
  clip: THREE.AnimationClip,
  root: THREE.Object3D,
): THREE.AnimationClip {
  const byLower = new Map<string, string>();
  const add = (name: string) => {
    if (!name) return;
    const lower = name.toLowerCase();
    if (!byLower.has(lower)) byLower.set(lower, name);
    const noColon = name.replace(/mixamorig:/i, "mixamorig");
    const withColon = name.replace(/mixamorig(?!:)/i, "mixamorig:");
    if (noColon !== name && !byLower.has(noColon.toLowerCase())) {
      byLower.set(noColon.toLowerCase(), name);
    }
    if (withColon !== name && !byLower.has(withColon.toLowerCase())) {
      byLower.set(withColon.toLowerCase(), name);
    }
  };
  root.traverse((o) => {
    add(o.name);
    const sk = (o as THREE.SkinnedMesh).skeleton;
    if (sk?.bones) for (const b of sk.bones) add(b.name);
  });

  const out = clip.clone();
  for (const track of out.tracks) {
    const dot = track.name.lastIndexOf(".");
    if (dot <= 0) continue;
    const node = track.name.slice(0, dot);
    const prop = track.name.slice(dot);
    if (root.getObjectByName(node)) continue;
    const hit =
      byLower.get(node.toLowerCase()) ||
      byLower.get(node.replace(/:/g, "").toLowerCase());
    if (hit && hit !== node) track.name = `${hit}${prop}`;
  }
  return out;
}

/** Target bind height for humanoids (player + AI). */
export const HUMANOID_TARGET_HEIGHT = 2.4;

/**
 * Scale root so its world AABB height matches target (retarget prep).
 * Returns the scale multiplier applied (1 if no geometry).
 */
export function normalizeHumanoidHeight(
  getHeight: () => number,
  target = HUMANOID_TARGET_HEIGHT,
): number {
  const h = getHeight();
  if (!Number.isFinite(h) || h < 0.05) return 1;
  return target / h;
}
