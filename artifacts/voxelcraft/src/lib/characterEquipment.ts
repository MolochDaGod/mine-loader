/**
 * Modular character equipment — the pure data + math half of the visual
 * equipment system. The engine (voxelEngine) consumes this to attach held
 * weapons, tier-tinted armor pieces, and cosmetics onto any rigged humanoid
 * (player avatar, remote peers, NPC foes/allies). Everything here is
 * engine/React-free so it's unit-testable headlessly.
 *
 * Untrusted input (co-op peers, shared-world relays, imported saves) flows
 * through `normalizeEquipmentSummary`, which clamps every field — a hostile
 * blob can never drive unbounded strings or non-slot keys into the renderer.
 */

import type { ArmorSlot, CosmeticSlot, InventoryItem } from "./gameTypes";

/* ------------------------------------------------------------------ */
/* Summary shape (what travels over the network + into the engine)     */
/* ------------------------------------------------------------------ */

/** Compact visual-equipment snapshot: armor slot → material tier, cosmetic
 *  slot → PROPS model key. Small and JSON-safe so it rides the same transform
 *  messages as position (P2P co-op AND the shared-world relay pass it
 *  opaquely — no server change needed). */
export interface EquipmentSummary {
  armor: Partial<Record<ArmorSlot, string>>;
  cosmetics: Partial<Record<CosmeticSlot, string>>;
}

export const ARMOR_SLOTS: ArmorSlot[] = ["helmet", "chest", "legs", "boots"];
export const COSMETIC_SLOTS: CosmeticSlot[] = ["hat", "back"];

export function emptyEquipmentSummary(): EquipmentSummary {
  return { armor: {}, cosmetics: {} };
}

/** Known material tiers (anything else clamps to "iron" for tinting). */
export const TIER_TINTS: Record<string, number> = {
  leather: 0x8a5a33,
  wood: 0x8a6b3f,
  stone: 0x9a9aa2,
  iron: 0xc8ccd4,
  gold: 0xe8c53a,
  diamond: 0x59d6d0,
};
export const DEFAULT_TIER = "iron";

export function tierTint(tier: string | undefined): number {
  return TIER_TINTS[tier ?? ""] ?? TIER_TINTS[DEFAULT_TIER];
}

const MAX_KEY_LEN = 64;

/** Clamp an untrusted blob into a safe EquipmentSummary: only known slots,
 *  short lowercase tier strings, short model-key strings. Unknown/garbage
 *  fields are dropped (never throws). */
export function normalizeEquipmentSummary(raw: unknown): EquipmentSummary {
  const out = emptyEquipmentSummary();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as { armor?: unknown; cosmetics?: unknown };
  if (r.armor && typeof r.armor === "object") {
    for (const slot of ARMOR_SLOTS) {
      const v = (r.armor as Record<string, unknown>)[slot];
      if (typeof v === "string" && v) {
        const tier = v.slice(0, 16).toLowerCase();
        out.armor[slot] = TIER_TINTS[tier] ? tier : DEFAULT_TIER;
      }
    }
  }
  if (r.cosmetics && typeof r.cosmetics === "object") {
    for (const slot of COSMETIC_SLOTS) {
      const v = (r.cosmetics as Record<string, unknown>)[slot];
      if (typeof v === "string" && v) {
        out.cosmetics[slot] = v.slice(0, MAX_KEY_LEN);
      }
    }
  }
  return out;
}

/** Build the summary from the React-side equipped-item records (armor pieces
 *  carry `tier`, cosmetics carry `model`). */
export function summarizeEquipment(
  equipment: Partial<Record<ArmorSlot, InventoryItem>> | undefined,
  cosmetics: Partial<Record<CosmeticSlot, InventoryItem>> | undefined,
): EquipmentSummary {
  const out = emptyEquipmentSummary();
  for (const slot of ARMOR_SLOTS) {
    const it = equipment?.[slot];
    if (it) out.armor[slot] = (it.tier ?? DEFAULT_TIER).toLowerCase();
  }
  for (const slot of COSMETIC_SLOTS) {
    const it = cosmetics?.[slot];
    if (it?.model) out.cosmetics[slot] = it.model;
  }
  return normalizeEquipmentSummary(out);
}

