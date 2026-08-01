import * as THREE from "three";

// ---------------------------------------------------------------------------
// WagonSystem — a towable storage wagon the player can hitch and pull.
// ---------------------------------------------------------------------------
// Modeled on MountSystem/BoatSystem: a self-contained prop the Engine composes
// and drives one-way (never imports Engine.ts). The wagon sits parked in the
// world until the player hitches it (E in play mode, like boarding a boat);
// while hitched it trails behind the player — seeking a point a fixed tow
// distance away, turning its drawbar toward the player and easing its body
// onto the terrain through an injected ground sampler (the Engine passes its
// `mountGround`, i.e. `ChunkWorld.surfaceTop + 1`).
//
// The wagon's GLB model is supplied by the Engine (AssetManager.loadModel of
// the frontier wagon prop); until it arrives a simple parametric cart renders
// so hitching works even if the asset fails. Storage is NOT simulated here —
// React owns the stash (see src/rpg/wagonStash.ts); the engine only reports
// proximity/hitched state so the UI can gate the storage panel.
// ---------------------------------------------------------------------------

/** Samples the standing surface height (world Y the wagon rests on) at a cell. */
export type GroundSampler = (x: number, z: number) => number;

export interface WagonConfig {
  /** Top tow speed (voxels/s) — a touch above player run speed so it keeps up. */
  speed: number;
  /** How far behind the player the wagon trails while hitched. */
  towDistance: number;
  /** How fast the body settles onto terrain (per second). */
  groundEase: number;
  /** How fast the wagon yaws toward its pull direction (rad/s). */
  turnRate: number;
}

export const DEFAULT_WAGON: WagonConfig = {
  speed: 9,
  towDistance: 2.6,
  groundEase: 10,
  turnRate: 5,
};

/** Target world height of the wagon model (matches its scenery-prop scale). */
const WAGON_HEIGHT = 2.4;
/** Horizontal distance within which the wagon can be hitched / opened. */
const NEAR_RADIUS = 3.5;

export class WagonSystem {
  readonly group: THREE.Group;
  hitched = false;

  private readonly cfg: WagonConfig;
  private yaw = 0;
  private bodyY = 0; // eased ground height (world Y of the wagon base)
  private placed = false;
  private readonly fallback: THREE.Group;
  private model: THREE.Object3D | null = null;

  // scratch (avoid per-frame allocation)
  private readonly _toPlayer = new THREE.Vector3();

  constructor(scene: THREE.Scene, cfg: Partial<WagonConfig> = {}) {
    this.cfg = { ...DEFAULT_WAGON, ...cfg };
    this.group = new THREE.Group();
    this.group.name = "wagon";
    this.group.visible = false;
    this.fallback = buildFallbackCart();
    this.group.add(this.fallback);
    scene.add(this.group);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  /** Swap in the loaded GLB (normalized to WAGON_HEIGHT, bottom at y=0). The
   *  fallback cart is removed; on a failed load this is simply never called. */
  attachModel(model: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(model);
    const nativeH = Math.max(0.001, box.max.y - box.min.y);
    model.scale.setScalar(WAGON_HEIGHT / nativeH);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    model.position.set(
      -(box.min.x + box.max.x) / 2,
      -box.min.y,
      -(box.min.z + box.max.z) / 2,
    );
    model.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });
    this.group.remove(this.fallback);
    this.model = model;
    this.group.add(model);
  }

  /** Park the wagon at a cell (grounded) and make it visible. */
  place(x: number, z: number, ground: GroundSampler, yaw = 0): void {
    const gy = ground(Math.floor(x), Math.floor(z));
    this.group.position.set(x, gy, z);
    this.bodyY = gy;
    this.yaw = yaw;
    this.group.rotation.y = yaw;
    this.placed = true;
    this.group.visible = true;
  }

  /** True when a point is close enough to hitch / open the wagon. */
  nearby(p: THREE.Vector3): boolean {
    if (!this.placed || !this.group.visible) return false;
    const dx = this.group.position.x - p.x;
    const dz = this.group.position.z - p.z;
    return dx * dx + dz * dz <= NEAR_RADIUS * NEAR_RADIUS;
  }

  hitch(): void {
    if (this.placed) this.hitched = true;
  }

  /** Drop the tow — the wagon stays parked wherever it was left. */
  unhitch(): void {
    this.hitched = false;
  }

  /** Mirror world visibility (scenery hidden during bespoke battlefields). */
  setVisible(on: boolean): void {
    this.group.visible = on && this.placed;
    if (!on) this.hitched = false;
  }

  /** Tow physics: trail the player at towDistance, turning + ground-easing. */
  update(dt: number, playerPos: THREE.Vector3, ground: GroundSampler): void {
    if (!this.hitched || !this.placed || !this.group.visible) return;

    const pos = this.group.position;
    this._toPlayer.set(playerPos.x - pos.x, 0, playerPos.z - pos.z);
    const dist = this._toPlayer.length();

    if (dist > this.cfg.towDistance + 1e-3) {
      // Seek the point towDistance behind the player along the tow line.
      const pull = Math.min(this.cfg.speed * dt, dist - this.cfg.towDistance);
      this._toPlayer.normalize();
      pos.x += this._toPlayer.x * pull;
      pos.z += this._toPlayer.z * pull;

      // Yaw the drawbar toward the player (shortest-arc, rate-limited).
      const targetYaw = Math.atan2(this._toPlayer.x, this._toPlayer.z);
      let d = targetYaw - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const maxTurn = this.cfg.turnRate * dt;
      this.yaw += THREE.MathUtils.clamp(d, -maxTurn, maxTurn);
      this.group.rotation.y = this.yaw;
    }

    // Ease the body onto the terrain under its current cell.
    const gy = ground(Math.floor(pos.x), Math.floor(pos.z));
    const k = 1 - Math.exp(-this.cfg.groundEase * dt);
    this.bodyY += (gy - this.bodyY) * k;
    pos.y = this.bodyY;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    // The GLB clone shares cached geometry/materials owned by AssetManager —
    // only the parametric fallback's resources are ours to free.
    this.fallback.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) =>
          mat.dispose(),
        );
      }
    });
    this.model = null;
  }
}

/** A simple parametric cart shown until (or in place of) the GLB model. */
function buildFallbackCart(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x4a3218 });

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.2), wood);
  bed.position.y = 0.85;
  g.add(bed);

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [sx, sz] of [
    [-0.75, 0.7],
    [0.75, 0.7],
    [-0.75, -0.7],
    [0.75, -0.7],
  ] as const) {
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.position.set(sx, 0.45, sz);
    g.add(wheel);
  }

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), dark);
  bar.position.set(0, 0.7, 1.6);
  g.add(bar);
  return g;
}
