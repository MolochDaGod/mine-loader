import * as THREE from "three";
import type { AssetManager } from "../assets/AssetManager";
import { sceneryUrl } from "../assets/modelCatalog";
import type { TrainTrack, TrainStop } from "../worldgen/StarterRealm";

// ---------------------------------------------------------------------------
// TrainSystem — the town steam train that circles the Hearthmere rail loop.
// ---------------------------------------------------------------------------
// Modeled on BoatSystem/MountSystem: a self-contained vehicle the Engine
// composes and drives one-way (this module never imports Engine.ts). Unlike
// those, the train is NOT player-steered — it runs a fixed schedule around the
// TrainTrack circle StarterRealm returns, braking into each named stop,
// dwelling there long enough to board (Press E), then departing. While the
// player rides, the Engine slaves the capsule to `riderAnchor()` exactly like
// the steed's saddle and reuses the orbit rig as a follow cam.
//
// Visuals: a procedural voxel-styled locomotive shows immediately (headless-
// safe, deterministic); the steamTrain GLB replaces it when the async decode
// lands. Both are oriented by the same yaw so the swap is seamless.
// ---------------------------------------------------------------------------

export interface TrainConfig {
  /** Cruising linear speed along the rail, voxels/second. */
  speed: number;
  /** Braking deceleration into a stop, voxels/second². */
  decel: number;
  /** Seconds the train waits at each station. */
  dwell: number;
  /** Horizontal boarding radius around the train while it is dwelling. */
  boardRadius: number;
  /** Target world height (voxels) the locomotive model is normalized to. */
  modelHeight: number;
}

export const DEFAULT_TRAIN: TrainConfig = {
  speed: 7,
  decel: 1.6,
  dwell: 8,
  boardRadius: 7,
  modelHeight: 5,
};

/** Riders sit on the cab roof, this far above the rail-top surface. */
const RIDER_Y = 3.2;
const TWO_PI = Math.PI * 2;

// Chimney smoke: a small pool of fading puffs, emitted only while rolling.
const SMOKE_POOL = 14;
const SMOKE_LIFE = 1.7; // seconds per puff
const SMOKE_EVERY = 0.24; // seconds between puffs at speed
const SMOKE_MIN_SPEED = 0.5; // no smoke while parked/crawling
/** Chimney mouth in group-local space (train is normalized to ~5 tall,
 *  +Z-forward; the stack sits up front). */
const CHIMNEY = new THREE.Vector3(0, 5.4, 2.0);

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number; // >= SMOKE_LIFE means free
  drift: number; // per-puff sideways drift
}

export class TrainSystem {
  readonly group: THREE.Group;

  private readonly cfg: TrainConfig;
  private readonly track: TrainTrack;
  /** Current polar angle on the loop (radians, increases while travelling). */
  private theta: number;
  /** Current linear speed along the rail (voxels/s, >= 0). */
  private speed = 0;
  /** Index into track.stops of the NEXT stop the train will brake for. */
  private nextIdx = 0;
  /** Remaining dwell seconds; > 0 means the train is parked at a station. */
  private dwellLeft = 0;
  private disposedFlag = false;

  // Procedural stand-in, detached (not disposed) when the GLB lands.
  private fallback: THREE.Group | null = null;

  // Chimney smoke pool (owned: geometry + per-puff materials).
  private readonly puffs: SmokePuff[] = [];
  private readonly puffGeo: THREE.SphereGeometry;
  private smokeTimer = 0;

  // scratch (avoid per-frame allocation)
  private readonly _anchor = new THREE.Vector3();
  private readonly _puffPos = new THREE.Vector3();

  constructor(
    parent: THREE.Object3D,
    assets: AssetManager,
    track: TrainTrack,
    cfg: Partial<TrainConfig> = {},
  ) {
    this.cfg = { ...DEFAULT_TRAIN, ...cfg };
    this.track = track;
    this.group = new THREE.Group();
    this.group.name = "steam-train";
    parent.add(this.group);

    // Start parked at the first stop, ready to board.
    const first = track.stops[0];
    this.theta = first ? first.angle : 0;
    this.nextIdx = track.stops.length > 1 ? 1 : 0;
    this.dwellLeft = this.cfg.dwell;

    this.fallback = buildFallbackLocomotive();
    this.group.add(this.fallback);

    // Smoke puffs live in WORLD space (parent, not the moving group) so a
    // trail hangs in the air behind the departing train.
    this.puffGeo = new THREE.SphereGeometry(0.34, 6, 5);
    for (let i = 0; i < SMOKE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xb9bcc0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: true,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.visible = false;
      parent.add(mesh);
      this.puffs.push({ mesh, mat, age: SMOKE_LIFE, drift: (i % 5) / 5 - 0.4 });
    }

    this.place();

    void this.attachModel(assets);
  }

  /** World position of the locomotive (group origin sits on the rail top). */
  get position(): THREE.Vector3 {
    return this.group.position;
  }

