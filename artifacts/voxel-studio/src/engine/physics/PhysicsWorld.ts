import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";

// Rapier ships its WASM inlined as ~2MB of base64 JS, so the module is only
// pulled in via dynamic import() when physics actually boots — it must never
// appear in a static import chain or it lands in the route bundle.
let rapierApi: typeof RAPIER | null = null;

async function loadRapier(): Promise<typeof RAPIER> {
  if (!rapierApi) {
    const mod = await import("@dimforge/rapier3d-compat");
    await mod.default.init();
    rapierApi = mod.default;
  }
  return rapierApi;
}

// ---------------------------------------------------------------------------
// PhysicsWorld — the Rapier (Rust/WASM) physics layer for the engine.
// ---------------------------------------------------------------------------
// Replaces the engine's old hand-rolled AABB-vs-voxel collision with a real
// solver. It owns:
//   * a fixed-timestep accumulator so the solver is deterministic regardless
//     of framerate (never feed raw variable dt into world.step()),
//   * one static collider per voxel chunk, built straight from the greedy
//     mesher's triangles and rebuilt only for dirty chunks (mirrors the
//     dirty-chunk re-meshing so single edits stay cheap),
//   * a kinematic character controller for the play-mode player (slopes,
//     steps, snap-to-ground, no tunnelling),
//   * raycasts for combat / picking / ground queries, and
//   * dynamic rigid bodies (thrown props / debris) synced back to Three meshes.
//
// Rapier must finish its async WASM init before a world can be created, so the
// engine constructs this via the async `PhysicsWorld.create()` factory and
// activates physics features once it resolves.
// ---------------------------------------------------------------------------

/** Fixed solver timestep (seconds). The accumulator runs the solver in whole
 *  steps of this size so dynamics never depend on the render framerate. */
const FIXED_STEP = 1 / 60;
/** Cap on solver steps per frame to avoid a "spiral of death" after a stall. */
const MAX_SUBSTEPS = 5;
/** Most dynamic props kept alive at once; oldest are culled past this. */
const MAX_DYNAMICS = 48;

export interface DynamicBody {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D;
}

export interface RayHit {
  /** Distance along the ray to the hit (a.k.a. time of impact). */
  distance: number;
  point: THREE.Vector3;
}

export interface MoveResult {
  grounded: boolean;
}

export class PhysicsWorld {
  readonly world: RAPIER.World;

  /** Single fixed body that parents every static voxel-chunk collider. */
  private readonly staticBody: RAPIER.RigidBody;
  private readonly chunkColliders = new Map<string, RAPIER.Collider>();

  private dynamics: DynamicBody[] = [];

  private playerBody: RAPIER.RigidBody | null = null;
  private playerCollider: RAPIER.Collider | null = null;
  private controller: RAPIER.KinematicCharacterController | null = null;

  private accumulator = 0;

  /** The loaded Rapier module (WASM already initialised). */
  private readonly R: typeof RAPIER;

  private constructor(api: typeof RAPIER, gravityY: number) {
    this.R = api;
    this.world = new api.World({ x: 0, y: gravityY, z: 0 });
    this.world.timestep = FIXED_STEP;
    this.staticBody = this.world.createRigidBody(api.RigidBodyDesc.fixed());
  }

  /** Lazily import Rapier + await its WASM init, then build the world. */
  static async create(gravity: number): Promise<PhysicsWorld> {
    const api = await loadRapier();
    return new PhysicsWorld(api, gravity);
  }

  get hasPlayer(): boolean {
    return this.playerBody !== null;
  }

