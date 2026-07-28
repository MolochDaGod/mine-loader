/**
 * Enemy watercraft AI — pursuit + deck cannon (pirate showcase loop).
 * Pure-ish steppers + thin Three.js holders managed by VoxelEngine.
 */
import * as THREE from "three";
import { getRaftTier } from "./raftUpgrade";
import { resolveWatercraftStats } from "./shipCatalogBridge";

export interface EnemyBoatState {
  id: string;
  holder: THREE.Object3D;
  heading: number;
  speed: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  aggro: boolean;
  /** prop model key for stats */
  modelKey: string;
  homeX: number;
  homeZ: number;
}

export interface EnemyBoatFireEvent {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  dmg: number;
}

export interface EnemyBoatStepInput {
  dt: number;
  now: number;
  playerX: number;
  playerZ: number;
  playerOnWater: boolean;
  waterLevel: number;
  /** true if cell (x,z) is sail-able water */
  isWaterAt: (x: number, z: number) => boolean;
  chunkSize: number;
}

const AGGRO_RANGE = 48;
const FIRE_RANGE = 28;
const FIRE_CD = 2.4;
const LEASH = 70;

export function createEnemyBoatState(
  holder: THREE.Object3D,
  modelKey: string,
  id: string,
): EnemyBoatState {
  const stats = resolveWatercraftStats(modelKey);
  return {
    id,
    holder,
    heading: holder.rotation.y
      ? Math.PI / 2 - holder.rotation.y
      : Math.random() * Math.PI * 2,
    speed: 0,
    hp: stats.maxHp * 0.55,
    maxHp: stats.maxHp * 0.55,
    fireCd: 1 + Math.random() * 1.5,
    aggro: false,
    modelKey,
    homeX: holder.position.x,
    homeZ: holder.position.z,
  };
}

/**
 * Step one enemy boat. Returns optional fire event for the engine to spawn a cannonball.
 */
export function stepEnemyBoat(
  boat: EnemyBoatState,
  input: EnemyBoatStepInput,
): EnemyBoatFireEvent | null {
  if (boat.hp <= 0) {
    boat.holder.visible = false;
    return null;
  }
  const { dt, now, playerX, playerZ, playerOnWater, waterLevel, isWaterAt, chunkSize } =
    input;
  const stats = resolveWatercraftStats(boat.modelKey);
  const raft = getRaftTier(boat.modelKey);
  const maxSpd = (raft?.maxSpeed ?? stats.maxSpeed) * 0.72;
  const turn = (raft?.turnRate ?? stats.turnRate) * 0.85;
  const accel = (raft?.accel ?? stats.accel) * 0.7;

  const dx = playerX - boat.holder.position.x;
  const dz = playerZ - boat.holder.position.z;
  const dist = Math.hypot(dx, dz);
  const homeDist = Math.hypot(
    boat.holder.position.x - boat.homeX,
    boat.holder.position.z - boat.homeZ,
  );

  if (dist < AGGRO_RANGE && playerOnWater) boat.aggro = true;
  if (dist > AGGRO_RANGE * 1.35 || homeDist > LEASH) boat.aggro = false;

  let targetHeading = boat.heading;
  if (boat.aggro && dist > 0.1) {
    targetHeading = Math.atan2(dz, dx);
  } else {
    // patrol: slow circle near home
    targetHeading = now * 0.00015 + boat.homeX * 0.01;
  }

  // turn toward target
  let dh = targetHeading - boat.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  boat.heading += Math.sign(dh) * Math.min(Math.abs(dh), turn * dt);

  const wantSpeed = boat.aggro
    ? dist > FIRE_RANGE * 0.55
      ? maxSpd
      : maxSpd * 0.35
    : maxSpd * 0.25;
  if (boat.speed < wantSpeed) boat.speed = Math.min(wantSpeed, boat.speed + accel * dt);
  else boat.speed = Math.max(wantSpeed, boat.speed - accel * dt);

  const nx =
    boat.holder.position.x + Math.cos(boat.heading) * boat.speed * dt;
  const nz =
    boat.holder.position.z + Math.sin(boat.heading) * boat.speed * dt;
  const inBounds = nx >= 1 && nz >= 1 && nx < chunkSize - 1 && nz < chunkSize - 1;
  if (inBounds && isWaterAt(Math.floor(nx), Math.floor(nz))) {
    boat.holder.position.x = nx;
    boat.holder.position.z = nz;
  } else {
    boat.speed *= -0.3;
    boat.heading += Math.PI * 0.5;
  }

  const bob = Math.sin(now * 0.002 + boat.holder.position.x * 0.08) * 0.06;
  boat.holder.position.y = waterLevel + bob;
  boat.holder.rotation.y = -boat.heading + Math.PI / 2;
  boat.holder.rotation.z = THREE.MathUtils.lerp(
    boat.holder.rotation.z,
    -boat.speed * 0.02,
    0.1,
  );

  if (boat.fireCd > 0) boat.fireCd = Math.max(0, boat.fireCd - dt);

  // Fire when aggro, in range, roughly facing player
  if (
    boat.aggro &&
    boat.fireCd <= 0 &&
    dist < FIRE_RANGE &&
    dist > 4 &&
    stats.cannonSlots > 0
  ) {
    const faceDot =
      (Math.cos(boat.heading) * dx + Math.sin(boat.heading) * dz) /
      Math.max(0.01, dist);
    if (faceDot > 0.55) {
      boat.fireCd = FIRE_CD + Math.random() * 0.6;
      const dir = new THREE.Vector3(
        Math.cos(boat.heading),
        0.06,
        Math.sin(boat.heading),
      ).normalize();
      // lead slightly toward player
      const toP = new THREE.Vector3(dx, 0, dz).normalize();
      dir.lerp(toP, 0.35).normalize();
      const muzzle = boat.holder.position.clone();
      muzzle.y = waterLevel + 1.1;
      muzzle.addScaledVector(dir, 1.2);
      return {
        ox: muzzle.x,
        oy: muzzle.y,
        oz: muzzle.z,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
        dmg: 28,
      };
    }
  }
  return null;
}

/** Damage boat; returns true if just destroyed. */
export function damageEnemyBoat(boat: EnemyBoatState, dmg: number): boolean {
  if (boat.hp <= 0) return false;
  boat.hp = Math.max(0, boat.hp - dmg);
  if (boat.hp <= 0) {
    boat.holder.visible = false;
    return true;
  }
  return false;
}