  /** The stop the train is currently parked at, or null while moving. */
  currentStop(): TrainStop | null {
    if (this.dwellLeft <= 0) return null;
    const stops = this.track.stops;
    if (stops.length === 0) return null;
    const prev = (this.nextIdx - 1 + stops.length) % stops.length;
    return stops[prev];
  }

  /** The next station the train will arrive at. */
  nextStop(): TrainStop | null {
    return this.track.stops[this.nextIdx] ?? null;
  }

  /** True when a player standing at `p` can board (parked + close enough). */
  canBoard(p: THREE.Vector3): boolean {
    if (this.dwellLeft <= 0) return false;
    const dx = p.x - this.group.position.x;
    const dz = p.z - this.group.position.z;
    return Math.hypot(dx, dz) <= this.cfg.boardRadius;
  }

  /** World-space point on the cab where the rider sits. */
  riderAnchor(): THREE.Vector3 {
    return this._anchor.set(
      this.group.position.x,
      this.group.position.y + RIDER_Y,
      this.group.position.z,
    );
  }

  /** Advance the schedule: brake into stops, dwell, depart, cruise. */
  update(dt: number): void {
    this.updateSmoke(dt);

    const stops = this.track.stops;
    if (stops.length === 0) {
      // No stations: just cruise forever.
      this.speed = this.cfg.speed;
      this.theta = (this.theta + (this.speed / this.track.radius) * dt) % TWO_PI;
      this.place();
      return;
    }

    if (this.dwellLeft > 0) {
      this.dwellLeft -= dt;
      this.speed = 0;
      return; // parked — nothing moves
    }

    // Arc distance to the next stop (travel direction = increasing angle).
    const target = stops[this.nextIdx].angle;
    let dTheta = (target - this.theta) % TWO_PI;
    if (dTheta < 0) dTheta += TWO_PI;
    const distToStop = dTheta * this.track.radius;

    // Approach profile: cruise, then brake so v² = 2·a·d reaches 0 at the stop.
    const brakeSpeed = Math.sqrt(2 * this.cfg.decel * Math.max(0, distToStop));
    const vTarget = Math.min(this.cfg.speed, Math.max(0.6, brakeSpeed));
    // Ease toward the target speed (accelerating out of stations feels weighty).
    this.speed += (vTarget - this.speed) * Math.min(1, dt * 1.5);

    const step = this.speed * dt;
    if (step >= distToStop) {
      // Arrived: snap onto the stop, park, and aim for the next one.
      this.theta = target % TWO_PI;
      this.speed = 0;
      this.dwellLeft = this.cfg.dwell;
      this.nextIdx = (this.nextIdx + 1) % stops.length;
    } else {
      this.theta = (this.theta + step / this.track.radius) % TWO_PI;
    }
    this.place();
  }

  dispose(): void {
    this.disposedFlag = true;
    this.group.removeFromParent();
    // Only the procedural stand-in is owned here; the GLB clone shares cached
    // geometry/materials freed by the AssetManager.
    if (this.fallback) {
      disposeOwned(this.fallback);
      this.fallback = null;
    }
    // Smoke pool is fully owned (world-space meshes + shared geometry).
    for (const p of this.puffs) {
      p.mesh.removeFromParent();
      p.mat.dispose();
    }
    this.puffs.length = 0;
    this.puffGeo.dispose();
  }