/** Stable change-detection key for (summary + held item). Reads the raw blob
 *  defensively so it can be fed unnormalized network state each frame without
 *  allocating a normalized copy first. */
export function equipmentKey(raw: unknown, held: string | null): string {
  let s = "h:" + (held ?? "");
  if (raw && typeof raw === "object") {
    const r = raw as { armor?: unknown; cosmetics?: unknown };
    const a = (r.armor ?? {}) as Record<string, unknown>;
    const c = (r.cosmetics ?? {}) as Record<string, unknown>;
    for (const slot of ARMOR_SLOTS) {
      const v = a[slot];
      if (typeof v === "string" && v) s += `|a.${slot}:${v.slice(0, 16)}`;
    }
    for (const slot of COSMETIC_SLOTS) {
      const v = c[slot];
      if (typeof v === "string" && v) s += `|c.${slot}:${v.slice(0, MAX_KEY_LEN)}`;
    }
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Dev observability                                                   */
/* ------------------------------------------------------------------ */

const lastNetEqKey = new Map<string, string>();

/** True when equipment-sync debug logging is enabled: dev builds, or any build
 *  with localStorage "voxelrealms.debug.eq" set to "1" (opt-in; NODE_ENV=
 *  production in the host env makes import.meta.env.DEV false even under the
 *  Vite dev server, so the flag is the reliable switch). */
export function eqDebugEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return globalThis.localStorage?.getItem("voxelrealms.debug.eq") === "1";
  } catch {
    return false;
  }
}

/** Dev-only: log a remote peer's held/equipment payload at the network
 *  boundary whenever it changes. Fires even when the 3D engine failed to
 *  boot (no WebGL), so headless clients can still verify gear propagation. */
export function logNetEquip(
  id: string,
  held: string | null | undefined,
  eq: unknown,
): void {
  if (!eqDebugEnabled()) return;
  const key = equipmentKey(eq, held ?? null);
  if (lastNetEqKey.get(id) === key) return;
  lastNetEqKey.set(id, key);
  const line = `[eq-net] peer ${id} held=${held ?? "none"} eq=${JSON.stringify(eq ?? null)}`;
  console.log(line);
  const w = globalThis as { __eqNetLog?: string[] };
  w.__eqNetLog = w.__eqNetLog ?? [];
  w.__eqNetLog.push(line);
  if (w.__eqNetLog.length > 50) w.__eqNetLog.shift();
}

/* ------------------------------------------------------------------ */
/* NPC weapon-by-style                                                 */
/* ------------------------------------------------------------------ */

/** Weapon model an NPC holds to telegraph its attack style. Unarmed foes
 *  (villagers, zombies) hold nothing. */
export function styleWeaponKey(
  style: "unarmed" | "sword" | "magic",
): string | null {
  if (style === "sword") return "knight_sword";
  if (style === "magic") return "runed_staff";
  return null;
}

/* ------------------------------------------------------------------ */
/* Rig attachment specs (bones, transforms)                            */
/* ------------------------------------------------------------------ */

/** Named attach points on the shared box_hero Mixamo rig. */
export type AttachPoint =
  | "handR"
  | "head"
  | "chest"
  | "legL"
  | "legR"
  | "footL"
  | "footR";

/** Bone-name candidates per attach point, checked in order. The baked
 *  box_hero.glb uses un-separated names (mixamorigRightHand); the colon and
 *  bare variants cover other Mixamo export flavors. TVS / Bip001 / generic
 *  Human_* rigs are also listed so foes/allies can hold weapons. */
