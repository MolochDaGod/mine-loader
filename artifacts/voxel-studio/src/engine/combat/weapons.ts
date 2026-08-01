import { ARSENAL_SPEC, type WeaponSpec } from "@workspace/arsenal";
import type { EffectTrigger } from "@workspace/items";
import type { WeaponDef } from "./CombatSystem";
import { EQUIP_MODELS, type EquipModelName } from "../assets/modelCatalog";
import type { AttachTransform } from "../animation/AnimationSystem";

// ---------------------------------------------------------------------------
// Weapon arsenal — assembled from the shared, framework-free `@workspace/arsenal`
// catalog (the SINGLE SOURCE OF TRUTH for stats / effect colors / melee combo
// profiles, also served by the api-server `GET /api/arsenal` endpoint) plus the
// render-only hand attach transforms layered on below. Splitting it this way
// means the gameplay/catalog numbers can never drift from what the API reports,
// while the THREE-flavored grip transforms stay where they're used (the engine).
//
// Feel — "shoot exactly where you aim" (the explicit user requirement):
//   - EVERY single-projectile weapon is PINPOINT: zero spread hip-firing,
//     moving, or aiming — the bullet always lands on the crosshair.
//   - Recoil is a tiny, fast-recovering nudge for feedback only.
//   - ADS (right mouse) zooms only a LITTLE below the ~72° base FOV.
//   - The shotgun is the ONE exception: it keeps a real pellet cone.
//   - Melee weapons (those with a `melee` profile) are swung in a timed arc by
//     the MeleeSystem (no hitscan); their `attach` re-grips the model for a
//     melee hold.
// ---------------------------------------------------------------------------

/** Per-weapon hand grip transforms (render-only; keyed by weapon name). Melee
 *  weapons are held very differently from guns — longer reach down the blade.
 *
 *  Orientation is derived from a HEADLESS pose audit (scripts/src/
 *  audit-weapon-pose.mjs samples the actual hold clips — rifle_idle,
 *  pistol_pistol_idle, pirate idle/attack — and reports where each hand-bone
 *  axis points in character space; headless WebGL can't screenshot the scene):
 *    bone +Y = along the fingers (points FORWARD in every hold pose)
 *    bone +X = along the thumb   (points UP in every hold pose)
 *    bone +Z = out of the palm   (points LEFT/inward)
 *  All melee GLBs model the blade along +Y, so euler z=-90° maps blade → thumb:
 *  held upright at rest, sweeping forward mid-swing. `grip` re-anchors the hand
 *  a fraction up the haft (several packs bake the GLB origin far OUTSIDE the
 *  mesh, which otherwise floats the weapon voxels away from the hand). */
const MELEE_EULER = { x: 0, y: 0, z: -Math.PI / 2 };
const ATTACH: Record<string, AttachTransform> = {
  Greatsword: { pos: { x: 0, y: 0.0, z: 0.1 }, euler: MELEE_EULER, fitWorldSize: 1.7, grip: 0.12 },
  Battleaxe: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.3, grip: 0.15 },
  Warmace: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.2, grip: 0.15 },
  Club: { pos: { x: 0, y: 0, z: 0.06 }, euler: MELEE_EULER, fitWorldSize: 1.0, grip: 0.15 },
  Dagger: { pos: { x: 0, y: 0, z: 0.05 }, euler: MELEE_EULER, fitWorldSize: 0.7, grip: 0.18 },
  Spear: { pos: { x: 0, y: 0, z: 0.12 }, euler: MELEE_EULER, fitWorldSize: 2.0, grip: 0.3 },
  Shield: { pos: { x: 0, y: 0, z: 0.06 }, euler: { x: 0, y: Math.PI / 2, z: 0 }, fitWorldSize: 1.0, grip: 0.5 },
  // Voxel RPG pack (smithy display weapons). Same melee grip convention.
  Torch: { pos: { x: 0, y: 0, z: 0.05 }, euler: MELEE_EULER, fitWorldSize: 0.9, grip: 0.15 },
  "Gem Staff": { pos: { x: 0, y: 0, z: 0.12 }, euler: MELEE_EULER, fitWorldSize: 1.8, grip: 0.35 },
  Staff: { pos: { x: 0, y: 0, z: 0.12 }, euler: MELEE_EULER, fitWorldSize: 1.7, grip: 0.35 },
  "Shepherd's Crook": { pos: { x: 0, y: 0, z: 0.12 }, euler: MELEE_EULER, fitWorldSize: 1.6, grip: 0.35 },
  Baton: { pos: { x: 0, y: 0, z: 0.06 }, euler: MELEE_EULER, fitWorldSize: 0.9, grip: 0.15 },
  Bow: { pos: { x: 0, y: 0, z: 0.05 }, euler: MELEE_EULER, fitWorldSize: 1.3, grip: 0.5 },
  Mallet: { pos: { x: 0, y: 0, z: 0.07 }, euler: MELEE_EULER, fitWorldSize: 1.1, grip: 0.15 },
  Morningstar: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.2, grip: 0.15 },
  Warhammer: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.4, grip: 0.15 },
  Cleaver: { pos: { x: 0, y: 0, z: 0.05 }, euler: MELEE_EULER, fitWorldSize: 0.8, grip: 0.18 },
  Shortsword: { pos: { x: 0, y: 0, z: 0.06 }, euler: MELEE_EULER, fitWorldSize: 1.0, grip: 0.15 },
  Broadaxe: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.4, grip: 0.15 },
  Hatchet: { pos: { x: 0, y: 0, z: 0.05 }, euler: MELEE_EULER, fitWorldSize: 0.9, grip: 0.15 },
  Longsword: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.3, grip: 0.15 },
  Katana: { pos: { x: 0, y: 0, z: 0.08 }, euler: MELEE_EULER, fitWorldSize: 1.3, grip: 0.15 },
  Machete: { pos: { x: 0, y: 0, z: 0.06 }, euler: MELEE_EULER, fitWorldSize: 1.1, grip: 0.15 },
  Claymore: { pos: { x: 0, y: 0, z: 0.1 }, euler: MELEE_EULER, fitWorldSize: 1.6, grip: 0.12 },
  "Round Shield": { pos: { x: 0, y: 0, z: 0.06 }, euler: { x: 0, y: Math.PI / 2, z: 0 }, fitWorldSize: 0.9, grip: 0.5 },
  Broom: { pos: { x: 0, y: 0, z: 0.12 }, euler: MELEE_EULER, fitWorldSize: 1.4, grip: 0.3 },
};

