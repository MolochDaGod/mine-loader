/**
 * Flying locomotion best practices — dragons, birds, flying mounts.
 *
 * DO:
 *  - Hold altitude band above terrain (cruise + bob)
 *  - Orbit / strafe in XZ while keeping Y = terrainFeet + alt
 *  - Bank slightly into turns; face velocity or target
 *  - Use own skeleton / pre-baked clips (Idle_Fly, Fly, Glide) — no biped strip
 *
 * DO NOT:
 *  - placeFeetOnTerrain / hip root-motion strip (biped SSOT)
 *  - Snap Y every frame to surfaceY (clips them into mountains)
 *  - Share Mixamo/Bip001 weapon packs on dragon skeletons
 */
import type { Object3D } from "three";
import {
  flyerCruiseAlt,
  flyerWorldY,
  isFlyerKey,
  type LocomotionClass,
} from "./locomotionClass";

export interface FlyerState {
  /** Catalog or boss key for cruise altitude lookup */
  key: string;
  /** Home/roost XZ */
  homeX: number;
  homeZ: number;
  /** Roam radius in XZ */
  roam: number;
  /** Horizontal speed (m/s) */
  speed: number;
  /** Heading (radians, engine convention) */
  dir: number;
  /** Accumulator for bob / orbit */
  phaseT: number;
  /** Optional override cruise altitude (god dragons use kit.flightAlt) */
  cruiseAlt?: number;
  state: "hover" | "cruise" | "dive" | "idle";
  timer: number;
}

export function createFlyerState(
  key: string,
  homeX: number,
  homeZ: number,
  opts?: Partial<FlyerState>,
): FlyerState {
  return {
    key,
    homeX,
    homeZ,
    roam: opts?.roam ?? 12,
    speed: opts?.speed ?? 3.5,
    dir: opts?.dir ?? Math.random() * Math.PI * 2,
    phaseT: Math.random() * 10,
    cruiseAlt: opts?.cruiseAlt ?? flyerCruiseAlt(key),
    state: "cruise",
    timer: 2 + Math.random() * 3,
  };
}

/**
 * Integrate flyer XZ wander + altitude. `terrainFeetYAt(x,z)` samples ground.
 * Never snaps to feet — always terrain + cruiseAlt + bob.
 */
export function stepFlyer(
  holder: Object3D,
  f: FlyerState,
  dt: number,
  terrainFeetYAt: (x: number, z: number) => number,
): void {
  f.phaseT += dt;
  f.timer -= dt;

  if (f.timer <= 0) {
    if (f.state === "hover" || f.state === "idle") {
      f.state = "cruise";
      f.timer = 3 + Math.random() * 5;
      f.dir += (Math.random() - 0.5) * 1.2;
    } else {
      f.state = Math.random() > 0.6 ? "hover" : "cruise";
      f.timer = 1.5 + Math.random() * 3;
    }
  }

  if (f.state === "cruise") {
    const nx = holder.position.x + Math.cos(f.dir) * f.speed * dt;
    const nz = holder.position.z + Math.sin(f.dir) * f.speed * dt;
    const dx = nx - f.homeX;
    const dz = nz - f.homeZ;
    if (dx * dx + dz * dz > f.roam * f.roam) {
      f.dir = Math.atan2(f.homeZ - holder.position.z, f.homeX - holder.position.x);
    } else {
      holder.position.x = nx;
      holder.position.z = nz;
    }
    holder.rotation.y = -f.dir + Math.PI / 2;
  }

  const feet = terrainFeetYAt(holder.position.x, holder.position.z);
  holder.position.y = flyerWorldY(feet, f.key, f.phaseT, {
    cruiseAlt: f.cruiseAlt,
  });
}

/** Apply god-dragon style hover at roost (altitude from kit). */
export function placeFlyerAtRoost(
  holder: Object3D,
  roostX: number,
  roostZ: number,
  terrainFeetY: number,
  flightAlt: number,
  phaseT: number,
): void {
  holder.position.x = roostX;
  holder.position.z = roostZ;
  holder.position.y =
    terrainFeetY + flightAlt + Math.sin(phaseT * 0.8) * 0.35;
}

export function shouldUseFlightLocomotion(
  cls: LocomotionClass,
  key?: string,
): boolean {
  return cls === "flyer" || isFlyerKey(key);
}