export const BONE_CANDIDATES: Record<AttachPoint, string[]> = {
  handR: [
    "mixamorigRightHand",
    "mixamorig:RightHand",
    "RightHand",
    "rightHand",
    "Hand_R",
    "hand_r",
    "hand.R",
    "R_hand_container",
    "Bip001 R Hand",
    "Bip001_R_Hand",
    "Human_RightHand",
    "Right_Hand",
    "Weapon_R",
    "weapon_r",
  ],
  head: [
    "mixamorigHead",
    "mixamorig:Head",
    "Head",
    "Bip001 Head",
    "Human_Head",
  ],
  chest: [
    "mixamorigSpine2",
    "mixamorig:Spine2",
    "Spine2",
    "mixamorigSpine1",
    "Bip001 Spine2",
    "Human_Spine2",
    "Chest",
  ],
  legL: ["mixamorigLeftUpLeg", "mixamorig:LeftUpLeg", "LeftUpLeg", "Bip001 L Thigh"],
  legR: ["mixamorigRightUpLeg", "mixamorig:RightUpLeg", "RightUpLeg", "Bip001 R Thigh"],
  footL: ["mixamorigLeftFoot", "mixamorig:LeftFoot", "LeftFoot", "Bip001 L Foot"],
  footR: ["mixamorigRightFoot", "mixamorig:RightFoot", "RightFoot", "Bip001 R Foot"],
};

/** Right-arm chain for two-bone IK (shoulder → elbow → hand). */
export const ARM_CHAIN_CANDIDATES = {
  upper: [
    "mixamorigRightArm",
    "mixamorig:RightArm",
    "RightArm",
    "mixamorigRightUpperArm",
  ],
  mid: [
    "mixamorigRightForeArm",
    "mixamorig:RightForeArm",
    "RightForeArm",
    "mixamorigRightLowerArm",
  ],
  end: ["mixamorigRightHand", "mixamorig:RightHand", "RightHand"],
} as const;

/** Minimal Object3D shape needed for bone lookup (keeps this module free of a
 *  hard three.js dependency so tests stay headless). */
export interface BoneLike {
  name: string;
  children: BoneLike[];
}

/** Fuzzy right-hand match for rigs that use non-catalog bone spellings
 *  (e.g. `HandRight`, `righthand_jnt`, `mixamorig_RightHand`). */
function looksLikeRightHand(name: string): boolean {
  const n = name.replace(/[:\s._-]+/g, "").toLowerCase();
  if (!n) return false;
  if (n.includes("left") || n.includes("lhand") || n === "handl") return false;
  return (
    n === "righthand" ||
    n === "handr" ||
    n.endsWith("righthand") ||
    n.includes("rhand") ||
    n.includes("handright") ||
    (n.includes("weapon") && n.includes("r") && !n.includes("l"))
  );
}

/** Depth-first search for the first bone matching an attach point's candidate
 *  list. For `handR`, also accepts fuzzy right-hand names. Returns null when
 *  the rig has no such bone (e.g. static FBX — caller may root-fallback). */
export function findBone<T extends BoneLike>(
  root: T,
  point: AttachPoint,
): T | null {
  const names = new Set(BONE_CANDIDATES[point]);
  const stack: T[] = [root];
  let fuzzy: T | null = null;
  while (stack.length) {
    const n = stack.pop()!;
    if (names.has(n.name)) return n;
    if (point === "handR" && !fuzzy && looksLikeRightHand(n.name)) fuzzy = n;
    for (const c of n.children) stack.push(c as T);
  }
  return fuzzy;
}

/** One procedural armor box: attach point + size/offset in character-local
 *  world units (the engine rescales into bone space at attach time, so boss
 *  scale-ups enlarge armor with the body). Offsets/sizes are reasoned from the
 *  2.4-unit-tall box_hero proportions — tweak here, not at call sites. */
export interface ArmorPieceSpec {
  point: AttachPoint;
  /** box size [w, h, d] in character-local units */
  size: [number, number, number];
  /** offset from the bone origin [x, y, z] (bone-local axes, +Y toward child) */
  offset: [number, number, number];
}