/** Hand grip for the voxel-arsenal GUNS (all model the barrel along +Z with the
 *  grip near the GLB origin — verified by scripts/src/audit-weapon-attach.mjs).
 *  euler (-90°,0,-90°) maps barrel(+Z) → bone +Y (fingers/forward) and the
 *  gun's top(+Y) → bone +X (thumb/up), so rifles read level-and-forward in the
 *  rifle/pistol hold clips instead of pointing straight up. */
const GUN_ATTACH: AttachTransform = {
  pos: { x: 0.0, y: 0.0, z: 0.06 },
  euler: { x: -Math.PI / 2, y: 0, z: -Math.PI / 2 },
  fitWorldSize: 0.6,
};

/** The shared catalog types `model` as a plain string; validate it against the
 *  real equip-model keys here so a bad/renamed key can't silently slip through
 *  the cast (it falls back to the toon gun keyed by name instead). */
function asEquipModel(name: string | undefined): EquipModelName | undefined {
  if (name && name in EQUIP_MODELS) return name as EquipModelName;
  if (name) {
    console.warn(`weapons.ts: unknown equip model "${name}" — falling back to default.`);
  }
  return undefined;
}

/** Derive a weapon's declarative VFX triggers from its catalog colors, so the
 *  effect choice is DATA spawned through the bounded ItemEffects processor
 *  (no hardcoded effect names in combat). Ranged weapons fire a muzzle flash, a
 *  per-pellet tracer, and an impact burst; melee weapons spawn no shot VFX
 *  (their swing arc + hit feedback are fired by CombatSystem directly). The
 *  colors match what combat previously passed inline, so visuals are identical. */
function weaponTriggers(spec: WeaponSpec): EffectTrigger[] {
  if (spec.melee) return [];
  return [
    { event: "onFire", effect: "muzzle", color: spec.muzzleColor },
    { event: "onShot", effect: "tracer", color: spec.tracerColor },
    { event: "onImpact", effect: "impact", color: spec.impactColor },
  ];
}

function toWeaponDef(spec: WeaponSpec): WeaponDef {
  const def: WeaponDef = {
    ...spec,
    model: asEquipModel(spec.model),
    triggers: weaponTriggers(spec),
  };
  const attach = ATTACH[spec.name];
  if (attach) def.attach = attach;
  // Guns with a resolved voxel-arsenal equip model share one grip; guns WITHOUT
  // one fall back to the toon-shooter GLB (barrel along -X, not +Z), whose grip
  // is the Engine-side PLAYER_GUN_ATTACH default — so leave attach unset there.
  else if (!spec.melee && def.model) def.attach = GUN_ATTACH;
  return def;
}

export const ARSENAL: WeaponDef[] = ARSENAL_SPEC.map(toWeaponDef);