  // ------------------------------------------------------------- internals
  /** Age/fade live puffs; emit a fresh one from the chimney while rolling. */
  private updateSmoke(dt: number): void {
    for (const p of this.puffs) {
      if (p.age >= SMOKE_LIFE) continue;
      p.age += dt;
      if (p.age >= SMOKE_LIFE) {
        p.mesh.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const t = p.age / SMOKE_LIFE; // 0..1
      p.mesh.position.y += dt * (2.2 - t); // rise, slowing as it thins
      p.mesh.position.x += dt * p.drift;
      const grow = 1 + t * 2.4;
      p.mesh.scale.setScalar(grow);
      p.mat.opacity = 0.55 * (1 - t);
    }

    if (this.speed < SMOKE_MIN_SPEED) return; // parked/crawling: no new smoke
    this.smokeTimer -= dt;
    if (this.smokeTimer > 0) return;
    this.smokeTimer = SMOKE_EVERY;

    const free = this.puffs.find((p) => p.age >= SMOKE_LIFE);
    if (!free) return; // pool exhausted this instant — skip, never grow
    this._puffPos.copy(CHIMNEY).applyQuaternion(this.group.quaternion);
    free.mesh.position.copy(this.group.position).add(this._puffPos);
    free.mesh.scale.setScalar(1);
    free.mat.opacity = 0.55;
    free.mesh.visible = true;
    free.age = 0;
  }

  /** Position + orient the locomotive on the loop for the current angle. */
  private place(): void {
    const { cx, cz, radius, y } = this.track;
    const cos = Math.cos(this.theta);
    const sin = Math.sin(this.theta);
    this.group.position.set(cx + cos * radius, y, cz + sin * radius);
    // Tangent for increasing theta is (-sin, cos); engine convention is
    // +Z-forward, yaw = atan2(dirX, dirZ) (same as MountSystem's heading).
    this.group.rotation.y = Math.atan2(-sin, cos);
  }

  /** Swap the procedural stand-in for the steamTrain GLB once decoded. */
  private async attachModel(assets: AssetManager): Promise<void> {
    const url = sceneryUrl("steamTrain");
    if (!url) return; // catalog miss: keep the procedural locomotive
    let model: THREE.Object3D;
    try {
      model = await assets.loadModel(url);
    } catch {
      return; // loader already logged; the stand-in stays
    }
    if (this.disposedFlag) return;

    // The steamTrain GLB ships with a straight track SEGMENT baked into the
    // model (a thin slab under the wheels spanning the full length). The
    // locomotive rides the voxel rail loop, so the baked track must go — it
    // would slice through the curved ballast at every angle.
    stripBakedTrack(model);

    // Normalize to the target height and align the LONG axis with +Z (the
    // travel direction) — prop GLBs aren't authored to a shared facing.
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const wrapper = new THREE.Group();
    if (size.x > size.z) wrapper.rotation.y = Math.PI / 2;
    const nativeH = Math.max(0.001, size.y);
    const s = this.cfg.modelHeight / nativeH;
    model.scale.setScalar(s);
    wrapper.add(model);
    wrapper.updateMatrixWorld(true);
    // Ground the model's BOTTOM on the group origin (the rail top) and center
    // it horizontally — robust to models not authored feet-at-origin. The
    // correction is applied to the WRAPPER (whose local frame matches the
    // measured box), never to the rotated/scaled child.
    const wbox = new THREE.Box3().setFromObject(wrapper);
    wrapper.position.x -= (wbox.min.x + wbox.max.x) / 2;
    wrapper.position.z -= (wbox.min.z + wbox.max.z) / 2;
    wrapper.position.y -= wbox.min.y;
    wrapper.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });

    if (this.fallback) {
      this.group.remove(this.fallback);
      disposeOwned(this.fallback);
      this.fallback = null;
    }
    this.group.add(wrapper);
  }
}

// --------------------------------------------------------------- geometry
/** Detach the baked track-segment meshes from the steamTrain GLB: any mesh
 *  that is a THIN slab sitting at the very bottom of the model and spanning
 *  (almost) the full long axis is track, not locomotive. Geometry/materials
 *  stay owned by the AssetManager cache — detach only, never dispose. */
export function stripBakedTrack(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  const total = new THREE.Box3().setFromObject(model);
  const totalH = Math.max(1e-6, total.max.y - total.min.y);
  const longSpan = Math.max(
    1e-6,
    Math.max(total.max.x - total.min.x, total.max.z - total.min.z),
  );
  const doomed: THREE.Object3D[] = [];
  const mb = new THREE.Box3();
  model.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    mb.setFromObject(o);
    const h = mb.max.y - mb.min.y;
    const span = Math.max(mb.max.x - mb.min.x, mb.max.z - mb.min.z);
    const thin = h <= totalH * 0.12;
    const atBottom = mb.min.y <= total.min.y + totalH * 0.05;
    const spansLength = span >= longSpan * 0.85;
    if (thin && atBottom && spansLength) doomed.push(o);
  });
  for (const o of doomed) o.removeFromParent();
}

/** A chunky procedural locomotive shown until (or instead of) the GLB. */
function buildFallbackLocomotive(): THREE.Group {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: "#3a3f46", roughness: 0.8 });
  const trim = new THREE.MeshStandardMaterial({ color: "#7a2f22", roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: "#a5842e", roughness: 0.5 });

  const box = (w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh =>
    new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

  // Boiler barrel pointing forward (+Z), cab behind, chimney up front.
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.4, 10), iron);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 1.5, 0.6);
  g.add(boiler);

  const cab = box(2, 2.2, 1.8, trim);
  cab.position.set(0, 1.7, -1.9);
  g.add(cab);

  const roof = box(2.3, 0.25, 2.1, iron);
  roof.position.set(0, 2.9, -1.9);
  g.add(roof);

  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.1, 8), brass);
  chimney.position.set(0, 2.9, 1.7);
  g.add(chimney);

  const chassis = box(1.9, 0.5, 5.2, iron);
  chassis.position.set(0, 0.55, -0.2);
  g.add(chassis);

  for (const zw of [1.6, 0.2, -1.2, -2.4]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.05, 10), brass);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.55, zw);
    g.add(wheel);
  }
  return g;
}

/** Dispose geometry + materials created by buildFallbackLocomotive only. */
function disposeOwned(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as Partial<THREE.Mesh> & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    m.geometry?.dispose?.();
    if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
    else m.material?.dispose?.();
  });
}