export const ARMOR_PIECES: Record<ArmorSlot, ArmorPieceSpec[]> = {
  helmet: [{ point: "head", size: [0.5, 0.42, 0.5], offset: [0, 0.24, 0] }],
  chest: [{ point: "chest", size: [0.58, 0.52, 0.42], offset: [0, 0.12, 0] }],
  legs: [
    { point: "legL", size: [0.24, 0.52, 0.28], offset: [0, 0.26, 0] },
    { point: "legR", size: [0.24, 0.52, 0.28], offset: [0, 0.26, 0] },
  ],
  boots: [
    { point: "footL", size: [0.24, 0.18, 0.4], offset: [0, 0.05, 0.06] },
    { point: "footR", size: [0.24, 0.18, 0.4], offset: [0, 0.05, 0.06] },
  ],
};

/** Where a cosmetic model hangs off the rig. `scale` is the model's target
 *  world height in character-local units (the engine's instantiate() already
 *  normalizes each PROPS model to its catalog targetHeight, so this is a
 *  multiplier on that). */
export interface CosmeticAttachSpec {
  point: AttachPoint;
  offset: [number, number, number];
  /** extra uniform scale on top of the catalog-normalized instance */
  scale: number;
  /** rotation in degrees [x, y, z], applied bone-local */
  rotDeg: [number, number, number];
}

export const COSMETIC_ATTACH: Record<CosmeticSlot, CosmeticAttachSpec> = {
  // hat sits on top of the head bone (which starts at the neck)
  hat: { point: "head", offset: [0, 0.46, 0], scale: 0.55, rotDeg: [0, 0, 0] },
  // cape hangs from the upper spine, behind the torso; the instance's origin
  // is at the model BASE, so drop it far enough that the top lands at the
  // shoulders and the cloth hangs DOWN the back
  back: { point: "chest", offset: [0, -0.75, 0.26], scale: 0.9, rotDeg: [0, 180, 0] },
};

/** Per-model tweaks layered over the slot default — fitted headgear sits
 *  lower than perched hats, the crown rests on the brow, etc. Same
 *  REASONED-NOT-VISUALLY-VERIFIED caveat as HAND_GRIP: tune here only. */
export const COSMETIC_MODEL_ATTACH: Record<
  string,
  Partial<CosmeticAttachSpec>
> = {
  // open ring resting on the brow, not floating above the head
  crown: { offset: [0, 0.3, 0] },
  // fitted helmet wraps the skull — sits a touch lower
  miner_helmet: { offset: [0, 0.32, 0] },
  // flat wide brim rests right at the crown of the head
  straw_hat: { offset: [0, 0.42, 0] },
  // tall toque perched high
  chef_hat: { offset: [0, 0.42, 0] },
  // floppy point — perched like the pirate hat
  santa_hat: { offset: [0, 0.4, 0] },
  // gag item jammed straight down over the head
  traffic_cone: { offset: [0, 0.34, 0] },
};

/** Final attach spec for a cosmetic model in a slot: slot default merged with
 *  any per-model override. */
export function resolveCosmeticAttach(
  slot: CosmeticSlot,
  modelKey: string,
): CosmeticAttachSpec {
  const base = COSMETIC_ATTACH[slot];
  const over = COSMETIC_MODEL_ATTACH[modelKey];
  return over ? { ...base, ...over } : base;
}

/** Grip transform for a weapon model attached to an NPC/avatar right hand.
 *  Weapon models are normalized vertical with the grip at their origin; the
 *  Mixamo hand bone's +Y runs from wrist toward fingers. */
export const HAND_GRIP = {
  // negative Y = choke the grip up the shaft (weapon origin is at its BASE,
  // so without it the whole length hangs below the fist and long weapons
  // pierce the ground in a relaxed idle)
  offset: [0, -0.25, 0.02] as [number, number, number],
  // blade extends along the bone's +Y (wrist -> fingers): hangs down in a
  // relaxed idle, points forward when attack anims raise the hand; the small
  // X tilt angles the blade slightly outward so it clears the leg
  rotDeg: [-15, 0, 0] as [number, number, number],
  /** uniform scale on the catalog-normalized weapon instance */
  scale: 0.7,
};

export type HandGripSpec = {
  offset: [number, number, number];
  rotDeg: [number, number, number];
  scale: number;
};