  // ----------------------------------------------------------- fixed stepping
  /** Advance the solver in fixed steps. `onStep` runs once per solver step
   *  (before it) so player movement integrates at the same fixed rate. */
  step(dt: number, onStep: (fixed: number) => void): void {
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
      onStep(FIXED_STEP);
      this.world.step();
      this.accumulator -= FIXED_STEP;
      steps++;
    }
    // Drop any leftover backlog so a hitch doesn't snowball into many steps.
    if (steps >= MAX_SUBSTEPS) this.accumulator = 0;
  }

  // --------------------------------------------------------- chunk colliders
  /** Build / replace the static trimesh collider for a chunk from its greedy
   *  mesh. Positions are world-space, so no per-collider translation needed. */
  setChunkCollider(key: string, positions: Float32Array, indices: Uint32Array): void {
    this.removeChunkCollider(key);
    if (positions.length === 0 || indices.length === 0) return;
    const desc = this.R.ColliderDesc.trimesh(positions, indices);
    const collider = this.world.createCollider(desc, this.staticBody);
    this.chunkColliders.set(key, collider);
  }

  removeChunkCollider(key: string): void {
    const existing = this.chunkColliders.get(key);
    if (!existing) return;
    this.world.removeCollider(existing, false);
    this.chunkColliders.delete(key);
  }

  // --------------------------------------------------------- character body
  /** (Re)create the kinematic player capsule + controller at a world center. */
  spawnPlayer(center: THREE.Vector3, halfHeight: number, radius: number): void {
    this.removePlayer();

    const bodyDesc = this.R.RigidBodyDesc.kinematicPositionBased().setTranslation(
      center.x,
      center.y,
      center.z,
    );
    this.playerBody = this.world.createRigidBody(bodyDesc);

    const colDesc = this.R.ColliderDesc.capsule(halfHeight, radius);
    this.playerCollider = this.world.createCollider(colDesc, this.playerBody);

    const controller = this.world.createCharacterController(0.02);
    controller.enableAutostep(0.6, 0.25, true);
    controller.enableSnapToGround(0.5);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((38 * Math.PI) / 180);
    controller.setApplyImpulsesToDynamicBodies(true);
    this.controller = controller;
  }

  removePlayer(): void {
    if (this.controller) {
      this.world.removeCharacterController(this.controller);
      this.controller = null;
    }
    if (this.playerBody) {
      // Removing the body removes its attached collider too.
      this.world.removeRigidBody(this.playerBody);
      this.playerBody = null;
      this.playerCollider = null;
    }
  }

  /** Resolve `desired` movement against the world and advance the player. */
  movePlayer(desired: THREE.Vector3): MoveResult {
    if (!this.controller || !this.playerCollider || !this.playerBody) {
      return { grounded: false };
    }
    this.controller.computeColliderMovement(this.playerCollider, desired);
    const corrected = this.controller.computedMovement();
    const t = this.playerBody.translation();
    this.playerBody.setNextKinematicTranslation({
      x: t.x + corrected.x,
      y: t.y + corrected.y,
      z: t.z + corrected.z,
    });
    return { grounded: this.controller.computedGrounded() };
  }

  /** Hard teleport (used for respawn) — no interpolation smear. */
  teleportPlayer(center: THREE.Vector3): void {
    if (!this.playerBody) return;
    this.playerBody.setTranslation(center, true);
    this.playerBody.setNextKinematicTranslation(center);
  }

  playerCenter(): THREE.Vector3 | null {
    if (!this.playerBody) return null;
    const t = this.playerBody.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  // ------------------------------------------------------------- raycasting
  /** Cast a ray through the physics world (excludes the player capsule).
   *  Used for hitscan combat, picking, and ground queries. */
  castRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number): RayHit | null {
    const ray = new this.R.Ray(origin, dir);
    const hit = this.world.castRay(
      ray,
      maxDistance,
      true,
      undefined,
      undefined,
      this.playerCollider ?? undefined,
    );
    if (!hit) return null;
    const toi = hit.timeOfImpact;
    const point = new THREE.Vector3(
      origin.x + dir.x * toi,
      origin.y + dir.y * toi,
      origin.z + dir.z * toi,
    );
    return { distance: toi, point };
  }

  // --------------------------------------------------------- dynamic bodies
  /** Spawn a dynamic rigid-body box bound to an existing Three mesh. */
  spawnDynamicBox(
    position: THREE.Vector3,
    half: THREE.Vector3,
    mesh: THREE.Object3D,
    opts: { restitution?: number; impulse?: THREE.Vector3 } = {},
  ): DynamicBody {
    const bodyDesc = this.R.RigidBodyDesc.dynamic().setTranslation(
      position.x,
      position.y,
      position.z,
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.R.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setRestitution(opts.restitution ?? 0.2)
      .setDensity(1);
    const collider = this.world.createCollider(colDesc, body);
    if (opts.impulse) body.applyImpulse(opts.impulse, true);

    const entry: DynamicBody = { body, collider, mesh };
    this.dynamics.push(entry);
    if (this.dynamics.length > MAX_DYNAMICS) {
      const oldest = this.dynamics.shift();
      if (oldest) this.disposeDynamic(oldest);
    }
    return entry;
  }

  /** Copy every dynamic body's transform onto its Three mesh (call per frame). */
  syncDynamics(): void {
    for (const d of this.dynamics) {
      const t = d.body.translation();
      const r = d.body.rotation();
      d.mesh.position.set(t.x, t.y, t.z);
      d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  private disposeDynamic(d: DynamicBody): void {
    const parent = d.mesh.parent;
    if (parent) parent.remove(d.mesh);
    d.mesh.traverse((obj) => {
      const m = obj as Partial<THREE.Mesh> & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      m.geometry?.dispose?.();
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else m.material?.dispose?.();
    });
    this.world.removeRigidBody(d.body);
  }

  clearDynamics(): void {
    for (const d of this.dynamics) this.disposeDynamic(d);
    this.dynamics = [];
  }

  // ----------------------------------------------------------------- teardown
  dispose(): void {
    this.clearDynamics();
    this.removePlayer();
    this.world.free();
  }
}
