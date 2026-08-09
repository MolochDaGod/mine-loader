/**
 * Bender elemental spell FX — lightweight THREE bursts matching fleet
 * vfxgrudge sandbox effectIds (fire / ice / earth / light / arcane).
 *
 * Used by VoxelEngine for weapon skills + TVS foe/ally attacks without
 * importing the full Open animator Vfx class (separate r185 SPA).
 *
 * Full sandbox: https://vfxgrudge.puter.site/ · effect ids from vfxEffectCatalog.
 */
import * as THREE from "three";
import {
  BENDER_EFFECT_COLORS,
  type BenderEffectId,
  WEAPON_SKILL_BENDER_EFFECT,
} from "./tvsRegistry";

export type BenderSpawnFn = {
  burst: (
    x: number,
    y: number,
    z: number,
    colors: number[],
    count: number,
    speed: number,
    up?: number,
  ) => void;
  flash: (
    x: number,
    y: number,
    z: number,
    color: number,
    from: number,
    to: number,
    dur: number,
    op?: number,
  ) => void;
};

export function effectIdForWeaponSkill(skillId: string): BenderEffectId {
  return WEAPON_SKILL_BENDER_EFFECT[skillId] ?? "getsuga_slash";
}

/**
 * Deploy a bender effect at world position.
 * `power` 0..1 scales particle count / flash size.
 */
export function deployBenderEffect(
  fx: BenderSpawnFn,
  effectId: BenderEffectId | string,
  pos: { x: number; y: number; z: number },
  power = 0.7,
): void {
  const id = (effectId in BENDER_EFFECT_COLORS
    ? effectId
    : "fireball") as BenderEffectId;
  const c = BENDER_EFFECT_COLORS[id];
  const p = Math.max(0.2, Math.min(1.4, power));
  const x = pos.x;
  const y = pos.y;
  const z = pos.z;

  switch (id) {
    case "fireball":
    case "inferno":
      fx.burst(x, y, z, c.secondary, Math.round(14 * p), 5 + p * 4, 1.5);
      fx.flash(x, y + 0.2, z, c.flash, 0.35, 1.8 + p * 1.5, 0.28, 0.65);
      break;
    case "frost_wave":
    case "earth_surge":
      fx.burst(x, y + 0.05, z, c.secondary, Math.round(16 * p), 4 + p * 3, 0.6);
      fx.flash(x, y + 0.1, z, c.flash, 0.5, 2.4 + p, 0.32, 0.45);
      break;
    case "ice_lightning_burst":
    case "chain_lightning":
      fx.burst(x, y, z, c.secondary, Math.round(12 * p), 6 + p * 3, 1.3);
      fx.flash(x, y + 0.3, z, c.flash, 0.25, 1.6 + p, 0.2, 0.7);
      break;
    case "moon_beam":
      fx.flash(x, y + 0.5, z, c.flash, 0.2, 0.8, 0.45, 0.55);
      fx.burst(x, y + 0.4, z, c.secondary, Math.round(8 * p), 2 + p, 1.8);
      break;
    case "fire_aura":
      fx.burst(x, y + 0.2, z, c.secondary, Math.round(18 * p), 3 + p * 2, 0.9);
      fx.flash(x, y + 0.15, z, c.flash, 0.6, 2.2 + p, 0.4, 0.4);
      break;
    case "fire_wisps":
      // Wisps spread far across the play space (world-scale, not body-tight)
      for (let i = 0; i < Math.round(6 + p * 8); i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.9;
        const dist = 4 + Math.random() * 18 * p;
        fx.burst(
          x + Math.cos(ang) * dist,
          y + 0.4 + Math.random() * 2.2,
          z + Math.sin(ang) * dist,
          c.secondary,
          3 + Math.round(p * 4),
          1.2 + p,
          1.4,
        );
      }
      fx.flash(x, y + 0.5, z, c.flash, 0.3, 3.5 + p * 2, 0.35, 0.35);
      break;
    case "arcane_swirl":
      fx.burst(x, y + 0.3, z, c.secondary, Math.round(14 * p), 3 + p * 2, 1.1);
      fx.flash(x, y + 0.3, z, c.flash, 0.3, 1.5 + p, 0.3, 0.5);
      break;
    case "getsuga_slash":
    default:
      fx.burst(x, y, z, c.secondary, Math.round(10 * p), 5 + p * 3, 1.0);
      fx.flash(x, y, z, c.flash, 0.2, 1.2 + p * 0.5, 0.16, 0.55);
      break;
  }
}

/** Optional ring mesh for aura/beam telegraph (caller owns dispose). */
export function createBenderRingMesh(
  color: number,
  radius = 1.2,
): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius * 0.55, radius, 28);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 998;
  return m;
}