/**
 * Per-weapon hand grip tweaks.
 *
 * MagicaVoxel OBJ arsenal (`rpg_weapons/`) is uprighted at *load* time in
 * modelLibrary (180° X flip when long axis is Y) so defaults match pixel tools.
 * Overrides here are for scale/choke and for packs that still lie on Z.
 */
export const WEAPON_HAND_GRIP: Record<string, Partial<HandGripSpec>> = {
  knight_sword: { offset: [0, -0.18, 0.03], scale: 0.55 },
  saber: { offset: [0, -0.16, 0.03], scale: 0.55 },
  scimitar: { offset: [0, -0.16, 0.03], scale: 0.55 },
  falchion: { offset: [0, -0.16, 0.03], scale: 0.55 },
  flail: { offset: [0, -0.14, 0.03], scale: 0.5 },
  war_maul: { offset: [0, -0.14, 0.03], scale: 0.48 },
  // 2H / greatsword — slightly smaller so end frames don't bury the blade
  greatsword: { offset: [0, -0.2, 0.02], scale: 0.42, rotDeg: [0, 0, 0] },
  great_sword: { offset: [0, -0.2, 0.02], scale: 0.42 },
  two_handed_sword: { offset: [0, -0.2, 0.02], scale: 0.42 },
  claymore: { offset: [0, -0.2, 0.02], scale: 0.42 },
  battle_axe: { rotDeg: [-15, 10, 0], offset: [0, -0.16, 0.03], scale: 0.5 },
  rondel_dagger: { offset: [0, -0.12, 0.03], scale: 0.65 },
  longbow: { rotDeg: [0, 0, 0], offset: [0, -0.1, 0.05], scale: 0.45 },
  runed_staff: { offset: [0, -0.2, 0.02], scale: 0.5 },
  // premium meshopt GLBs — often export along +Z; pitch upright into hand
  mc_sword: { rotDeg: [90, 0, 0], offset: [0, -0.12, 0.04], scale: 0.55 },
  mc_scythe: { rotDeg: [90, 0, 0], offset: [0, -0.14, 0.04], scale: 0.48 },
  mc_spear: { rotDeg: [90, 0, 0], offset: [0, -0.18, 0.04], scale: 0.45 },
  mc_iron_spear: { rotDeg: [90, 0, 0], offset: [0, -0.18, 0.04], scale: 0.45 },
  mc_mace: { rotDeg: [90, 0, 0], offset: [0, -0.12, 0.04], scale: 0.55 },
  sawed_shotgun: { rotDeg: [0, 90, 0], offset: [0, -0.08, 0.06], scale: 0.7 },
};

/**
 * Extra hand sockets for tools / props (propOrganization SSOT).
 * Keep lightweight so we don't pull the monorepo package into every client path.
 */
const PROP_HAND_SOCKETS: Record<string, Partial<HandGripSpec>> = {
  torch: { offset: [0, -0.1, 0.04], scale: 0.7 },
  pickaxe: { offset: [0, -0.14, 0.03], rotDeg: [-10, 0, 0], scale: 0.55 },
  axe: { offset: [0, -0.14, 0.03], rotDeg: [-10, 10, 0], scale: 0.55 },
  hammer: { offset: [0, -0.12, 0.03], scale: 0.55 },
  fishing_rod: { offset: [0, -0.16, 0.04], rotDeg: [20, 0, 0], scale: 0.5 },
};

/** Merge default HAND_GRIP with any per-weapon / prop-org override. */
export function resolveHandGrip(modelKey: string | null | undefined): HandGripSpec {
  const over = modelKey
    ? WEAPON_HAND_GRIP[modelKey] ?? PROP_HAND_SOCKETS[modelKey]
    : undefined;
  if (!over) {
    return {
      offset: [...HAND_GRIP.offset] as [number, number, number],
      rotDeg: [...HAND_GRIP.rotDeg] as [number, number, number],
      scale: HAND_GRIP.scale,
    };
  }
  return {
    offset: (over.offset ?? HAND_GRIP.offset) as [number, number, number],
    rotDeg: (over.rotDeg ?? HAND_GRIP.rotDeg) as [number, number, number],
    scale: over.scale ?? HAND_GRIP.scale,
  };
}
