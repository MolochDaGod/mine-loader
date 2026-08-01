import * as THREE from "three";

// ---------------------------------------------------------------------------
// MountSystem — a drivable, terrain-following steed the player can ride.
// ---------------------------------------------------------------------------
// Modeled on BoatSystem: a self-contained, procedural creature (NOT voxelized)
// that the Engine activates and steers by reading the shared key set. Unlike
// the boat — which floats on the flat sea plane — the mount walks on the voxel
// world, so it samples ground height through an injected callback (the Engine
// passes `ChunkWorld.surfaceTop`) and eases its body onto the terrain. It owns
// no camera: while mounted the Engine reuses its orbit rig as a follow cam (see
// Engine.updateMount), exactly like the boat.
//
// Like every other engine subsystem it never imports Engine.ts; the Engine
// composes it and drives it one-way.
// ---------------------------------------------------------------------------

/** Samples the standing surface height (world Y of the ground top) at a cell. */
export type GroundSampler = (x: number, z: number) => number;

export interface MountConfig {
  speed: number;
  rotationSpeed: number;
  groundEase: number; // how fast the body settles onto terrain (per second)
}

export const DEFAULT_MOUNT: MountConfig = {
  speed: 8.5,
  rotationSpeed: 2.2,
  groundEase: 10,
};

const LEG_LEN = 0.85;
const BODY_H = 0.7;
const BODY_W = 0.7;
const BODY_D = 1.7;
// Saddle sits just above the body top; the rider anchor is reported here.
const SADDLE_Y = LEG_LEN + BODY_H + 0.12;

export class MountSystem {
  readonly group: THREE.Group;
  active = false;

  private readonly cfg: MountConfig;
  private yaw = 0;
  private speed = 0; // current forward speed (signed)
  private gait = 0; // leg-swing phase accumulator
  private bodyY = LEG_LEN + BODY_H / 2; // eased body centre above the group origin

  private readonly legs: THREE.Object3D[] = [];
  private bodyGroup!: THREE.Group;

  // scratch
  private readonly _forward = new THREE.Vector3();
  private readonly _anchor = new THREE.Vector3();

  constructor(scene: THREE.Scene, cfg: Partial<MountConfig> = {}) {
    this.cfg = { ...DEFAULT_MOUNT, ...cfg };
    this.group = this.build();
    this.group.visible = false;
    scene.add(this.group);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  get heading(): number {
    return this.yaw;
  }

  /** World-space point on the saddle where the rider sits. */
  riderAnchor(): THREE.Vector3 {
    this._anchor.set(0, SADDLE_Y, 0);
    this.group.updateMatrixWorld();
    return this.group.localToWorld(this._anchor.clone());
  }

  /** Place the steed at a spawn cell (grounded) and reset its dynamics. */
  setActive(on: boolean, spawn?: THREE.Vector3, ground?: GroundSampler): void {
    this.active = on;
    this.group.visible = on;
    if (on && spawn) {
      const gy = ground ? ground(Math.floor(spawn.x), Math.floor(spawn.z)) : spawn.y;
      this.group.position.set(spawn.x, gy, spawn.z);
      this.bodyY = LEG_LEN + BODY_H / 2;
      this.bodyGroup.position.y = this.bodyY;
      this.speed = 0;
      this.gait = 0;
      this.yaw = 0;
      this.group.rotation.set(0, 0, 0);
    }
  }

  /** Drive + animate the steed for one frame against the voxel ground. */
  update(dt: number, keys: Set<string>, ground: GroundSampler): void {
    if (!this.active) return;
    const { speed, rotationSpeed, groundEase } = this.cfg;

    if (keys.has("KeyA") || keys.has("ArrowLeft")) this.yaw += rotationSpeed * dt;
    if (keys.has("KeyD") || keys.has("ArrowRight")) this.yaw -= rotationSpeed * dt;

    let drive = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) drive += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) drive -= 1;
    // ease speed toward the target so the gallop has a little inertia
    const target = drive * speed;
    this.speed += (target - this.speed) * Math.min(1, dt * 6);
    if (Math.abs(this.speed) < 0.02) this.speed = 0;

