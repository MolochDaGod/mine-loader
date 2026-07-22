/**
 * Locomotion class SSOT — who uses feet-on-terrain vs flight.
 *
 * BIPED (players, humanoid NPCs/foes/allies, grudge6, voxel avatars):
 *   - Shared anim pack names (Idle/Walk/SwordAttack/…)
 *   - Strip hip root-motion, ground feet local Y=0, holder Y = terrain feet
 *   - Bake weapon skills + AI role onto this skeleton family
 *
 * GROUND ANIMALS / MOUNTS (horse, wolf, pig…):
 *   - Own skeleton + embedded clips — do NOT biped-strip or Mixamo retarget
 *   - Still stand on terrain (belly/feet surface snap)
 *
 * FLYERS (dragons, birds, flying mounts, god-aspect bosses):
 *   - Own skeleton / stand-in mesh
 *   - Hold altitude band above terrain; bob/orbit; bank toward velocity
 *   - NEVER placeFeetOnTerrain (that is biped/ground-animal only)
 */

export type LocomotionClass = "biped" | "ground_animal" | "flyer";

/** Catalog keys / name tokens that fly (own skeleton, altitude band). */
const FLYER_KEYS = new Set([
  "owl",
  "wizard_owl",
  "mini_dragon",
  "mini_dragon_vox",
  "ender_dragon",
  "ender_dragon_vox",
  "dragonkin",
  "javion_dragonkin",
  "phoenix",
  "eagle",
  "hawk",
  "raven",
  "bat",
  "griffin",
  "gryphon",
  "wyvern",
  "pegasus",
  "hippogriff",
]);

const FLYER_NAME_HINTS = [
  "dragon",
  "wyvern",
  "bird",
  "owl",
  "eagle",
  "hawk",
  "raven",
  "phoenix",
  "griffin",
  "gryphon",
  "pegasus",
  "fly",
  "wing",
  "namma", // leviathan may skim — still altitude-based
  "usurper",
  "molochy",
  "terror_bringer",
  "soul_eater",
  "nightmare",
];

/** Default cruise height above terrain (metres). */
export const FLYER_CRUISE_ALT: Record<string, number> = {
  owl: 4,
  wizard_owl: 5,
  mini_dragon: 6,
  mini_dragon_vox: 6,
  ender_dragon: 14,
  ender_dragon_vox: 14,
  dragonkin: 8,
  javion_dragonkin: 8,
  default: 5,
};

/** God-aspect kits use kit.flightAlt; these are wildlife defaults. */
export function flyerCruiseAlt(key: string): number {
  const k = key.toLowerCase();
  if (FLYER_CRUISE_ALT[k] != null) return FLYER_CRUISE_ALT[k];
  for (const [id, alt] of Object.entries(FLYER_CRUISE_ALT)) {
    if (id !== "default" && k.includes(id)) return alt;
  }
  return FLYER_CRUISE_ALT.default;
}

export function isFlyerKey(key: string | undefined | null): boolean {
  if (!key) return false;
  const k = key.toLowerCase().replace(/[\s-]+/g, "_");
  if (FLYER_KEYS.has(k)) return true;
  return FLYER_NAME_HINTS.some((h) => k.includes(h));
}

/**
 * Resolve locomotion class for a catalog kind + key.
 * - animal kind → flyer or ground_animal
 * - character kind → flyer if dragon/etc keys, else biped
 * - prop/tool → treated as non-animated (caller ignores)
 */
export function locomotionClassFor(
  kind: string | undefined,
  key: string | undefined,
): LocomotionClass {
  const k = (key || "").toLowerCase();
  if (isFlyerKey(k)) return "flyer";
  if (kind === "animal") return "ground_animal";
  // creatures folder wrongly tagged as character in catalog — dragon keys caught above
  if (kind === "character") return "biped";
  return "ground_animal";
}

/** Biped pipeline: weapon skills, shared clips, feet on terrain. */
export function isBipedLocomotion(cls: LocomotionClass): boolean {
  return cls === "biped";
}

/** May apply placeFeetOnTerrain (biped + ground animals). */
export function usesFeetOnTerrain(cls: LocomotionClass): boolean {
  return cls === "biped" || cls === "ground_animal";
}

/** Flying best practices: altitude, not feet. */
export function usesFlight(cls: LocomotionClass): boolean {
  return cls === "flyer";
}

/**
 * Compute flyer world Y: terrain + cruise + optional bob.
 * baseY is roost/home terrain feet (surface+1 or spawn Y without altitude).
 */
export function flyerWorldY(
  terrainFeetY: number,
  key: string,
  phaseT: number,
  opts?: { cruiseAlt?: number; bobAmp?: number; bobHz?: number },
): number {
  const alt = opts?.cruiseAlt ?? flyerCruiseAlt(key);
  const amp = opts?.bobAmp ?? 0.35;
  const hz = opts?.bobHz ?? 0.8;
  return terrainFeetY + alt + Math.sin(phaseT * hz) * amp;
}

/** Bank angle from horizontal velocity (visual only). */
export function flyerBankFromVelocity(
  vx: number,
  vz: number,
  yaw: number,
  maxBank = 0.35,
): number {
  const speed = Math.hypot(vx, vz);
  if (speed < 0.05) return 0;
  // Lateral relative to facing
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cross = fx * vz - fz * vx; // left/right
  return Math.max(-maxBank, Math.min(maxBank, (cross / speed) * maxBank));
}