    this.group.rotation.y = this.yaw;
    this._forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.group.position.addScaledVector(this._forward, this.speed * dt);

    // terrain follow: ease the WHOLE group y onto the sampled ground top
    const gy = ground(
      Math.round(this.group.position.x),
      Math.round(this.group.position.z),
    );
    const k = 1 - Math.exp(-groundEase * dt);
    this.group.position.y += (gy - this.group.position.y) * k;

    // gallop: swing the legs and bob the body by current speed
    const moving = Math.abs(this.speed) / speed;
    this.gait += dt * (4 + moving * 8);
    const swing = Math.sin(this.gait) * 0.5 * moving;
    for (let i = 0; i < this.legs.length; i++) {
      // diagonal pairs swing in opposition for a trot-like cadence
      const sign = i === 0 || i === 3 ? 1 : -1;
      this.legs[i].rotation.x = swing * sign;
    }
    const bob = Math.abs(Math.sin(this.gait)) * 0.06 * moving;
    this.bodyGroup.position.y = this.bodyY + bob;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
  }

  // ----------------------------------------------------------------- geometry
  private build(): THREE.Group {
    const group = new THREE.Group();
    group.name = "mount";

    const hide = new THREE.MeshStandardMaterial({
      color: "#6b4a2f",
      roughness: 0.85,
      metalness: 0,
    });
    const dark = new THREE.MeshStandardMaterial({
      color: "#3a2718",
      roughness: 0.9,
      metalness: 0,
    });
    const saddleMat = new THREE.MeshStandardMaterial({
      color: "#8a2f2f",
      roughness: 0.6,
      metalness: 0.05,
    });

    const box = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    // Body sub-group rides a little above the legs and bobs while moving.
    const body = new THREE.Group();
    body.position.y = LEG_LEN + BODY_H / 2;
    group.add(body);
    this.bodyGroup = body;

    const torso = box(BODY_W, BODY_H, BODY_D, hide);
    body.add(torso);

    // neck + head toward +Z (forward)
    const neck = box(0.34, 0.7, 0.34, hide);
    neck.position.set(0, 0.42, BODY_D / 2 - 0.05);
    neck.rotation.x = -0.5;
    body.add(neck);

    const head = box(0.32, 0.34, 0.6, hide);
    head.position.set(0, 0.72, BODY_D / 2 + 0.32);
    body.add(head);

    const mane = box(0.12, 0.5, 0.5, dark);
    mane.position.set(0, 0.6, BODY_D / 2 - 0.12);
    mane.rotation.x = -0.5;
    body.add(mane);

    // saddle on top
    const saddle = box(BODY_W + 0.06, 0.16, 0.7, saddleMat);
    saddle.position.set(0, BODY_H / 2 + 0.04, 0.05);
    body.add(saddle);

    // tail toward -Z
    const tail = box(0.14, 0.5, 0.16, dark);
    tail.position.set(0, 0.1, -BODY_D / 2 - 0.04);
    tail.rotation.x = 0.6;
    body.add(tail);

    // four legs: pivot at the hip (top) so they swing from the shoulder.
    const hipY = LEG_LEN;
    const dx = BODY_W / 2 - 0.1;
    const dz = BODY_D / 2 - 0.35;
    const legPlaces: [number, number][] = [
      [dx, dz], // 0 front-right
      [-dx, dz], // 1 front-left
      [dx, -dz], // 2 back-right
      [-dx, -dz], // 3 back-left
    ];
    for (const [lx, lz] of legPlaces) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, hipY, lz);
      const leg = box(0.2, LEG_LEN, 0.2, dark);
      leg.position.y = -LEG_LEN / 2; // hang down from the pivot
      pivot.add(leg);
      group.add(pivot);
      this.legs.push(pivot);
    }

    return group;
  }
}
