/**
 * WorldPhysics — Rapier world physics for Mine-Loader / voxelcraft worlds.
 *
 * Fleet SSOT (with GrudgeBuilder Island3D PhysicsWorld):
 *   - One Rapier World, 60Hz fixed step, SI meters
 *   - Authored editor colliders → fixed cuboids
 *   - Kinematic Character Controller (Rapier CCT) for players
 *   - Optional ground plane under spawn
 *   - RapierHelper debug wires (editor / ?physicsDebug=1)
 *   - Collider materials / sensors / groups via colliderPresets
 *   - Impulse joints (doors, wheels, ragdolls, ropes) via jointPresets
 *   - Scene queries (rays, shape casts, points, filters) via sceneQueryPresets
 *   - Advanced collision: EventQueue, contact/intersection graphs, physics hooks
 *   - Serialization: takeSnapshot / restoreSnapshot (+ fleet envelope)
 *
 * Docs:
 *   https://rapier.rs/docs/user_guides/javascript/rigid_bodies
 *   https://rapier.rs/docs/user_guides/javascript/colliders
 *   https://rapier.rs/docs/user_guides/javascript/joints
 *   https://rapier.rs/docs/user_guides/javascript/joint_constraints
 *   https://rapier.rs/docs/user_guides/javascript/scene_queries
 *   https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection_js
 *   https://rapier.rs/docs/user_guides/javascript/serialization
 *   https://rapier.rs/docs/user_guides/javascript/character_controller
 *   https://rapier.rs/docs/user_guides/javascript/common_mistakes
 *   https://rapier.rs/docs/user_guides/javascript/determinism
 *
 * Voxel solidAtCell remains the default locomotion filter when CCT is off;
 * enable player CCT via createPlayerController for authored-collider worlds.
 */
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import type { ColliderObject } from "../editorTypes";
import { RapierHelper, wantPhysicsDebug } from "./RapierHelper";
import {
  PHYSICS_FIXED_DT,
  PHYSICS_GRAVITY_Y,
  VOXEL_CCT,
  type CharacterControllerTuning,
} from "./characterControllerConfig";
import {
  createPlayerController,
  movePlayerController,
  teleportPlayerController,
  disposePlayerController,
  type PlayerControllerHandle,
  type MovePlayerResult,
} from "./RapierCharacterController";
import {
  RIGID_BODY_PRESETS,
  type FleetRigidBodyRole,
} from "./rigidBodyPresets";
import {
  applyColliderMaterial,
  type FleetColliderRole,
} from "./colliderPresets";
import {
  applyJointMotor,
  buildJointData,
  planLoopClosingChain,
  selectJointApproach,
  type BuildJointOpts,
  type FleetJointRole,
  type JointAssemblyStrategy,
  type SelectJointApproachInput,
} from "./jointPresets";
import {
  expandQueryFilter,
  sceneQueryFromRole,
  type FleetSceneQueryRole,
  type SceneQueryFilter,
} from "./sceneQueryPresets";
import { type PhysicsHooksLike } from "./advancedCollisionPresets";
import {
  packFleetSnapshot,
  type FleetPhysicsSnapshotMeta,
  type FleetPhysicsSnapshotV1,
} from "./serializationPresets";
import {
  measureWorldAabb,
  materialForWrapRole,
  wrapKindForRole,
  collectMeshGeometry,
  type MeshWrapKind,
  type MeshWrapRole,
} from "./meshColliderWrap";

/** Result of a fleet ray cast (first hit). */
export type RayHitResult = {
  point: THREE.Vector3;
  toi: number;
  normal?: THREE.Vector3;
  collider: RAPIER.Collider | null;
};

export type SceneQueryOpts = SceneQueryFilter & {
  role?: FleetSceneQueryRole;
  solid?: boolean;
  maxToi?: number;
};

/** Collision enter/exit from EventQueue.drainCollisionEvents. */
export type CollisionEvent = {
  handle1: number;
  handle2: number;
  /** true = started intersecting, false = stopped */
  started: boolean;
};

/** Contact force event snapshot (copy out of TempContactForceEvent). */
export type ContactForceEvent = {
  handle1: number;
  handle2: number;
  totalForce: THREE.Vector3;
  totalForceMagnitude: number;
  maxForceDirection: THREE.Vector3;
  maxForceMagnitude: number;
};

export type CollisionEventListener = (e: CollisionEvent) => void;
export type ContactForceEventListener = (e: ContactForceEvent) => void;

/** Rapier ActiveEvents / ActiveCollisionTypes bits used by material apply. */
function rapierColliderBits() {
  return {
    collisionEvents: RAPIER.ActiveEvents.COLLISION_EVENTS,
    kinematicFixed:
      RAPIER.ActiveCollisionTypes.DEFAULT |
      RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED,
  };
}

type TrackedJoint = {
  id: string;
  joint: RAPIER.ImpulseJoint;
  approach: "impulse" | "multibody";
};

export interface WorldPhysicsConfig {
  gravity?: number;
  /** Infinite ground plane at this Y (default 0). Null = no plane. */
  groundY?: number | null;
  /**
   * Create EventQueue immediately (autoDrain=true).
   * Also auto-created when onCollision / onContactForce is first used.
   */
  enableEventQueue?: boolean;
}

type AuthoredBody = {
  id: string;
  rigidBody: RAPIER.RigidBody;
  collider: RAPIER.Collider;
};

export class WorldPhysics {
  public world: RAPIER.World;
  public helper: RapierHelper | null = null;
  private authored = new Map<string, AuthoredBody>();
  private groundBody: RAPIER.RigidBody | null = null;
  /** Voxel / continuous terrain heightfield (three.js physics_rapier_terrain pattern). */
  private terrainBody: RAPIER.RigidBody | null = null;
  private terrainCollider: RAPIER.Collider | null = null;
  /**
   * Mesh-wrapped colliders (buildings / harvest / NPC / boss).
   * Id → body; rebuilt each sync pass so despawns drop colliders.
   */
  private wrapped = new Map<string, AuthoredBody>();
  private wrapPassKeep: Set<string> | null = null;
  private accumulated = 0;
  /** Fixed 1/60 — required for stable CCT + determinism (never use frame dt alone). */
  private readonly fixedStep = PHYSICS_FIXED_DT;
  private nextDyn = 0;
  /** Ordered player CCT handles (create order matters for determinism). */
  private players = new Map<string, PlayerControllerHandle>();
  /** Impulse joints (doors, wheels, ropes…) — create order for determinism. */
  private joints = new Map<string, TrackedJoint>();
  /**
   * Event queue for collision / contact-force events.
   * autoDrain=true (required — see advanced_collision_detection_js).
   */
  private eventQueue: RAPIER.EventQueue | null = null;
  private physicsHooks: RAPIER.PhysicsHooks | null = null;
  private collisionListeners: CollisionEventListener[] = [];
  private contactForceListeners: ContactForceEventListener[] = [];

  private constructor(world: RAPIER.World) {
    this.world = world;
  }

  static async create(config: WorldPhysicsConfig = {}): Promise<WorldPhysics> {
    await RAPIER.init({});
    // SI gravity (m/s²). Non-zero required for dynamic bodies to fall.
    const g = config.gravity ?? PHYSICS_GRAVITY_Y;
    const world = new RAPIER.World({ x: 0, y: g, z: 0 });
    const phys = new WorldPhysics(world);
    if (config.groundY !== null) {
      phys.setGroundPlane(config.groundY ?? 0);
    }
    if (config.enableEventQueue) {
      phys.ensureEventQueue();
    }
    return phys;
  }

  // ── Advanced collision (events / graphs / hooks) ───────────────────────

  /**
   * Ensure EventQueue exists (autoDrain=true).
   * Call free via dispose().
   */
  ensureEventQueue(): RAPIER.EventQueue {
    if (!this.eventQueue) {
      this.eventQueue = new RAPIER.EventQueue(true);
    }
    return this.eventQueue;
  }

  /**
   * Subscribe to collision enter/exit. Auto-enables EventQueue.
   * Colliders need ActiveEvents.COLLISION_EVENTS on ≥1 of the pair
   * (sensor presets already set this via applyColliderMaterial).
   * @returns unsubscribe
   */
  onCollision(listener: CollisionEventListener): () => void {
    this.ensureEventQueue();
    this.collisionListeners.push(listener);
    return () => {
      this.collisionListeners = this.collisionListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Subscribe to contact force events (after solver).
   * Enable CONTACT_FORCE_EVENTS + threshold on colliders via enableContactForceEvents.
   * @returns unsubscribe
   */
  onContactForce(listener: ContactForceEventListener): () => void {
    this.ensureEventQueue();
    this.contactForceListeners.push(listener);
    return () => {
      this.contactForceListeners = this.contactForceListeners.filter(
        (l) => l !== listener,
      );
    };
  }

  /**
   * Enable COLLISION_EVENTS on a collider (sensor enter/exit, solid first contact).
   * Merges with existing active events bits.
   */
  enableCollisionEvents(collider: RAPIER.Collider): void {
    const cur = collider.activeEvents?.() ?? 0;
    collider.setActiveEvents(
      (cur | RAPIER.ActiveEvents.COLLISION_EVENTS) as RAPIER.ActiveEvents,
    );
  }

  /**
   * Enable CONTACT_FORCE_EVENTS + magnitude threshold on a collider.
   * @param threshold Sum of contact force magnitudes required to fire (fleet units).
   */
  enableContactForceEvents(collider: RAPIER.Collider, threshold = 50): void {
    const cur = collider.activeEvents?.() ?? 0;
    collider.setActiveEvents(
      (cur |
        RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS |
        RAPIER.ActiveEvents.COLLISION_EVENTS) as RAPIER.ActiveEvents,
    );
    collider.setContactForceEventThreshold(threshold);
  }

  /**
   * Enable FILTER_CONTACT_PAIRS ActiveHooks so PhysicsHooks.filterContactPair runs.
   */
  enableContactPairFilter(collider: RAPIER.Collider): void {
    const cur = collider.activeHooks?.() ?? 0;
    collider.setActiveHooks(
      (cur | RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS) as RAPIER.ActiveHooks,
    );
  }

  /**
   * Enable FILTER_INTERSECTION_PAIRS for sensor pair filtering hooks.
   */
  enableIntersectionPairFilter(collider: RAPIER.Collider): void {
    const cur = collider.activeHooks?.() ?? 0;
    collider.setActiveHooks(
      (cur | RAPIER.ActiveHooks.FILTER_INTERSECTION_PAIRS) as RAPIER.ActiveHooks,
    );
  }

  /**
   * Install PhysicsHooks for custom contact / intersection filtering.
   * Prefer groups first; hooks when groups are not flexible enough.
   * Passed to world.step each fixed tick when EventQueue is active.
   */
  setPhysicsHooks(hooks: RAPIER.PhysicsHooks | PhysicsHooksLike | null): void {
    this.physicsHooks = hooks as RAPIER.PhysicsHooks | null;
    if (hooks) this.ensureEventQueue();
  }

  /** Contact graph: each solid potentially in contact with `collider`. */
  forEachContactPair(
    collider: RAPIER.Collider,
    fn: (other: RAPIER.Collider) => void,
  ): void {
    this.world.contactPairsWith(collider, fn);
  }

  /**
   * Contact manifolds between two solids (geometric + solver contacts).
   * Geometric in local-space; solver contacts world-space.
   */
  forEachContactManifold(
    collider1: RAPIER.Collider,
    collider2: RAPIER.Collider,
    fn: (manifold: RAPIER.TempContactManifold, flipped: boolean) => void,
  ): void {
    this.world.contactPair(collider1, collider2, fn);
  }

  /** Intersection graph: colliders intersecting a sensor (or paired with one). */
  forEachIntersectionPair(
    collider: RAPIER.Collider,
    fn: (other: RAPIER.Collider) => void,
  ): void {
    this.world.intersectionPairsWith(collider, fn);
  }

  /** True if pair intersects and ≥1 is a sensor. */
  isIntersecting(a: RAPIER.Collider, b: RAPIER.Collider): boolean {
    return this.world.intersectionPair(a, b);
  }

  private drainEvents(): void {
    const q = this.eventQueue;
    if (!q) return;
    if (this.collisionListeners.length > 0) {
      q.drainCollisionEvents((handle1, handle2, started) => {
        const e: CollisionEvent = { handle1, handle2, started };
        for (const l of this.collisionListeners) l(e);
      });
    } else {
      // Still drain if autoDrain false path — with autoDrain true buffer is cleared next step
      q.drainCollisionEvents(() => {});
    }
    if (this.contactForceListeners.length > 0) {
      q.drainContactForceEvents((event) => {
        const tf = event.totalForce();
        const md = event.maxForceDirection();
        const e: ContactForceEvent = {
          handle1: event.collider1(),
          handle2: event.collider2(),
          totalForce: new THREE.Vector3(tf.x, tf.y, tf.z),
          totalForceMagnitude: event.totalForceMagnitude(),
          maxForceDirection: new THREE.Vector3(md.x, md.y, md.z),
          maxForceMagnitude: event.maxForceMagnitude(),
        };
        for (const l of this.contactForceListeners) l(e);
      });
    } else {
      q.drainContactForceEvents(() => {});
    }
  }

  private stepWorld(): void {
    if (this.eventQueue) {
      this.world.step(this.eventQueue, this.physicsHooks ?? undefined);
      this.drainEvents();
    } else {
      this.world.step();
    }
  }

  /** Attach debug helper to a Three.js scene */
  attachHelper(scene: THREE.Scene, forceVisible?: boolean): RapierHelper {
    if (!this.helper) {
      this.helper = new RapierHelper(() => this.world);
      scene.add(this.helper.group);
    }
    const on = forceVisible ?? wantPhysicsDebug();
    this.helper.setVisible(on);
    return this.helper;
  }

  setHelperVisible(v: boolean): void {
    this.helper?.setVisible(v);
  }

  setGroundPlane(y: number, halfExtent = 2048): void {
    if (this.groundBody) {
      this.world.removeRigidBody(this.groundBody);
      this.groundBody = null;
    }
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, y, 0),
    );
    // Thin cuboid as ground slab — fleet ground material + collision groups
    const desc = applyColliderMaterial(
      RAPIER.ColliderDesc.cuboid(halfExtent, 0.25, halfExtent),
      "ground",
      rapierColliderBits(),
    );
    // Slightly grippier than default ground for spawn pad
    desc.setFriction(1.0);
    this.world.createCollider(desc, body);
    this.groundBody = body;
  }

  /**
   * Remove flat ground plane (use when a heightfield owns walkable ground).
   */
  clearGroundPlane(): void {
    if (this.groundBody) {
      this.world.removeRigidBody(this.groundBody);
      this.groundBody = null;
    }
  }

  /**
   * Rapier heightfield terrain — same pattern as three.js
   * `examples/physics_rapier_terrain.html` → `RapierPhysics.addHeightfield`.
   *
   * @param nrows  subdivisions along X (samples_x - 1)
   * @param ncols  subdivisions along Z (samples_z - 1)
   * @param heights Float32Array length (nrows+1)*(ncols+1), row-major Z then X
   * @param scale  world size of the field { x: width m, y: height scale, z: depth m }
   * @param origin rigid-body translation (field is centered on this; default 0)
   *
   * @see https://threejs.org/examples/#physics_rapier_terrain
   * @see https://rapier.rs/docs/user_guides/javascript/colliders#heightfield
   */
  setTerrainHeightfield(opts: {
    nrows: number;
    ncols: number;
    heights: Float32Array;
    scale: { x: number; y: number; z: number };
    origin?: { x: number; y: number; z: number };
  }): void {
    const { nrows, ncols, heights, scale } = opts;
    const expected = (nrows + 1) * (ncols + 1);
    if (heights.length < expected) {
      console.warn(
        `[WorldPhysics] heightfield size ${heights.length} < expected ${expected}`,
      );
      return;
    }
    // Drop flat pad — heightfield is the walkable surface
    this.clearGroundPlane();
    if (this.terrainBody) {
      this.world.removeRigidBody(this.terrainBody);
      this.terrainBody = null;
      this.terrainCollider = null;
    }
    const ox = opts.origin?.x ?? 0;
    const oy = opts.origin?.y ?? 0;
    const oz = opts.origin?.z ?? 0;
    // Copy heights — Rapier may retain the buffer
    const data = heights.length === expected ? heights.slice() : heights.slice(0, expected);
    const shape = applyColliderMaterial(
      RAPIER.ColliderDesc.heightfield(nrows, ncols, data, scale),
      "ground",
      rapierColliderBits(),
    );
    shape.setFriction(1.0);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(ox, oy, oz),
    );
    this.terrainCollider = this.world.createCollider(shape, body);
    this.terrainBody = body;
  }

  /**
   * Build heightfield from Mine-Loader voxel surface heights (Int32Array CHUNK²).
   * Matches solidAtCell surfaceY grid: cell (ix,iz) → heights[iz*CHUNK+ix].
   * World covers [0, CHUNK] × [0, CHUNK] in XZ, SI meters.
   *
   * Large maps (256–1024) are **downsampled** to ≤96 samples so Rapier WASM
   * does not freeze the main thread during generate (was a blank load forever).
   */
  setVoxelSurfaceHeightfield(chunk: number, heights: Int32Array): void {
    if (chunk < 2 || heights.length < chunk * chunk) return;
    const MAX_SAMPLES = 96;
    const step = chunk > MAX_SAMPLES ? Math.ceil(chunk / MAX_SAMPLES) : 1;
    const samples = Math.floor((chunk - 1) / step) + 1;
    if (samples < 2) return;
    const nrows = samples - 1;
    const ncols = samples - 1;
    const data = new Float32Array(samples * samples);
    for (let jz = 0; jz < samples; jz++) {
      for (let ix = 0; ix < samples; ix++) {
        const sx = Math.min(chunk - 1, ix * step);
        const sz = Math.min(chunk - 1, jz * step);
        data[jz * samples + ix] = heights[sz * chunk + sx] ?? 0;
      }
    }
    // Center of voxel map; scale spans full CHUNK meters in XZ (three.js pattern)
    this.setTerrainHeightfield({
      nrows,
      ncols,
      heights: data,
      scale: { x: chunk, y: 1, z: chunk },
      origin: { x: chunk / 2, y: 0, z: chunk / 2 },
    });
  }

  clearTerrainHeightfield(): void {
    if (this.terrainBody) {
      this.world.removeRigidBody(this.terrainBody);
      this.terrainBody = null;
      this.terrainCollider = null;
    }
  }

  // ── Mesh wrap (buildings / harvest / NPC / boss) ─────────────────────────
  // Same spirit as three.js heightfield: visual → matching collider.

  /** Start a wrap rebuild; call wrapObject for each live entity, then endWrapPass. */
  beginWrapPass(): void {
    this.wrapPassKeep = new Set();
  }

  /** Drop wrapped colliders not touched since beginWrapPass. */
  endWrapPass(): void {
    if (!this.wrapPassKeep) return;
    for (const [id, body] of this.wrapped) {
      if (!this.wrapPassKeep.has(id)) {
        this.world.removeCollider(body.collider, true);
        this.world.removeRigidBody(body.rigidBody);
        this.wrapped.delete(id);
      }
    }
    this.wrapPassKeep = null;
  }

  clearAllWrapped(): void {
    for (const [, body] of this.wrapped) {
      this.world.removeCollider(body.collider, true);
      this.world.removeRigidBody(body.rigidBody);
    }
    this.wrapped.clear();
    this.wrapPassKeep = null;
  }

  /**
   * Wrap a Three.js Object3D with a Rapier collider from its world AABB
   * (or capsule / trimesh). Fixed bodies for buildings/props/harvest;
   * kinematic capsules for NPC/boss (move via setNextKinematicTranslation later).
   *
   * @returns true if a collider was created/updated
   */
  wrapObject(
    id: string,
    root: THREE.Object3D,
    role: MeshWrapRole,
    opts: {
      kind?: MeshWrapKind;
      /** Prefer solid harvest collider instead of sensor */
      solidHarvest?: boolean;
      /** Allow trimesh for building if poly count OK */
      preferTrimesh?: boolean;
    } = {},
  ): boolean {
    if (!id || !root) return false;
    let kind = opts.kind ?? wrapKindForRole(role);
    if (role === "harvestable" && opts.solidHarvest) kind = "cuboid";
    if (role === "building" && opts.preferTrimesh) kind = "trimesh";

    const measure = measureWorldAabb(root, role === "harvestable" ? 0.12 : 0.05);
    if (!measure.ok && kind !== "trimesh") return false;

    let material = materialForWrapRole(role, kind);
    if (role === "harvestable" && opts.solidHarvest) material = "wood_prop";

    // Rebuild if exists
    const prev = this.wrapped.get(id);
    if (prev) {
      this.world.removeCollider(prev.collider, true);
      this.world.removeRigidBody(prev.rigidBody);
      this.wrapped.delete(id);
    }

    let collDesc: RAPIER.ColliderDesc | null = null;
    let bodyDesc: RAPIER.RigidBodyDesc;

    if (kind === "capsule") {
      const cx = measure.center.x;
      const cz = measure.center.z;
      // Capsule center = feet + radius + halfHeight
      const cy = measure.minY + measure.radius + measure.capsuleHalfHeight;
      bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        cx,
        cy,
        cz,
      );
      collDesc = RAPIER.ColliderDesc.capsule(
        measure.capsuleHalfHeight,
        measure.radius,
      );
      material = role === "player" ? "player_capsule" : "wall";
    } else if (kind === "trimesh") {
      const geo = collectMeshGeometry(root);
      if (!geo) {
        // Fall back to cuboid if mesh too heavy/empty
        return this.wrapObject(id, root, role, { kind: "cuboid" });
      }
      bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 0);
      collDesc = RAPIER.ColliderDesc.trimesh(geo.vertices, geo.indices);
      material = "wall";
    } else {
      // cuboid or sensor_cuboid
      bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
        measure.center.x,
        measure.center.y,
        measure.center.z,
      );
      collDesc = RAPIER.ColliderDesc.cuboid(
        measure.half.x,
        measure.half.y,
        measure.half.z,
      );
      if (kind === "sensor_cuboid") material = "sensor_trigger";
    }

    const rb = this.world.createRigidBody(bodyDesc);
    const col = this.world.createCollider(
      applyColliderMaterial(collDesc, material, rapierColliderBits()),
      rb,
    );
    this.wrapped.set(id, { id, rigidBody: rb, collider: col });
    if (this.wrapPassKeep) this.wrapPassKeep.add(id);
    return true;
  }

  /**
   * Keep kinematic NPC/boss capsule on the mesh each frame (feet → capsule center).
   */
  followWrappedCapsule(id: string, root: THREE.Object3D): void {
    const w = this.wrapped.get(id);
    if (!w) return;
    const m = measureWorldAabb(root, 0.05);
    if (!m.ok) return;
    const cy = m.minY + m.radius + m.capsuleHalfHeight;
    w.rigidBody.setNextKinematicTranslation({
      x: m.center.x,
      y: cy,
      z: m.center.z,
    });
  }

  /**
   * Fixed cuboid / sensor from explicit pose (harvest defs, no mesh yet).
   * Center = instance pos + def.collider.offset.
   */
  wrapAabb(
    id: string,
    center: { x: number; y: number; z: number },
    half: { x: number; y: number; z: number },
    opts: {
      sensor?: boolean;
      material?: FleetColliderRole;
    } = {},
  ): boolean {
    if (!id) return false;
    const hx = Math.max(0.08, half.x);
    const hy = Math.max(0.08, half.y);
    const hz = Math.max(0.08, half.z);
    const prev = this.wrapped.get(id);
    if (prev) {
      // Cheap update: move existing fixed body
      prev.rigidBody.setTranslation(
        { x: center.x, y: center.y, z: center.z },
        true,
      );
      if (this.wrapPassKeep) this.wrapPassKeep.add(id);
      return true;
    }
    const material: FleetColliderRole = opts.sensor
      ? "sensor_trigger"
      : (opts.material ?? "wood_prop");
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z),
    );
    const col = this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz),
        material,
        rapierColliderBits(),
      ),
      rb,
    );
    this.wrapped.set(id, { id, rigidBody: rb, collider: col });
    if (this.wrapPassKeep) this.wrapPassKeep.add(id);
    return true;
  }

  get wrappedCount(): number {
    return this.wrapped.size;
  }

  /**
   * Rebuild fixed cuboids from editor SceneDoc colliders.
   * Call after applyScene / place / delete collider.
   */
  syncAuthoredColliders(colliders: ColliderObject[]): void {
    const keep = new Set(colliders.map((c) => c.id));
    for (const [id, body] of this.authored) {
      if (!keep.has(id)) {
        this.world.removeCollider(body.collider, true);
        this.world.removeRigidBody(body.rigidBody);
        this.authored.delete(id);
      }
    }
    for (const c of colliders) {
      const hx = Math.max(0.05, c.size.x / 2);
      const hy = Math.max(0.05, c.size.y / 2);
      const hz = Math.max(0.05, c.size.z / 2);
      const existing = this.authored.get(c.id);
      const makeDesc = () =>
        applyColliderMaterial(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz),
          "wall",
          rapierColliderBits(),
        );
      if (existing) {
        existing.rigidBody.setTranslation({ x: c.pos.x, y: c.pos.y, z: c.pos.z }, true);
        // Rebuild collider if size changed (simple always-rebuild path)
        this.world.removeCollider(existing.collider, true);
        existing.collider = this.world.createCollider(makeDesc(), existing.rigidBody);
      } else {
        const rb = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(c.pos.x, c.pos.y, c.pos.z),
        );
        const col = this.world.createCollider(makeDesc(), rb);
        this.authored.set(c.id, { id: c.id, rigidBody: rb, collider: col });
      }
    }
  }

  /**
   * Dynamic ball (debris / thrown) — returns body id.
   * MUST setDensity > 0 (common mistake: zero mass → forces ignored).
   * Use role dynamic_projectile for CCD (fast cannonballs).
   * Collider material: wood_prop | metal_projectile from rigid-body role.
   */
  addDynamicBall(
    radius: number,
    position: THREE.Vector3,
    velocity?: THREE.Vector3,
    role: Extract<FleetRigidBodyRole, "dynamic_prop" | "dynamic_projectile"> = "dynamic_prop",
  ): string {
    const p = RIGID_BODY_PRESETS[role];
    const matRole: FleetColliderRole =
      role === "dynamic_projectile" ? "metal_projectile" : "wood_prop";
    const id = `dyn_ball_${this.nextDyn++}`;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setLinvel(velocity?.x ?? 0, velocity?.y ?? 0, velocity?.z ?? 0)
      .setLinearDamping(p.linearDamping)
      .setAngularDamping(p.angularDamping)
      .setGravityScale(p.gravityScale)
      .setCanSleep(p.canSleep)
      .setCcdEnabled(p.ccd);
    const rb = this.world.createRigidBody(desc);
    this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.ball(radius),
        matRole,
        rapierColliderBits(),
      ),
      rb,
    );
    return id;
  }

  /**
   * Fixed cuboid (static) — ground pads / props.
   * Fixed bodies ignore forces and do not collide with other fixed by default.
   */
  addFixedCuboid(
    halfExtents: THREE.Vector3,
    position: THREE.Vector3,
    material: Extract<FleetColliderRole, "ground" | "wall" | "ice" | "bouncy"> = "ground",
  ): string {
    const id = `fixed_${this.nextDyn++}`;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z),
    );
    this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z),
        material,
        rapierColliderBits(),
      ),
      rb,
    );
    return id;
  }

  /**
   * Sensor cuboid — intersection events only (no contact forces).
   * Parent fixed body. Enable world event handlers for enter/exit gameplay.
   * material: sensor_trigger (zones) | hitbox_sensor (damage).
   */
  addSensorCuboid(
    halfExtents: THREE.Vector3,
    position: THREE.Vector3,
    material: Extract<FleetColliderRole, "sensor_trigger" | "hitbox_sensor"> = "sensor_trigger",
  ): { id: string; collider: RAPIER.Collider; rigidBody: RAPIER.RigidBody } {
    const id = `sensor_${this.nextDyn++}`;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z),
    );
    const collider = this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z),
        material,
        rapierColliderBits(),
      ),
      rb,
    );
    return { id, collider, rigidBody: rb };
  }

  /**
   * Sensor ball (loot pickup radius, AoE). Same rules as addSensorCuboid.
   */
  addSensorBall(
    radius: number,
    position: THREE.Vector3,
    material: Extract<FleetColliderRole, "sensor_trigger" | "hitbox_sensor"> = "sensor_trigger",
  ): { id: string; collider: RAPIER.Collider; rigidBody: RAPIER.RigidBody } {
    const id = `sensor_ball_${this.nextDyn++}`;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z),
    );
    const collider = this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.ball(radius),
        material,
        rapierColliderBits(),
      ),
      rb,
    );
    return { id, collider, rigidBody: rb };
  }

  /**
   * Kinematic position-based platform (elevator / moving dock).
   * Drive each step with setPlatformNextTranslation — do NOT setTranslation
   * (teleport) or dynamics won't get realistic contact velocities.
   */
  addKinematicPlatform(
    halfExtents: THREE.Vector3,
    position: THREE.Vector3,
  ): { id: string; rigidBody: RAPIER.RigidBody } {
    const id = `kplat_${this.nextDyn++}`;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        position.x,
        position.y,
        position.z,
      ),
    );
    this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z),
        "platform",
        rapierColliderBits(),
      ),
      rb,
    );
    return { id, rigidBody: rb };
  }

  /** Schedule next kinematic position (platforms). Applied on next world.step(). */
  setPlatformNextTranslation(
    rigidBody: RAPIER.RigidBody,
    position: THREE.Vector3,
  ): void {
    rigidBody.setNextKinematicTranslation({
      x: position.x,
      y: position.y,
      z: position.z,
    });
  }

  /**
   * Impulse on a dynamic body (wake-up true — user action).
   * No-op if body missing or zero mass.
   */
  applyImpulse(
    rigidBody: RAPIER.RigidBody,
    impulse: THREE.Vector3,
    point?: THREE.Vector3,
  ): void {
    if (point) {
      rigidBody.applyImpulseAtPoint(
        { x: impulse.x, y: impulse.y, z: impulse.z },
        { x: point.x, y: point.y, z: point.z },
        true,
      );
    } else {
      rigidBody.applyImpulse(
        { x: impulse.x, y: impulse.y, z: impulse.z },
        true,
      );
    }
  }

  /**
   * Capsule for characters (kinematic position-based).
   * Prefer createPlayerController for full CCT (slopes/stairs/snap).
   * Uses player_capsule material (friction 0, groups, kinematic-fixed types).
   */
  addKinematicCapsule(
    halfHeight: number,
    radius: number,
    position: THREE.Vector3,
  ): RAPIER.RigidBody {
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        position.x,
        position.y + halfHeight + radius,
        position.z,
      ),
    );
    this.world.createCollider(
      applyColliderMaterial(
        RAPIER.ColliderDesc.capsule(halfHeight, radius),
        "player_capsule",
        rapierColliderBits(),
      ),
      rb,
    );
    return rb;
  }

  // ── Rapier Kinematic Character Controller (player) ─────────────────────

  /**
   * Create player CCT (kinematic capsule + move-and-slide).
   * feet = ground contact position (SI meters).
   */
  createPlayerController(
    feet: THREE.Vector3,
    opts: { id?: string; tuning?: CharacterControllerTuning } = {},
  ): PlayerControllerHandle {
    const id = opts.id ?? `player_${this.nextDyn++}`;
    // Remove previous with same id (respawn)
    const prev = this.players.get(id);
    if (prev) this.removePlayerController(id);

    const handle = createPlayerController(
      this.world,
      RAPIER,
      feet,
      opts.tuning ?? VOXEL_CCT,
      id,
    );
    this.players.set(id, handle);
    return handle;
  }

  getPlayerController(id: string): PlayerControllerHandle | undefined {
    return this.players.get(id);
  }

  /**
   * CCT step: wish horizontal direction (world XZ), jump, sprint.
   * Call once per fixed step (or after update()'s fixed accumulator).
   */
  movePlayer(
    id: string,
    wishDirXZ: { x: number; z: number },
    opts: { sprint?: boolean; jump?: boolean; dt?: number; speed?: number } = {},
  ): MovePlayerResult | null {
    const handle = this.players.get(id);
    if (!handle) return null;
    return movePlayerController(handle, wishDirXZ, {
      ...opts,
      dt: opts.dt ?? this.fixedStep,
    });
  }

  teleportPlayer(id: string, feet: THREE.Vector3): void {
    const handle = this.players.get(id);
    if (!handle) return;
    teleportPlayerController(handle, feet);
  }

  isPlayerGrounded(id: string): boolean {
    return this.players.get(id)?.grounded ?? false;
  }

  removePlayerController(id: string): void {
    const handle = this.players.get(id);
    if (!handle) return;
    disposePlayerController(this.world, handle);
    this.players.delete(id);
  }

  // ── Joints (impulse — fleet default for games) ─────────────────────────

  /**
   * Create an impulse joint between two rigid-bodies.
   * Anchors/axes in each body's local space. See jointPresets / RAPIER_JOINTS.md.
   *
   * Permanent rigid glue → prefer multi-collider on one body, not weld_fixed.
   * Motors auto-applied for hinge_motor / slide_motor roles.
   */
  createJoint(
    role: FleetJointRole,
    body1: RAPIER.RigidBody,
    body2: RAPIER.RigidBody,
    opts: BuildJointOpts & { id?: string; wakeUp?: boolean } = {},
  ): { id: string; joint: RAPIER.ImpulseJoint } {
    const { data, preset } = buildJointData(RAPIER.JointData, role, opts);
    const wake = opts.wakeUp ?? true;
    const joint = this.world.createImpulseJoint(
      data as RAPIER.JointData,
      body1,
      body2,
      wake,
    );
    if (preset.motor) {
      applyJointMotor(
        joint as unknown as {
          configureMotorVelocity(v: number, d: number): void;
          configureMotorPosition?(p: number, s: number, d: number): void;
          configureMotor?(p: number, v: number, s: number, d: number): void;
        },
        preset.motor,
      );
    }
    const id = opts.id ?? `joint_${this.nextDyn++}`;
    this.joints.set(id, { id, joint, approach: "impulse" });
    return { id, joint };
  }

  /**
   * Multibody joint (reduced coordinates) — tree topology only.
   * Prefer createJoint (impulse) for doors/breakables; use this for stable robotic arms.
   * See joint_constraints: reduced-coordinates approach.
   */
  createMultibodyJoint(
    role: FleetJointRole,
    body1: RAPIER.RigidBody,
    body2: RAPIER.RigidBody,
    opts: BuildJointOpts & { id?: string; wakeUp?: boolean } = {},
  ): { id: string; joint: RAPIER.MultibodyJoint } {
    const { data } = buildJointData(RAPIER.JointData, role, opts);
    const joint = this.world.createMultibodyJoint(
      data as RAPIER.JointData,
      body1,
      body2,
      opts.wakeUp ?? true,
    );
    const id = opts.id ?? `mjoint_${this.nextDyn++}`;
    // Track as multibody — remove via removeMultibodyJoint
    this.joints.set(id, {
      id,
      joint: joint as unknown as RAPIER.ImpulseJoint,
      approach: "multibody",
    });
    return { id, joint };
  }

  /**
   * Impulse joint used only to **close a multibody loop** (necklace pattern).
   * Official: loop-closing constraint between two multibody links.
   * Same API as createJoint — named for intent / code review clarity.
   */
  createLoopClosingJoint(
    role: FleetJointRole,
    bodyA: RAPIER.RigidBody,
    bodyB: RAPIER.RigidBody,
    opts: BuildJointOpts & { id?: string; wakeUp?: boolean } = {},
  ): { id: string; joint: RAPIER.ImpulseJoint } {
    return this.createJoint(role, bodyA, bodyB, {
      ...opts,
      id: opts.id ?? `loop_close_${this.nextDyn++}`,
    });
  }

  /**
   * Connect bodies in order as a chain (tree path).
   * - approach impulse: all createImpulseJoint
   * - approach multibody: all createMultibodyJoint (must stay a tree)
   * - closeLoop: after tree edges, impulse loop-closer bodies[n-1] → bodies[0]
   *
   * Necklace (5 pearls): createJointChain(pearls, "ragdoll_ball", { approach: "multibody", closeLoop: true })
   */
  createJointChain(
    bodies: RAPIER.RigidBody[],
    role: FleetJointRole,
    opts: BuildJointOpts & {
      approach?: "impulse" | "multibody";
      closeLoop?: boolean;
      /** Role for the loop-closing impulse joint (default same as role). */
      loopRole?: FleetJointRole;
      idPrefix?: string;
      wakeUp?: boolean;
    } = {},
  ): {
    strategy: JointAssemblyStrategy;
    treeIds: string[];
    loopClosingId: string | null;
  } {
    if (bodies.length < 2) {
      return { strategy: opts.approach ?? "impulse", treeIds: [], loopClosingId: null };
    }
    const approach = opts.approach ?? "impulse";
    const prefix = opts.idPrefix ?? "chain";
    const treeIds: string[] = [];
    const jointOpts: BuildJointOpts & { wakeUp?: boolean } = {
      anchor1: opts.anchor1,
      anchor2: opts.anchor2,
      axis: opts.axis,
      frame1: opts.frame1,
      frame2: opts.frame2,
      limits: opts.limits,
      springRest: opts.springRest,
      springStiffness: opts.springStiffness,
      springDamping: opts.springDamping,
      ropeLength: opts.ropeLength,
      wakeUp: opts.wakeUp,
    };

    for (let i = 0; i < bodies.length - 1; i++) {
      const id = `${prefix}_${i}_${i + 1}`;
      if (approach === "multibody") {
        this.createMultibodyJoint(role, bodies[i], bodies[i + 1], {
          ...jointOpts,
          id,
        });
      } else {
        this.createJoint(role, bodies[i], bodies[i + 1], { ...jointOpts, id });
      }
      treeIds.push(id);
    }

    let loopClosingId: string | null = null;
    let strategy: JointAssemblyStrategy = approach;
    if (opts.closeLoop && bodies.length >= 3) {
      // Official necklace plan: n-1 tree edges + impulse closer (n-1 → 0)
      const plan = planLoopClosingChain(bodies.length);
      strategy = plan.strategy;
      const edge = plan.loopClosingEdge!;
      const closer = this.createLoopClosingJoint(
        opts.loopRole ?? role,
        bodies[edge.i],
        bodies[edge.j],
        {
          ...jointOpts,
          id: `${prefix}_loop_${edge.i}_${edge.j}`,
        },
      );
      loopClosingId = closer.id;
    }

    return { strategy, treeIds, loopClosingId };
  }

  /**
   * Recommend impulse | multibody | hybrid (joint_constraints decision).
   * Does not create joints — pure policy helper.
   */
  recommendJointStrategy(input: SelectJointApproachInput): JointAssemblyStrategy {
    return selectJointApproach(input);
  }

  getJoint(id: string): RAPIER.ImpulseJoint | undefined {
    return this.joints.get(id)?.joint;
  }

  removeJoint(id: string, wakeUp = true): void {
    const tracked = this.joints.get(id);
    if (!tracked) return;
    if (tracked.approach === "multibody") {
      this.world.removeMultibodyJoint(
        tracked.joint as unknown as RAPIER.MultibodyJoint,
        wakeUp,
      );
    } else {
      this.world.removeImpulseJoint(tracked.joint, wakeUp);
    }
    this.joints.delete(id);
  }

  /** Motor velocity along free DOF (revolute rad/s, prismatic m/s). */
  setJointMotorVelocity(
    joint: RAPIER.ImpulseJoint,
    targetVel: number,
    damping = 0.5,
  ): void {
    const j = joint as unknown as {
      configureMotorVelocity?: (v: number, d: number) => void;
    };
    j.configureMotorVelocity?.(targetVel, damping);
  }

  /** Motor position target along free DOF. */
  setJointMotorPosition(
    joint: RAPIER.ImpulseJoint,
    targetPos: number,
    stiffness: number,
    damping: number,
  ): void {
    const j = joint as unknown as {
      configureMotorPosition?: (p: number, s: number, d: number) => void;
    };
    j.configureMotorPosition?.(targetPos, stiffness, damping);
  }

  get jointCount(): number {
    return this.joints.size;
  }

  // ── Scene queries (https://rapier.rs/docs/user_guides/javascript/scene_queries)

  /** Resolve role preset + overrides into solid/maxToi/filter. */
  private resolveSceneQuery(opts: SceneQueryOpts = {}): {
    solid: boolean;
    maxToi: number;
    filter: SceneQueryFilter;
  } {
    if (opts.role) {
      const q = sceneQueryFromRole(opts.role, opts);
      return { solid: q.solid, maxToi: q.maxToi, filter: q.filter };
    }
    return {
      solid: opts.solid ?? true,
      maxToi: opts.maxToi ?? 100,
      filter: {
        flags: opts.flags,
        groups: opts.groups,
        excludeCollider: opts.excludeCollider,
        excludeRigidBody: opts.excludeRigidBody,
        predicate: opts.predicate,
      },
    };
  }

  private applyFilterArgs(filter: SceneQueryFilter): [
    RAPIER.QueryFilterFlags | undefined,
    number | undefined,
    RAPIER.Collider | undefined,
    RAPIER.RigidBody | undefined,
    ((c: RAPIER.Collider) => boolean) | undefined,
  ] {
    const [flags, groups, exCol, exRb, pred] = expandQueryFilter(filter);
    return [
      flags as RAPIER.QueryFilterFlags | undefined,
      groups,
      exCol as RAPIER.Collider | undefined,
      exRb as RAPIER.RigidBody | undefined,
      pred as ((c: RAPIER.Collider) => boolean) | undefined,
    ];
  }

  /**
   * First ray hit. Third arg may be maxToi number (legacy) or SceneQueryOpts.
   * Prefer opts.role = "aim_bullet" | "ground_probe" | …
   */
  castRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxToiOrOpts: number | SceneQueryOpts = 100,
  ): RayHitResult | null {
    const opts: SceneQueryOpts =
      typeof maxToiOrOpts === "number"
        ? { maxToi: maxToiOrOpts }
        : maxToiOrOpts;
    const { solid, maxToi, filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRay(
      ray,
      maxToi,
      solid,
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
    if (!hit) return null;
    const p = ray.pointAt(hit.timeOfImpact);
    return {
      point: new THREE.Vector3(p.x, p.y, p.z),
      toi: hit.timeOfImpact,
      collider: hit.collider ?? null,
    };
  }

  /** First ray hit + surface normal (decals, reflect). */
  castRayAndGetNormal(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    opts: SceneQueryOpts = {},
  ): RayHitResult | null {
    const { solid, maxToi, filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      solid,
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
    if (!hit) return null;
    const p = ray.pointAt(hit.timeOfImpact);
    const n = hit.normal;
    return {
      point: new THREE.Vector3(p.x, p.y, p.z),
      toi: hit.timeOfImpact,
      normal: n ? new THREE.Vector3(n.x, n.y, n.z) : undefined,
      collider: hit.collider ?? null,
    };
  }

  /**
   * All ray hits. onHit return false to stop early.
   * Official: intersectionsWithRay callback.
   */
  castRayAll(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    opts: SceneQueryOpts & {
      onHit: (hit: RayHitResult) => boolean;
    },
  ): void {
    const { solid, maxToi, filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    this.world.intersectionsWithRay(
      ray,
      maxToi,
      solid,
      (intersect) => {
        const p = ray.pointAt(intersect.timeOfImpact);
        const n = intersect.normal;
        return opts.onHit({
          point: new THREE.Vector3(p.x, p.y, p.z),
          toi: intersect.timeOfImpact,
          normal: n ? new THREE.Vector3(n.x, n.y, n.z) : undefined,
          collider: intersect.collider ?? null,
        });
      },
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
  }

  /**
   * Sweep a cuboid (shape cast). More expensive than ray — CCT/dash/bumper.
   * shapeVel = travel direction * speed scale (toi scales with this vector).
   */
  castShapeCuboid(
    halfExtents: THREE.Vector3,
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    opts: SceneQueryOpts & {
      rotation?: { w: number; x: number; y: number; z: number };
      targetDistance?: number;
      stopAtPenetration?: boolean;
    } = {},
  ): {
    toi: number;
    collider: RAPIER.Collider | null;
  } | null {
    const { maxToi, filter } = this.resolveSceneQuery({
      role: opts.role ?? "player_cct_probe",
      ...opts,
    });
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const shape = new RAPIER.Cuboid(halfExtents.x, halfExtents.y, halfExtents.z);
    const rot = opts.rotation ?? { w: 1, x: 0, y: 0, z: 0 };
    const hit = this.world.castShape(
      { x: position.x, y: position.y, z: position.z },
      rot,
      { x: velocity.x, y: velocity.y, z: velocity.z },
      shape,
      opts.targetDistance ?? 0,
      maxToi,
      opts.stopAtPenetration ?? true,
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
    if (!hit) return null;
    // Rapier JS uses snake_case time_of_impact on ShapeCastHit
    return {
      toi: hit.time_of_impact,
      collider: hit.collider ?? null,
    };
  }

  /** Closest point on any collider (+ isInside when solid). */
  projectPoint(
    point: THREE.Vector3,
    opts: SceneQueryOpts = {},
  ): {
    point: THREE.Vector3;
    isInside: boolean;
    collider: RAPIER.Collider | null;
  } | null {
    const { solid, filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const proj = this.world.projectPoint(
      { x: point.x, y: point.y, z: point.z },
      solid,
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
    if (!proj) return null;
    return {
      point: new THREE.Vector3(proj.point.x, proj.point.y, proj.point.z),
      isInside: proj.isInside,
      collider: proj.collider ?? null,
    };
  }

  /** Every collider containing the point (zones / water). */
  intersectionsWithPoint(
    point: THREE.Vector3,
    opts: SceneQueryOpts & { onHit: (collider: RAPIER.Collider) => boolean },
  ): void {
    const { filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    this.world.intersectionsWithPoint(
      { x: point.x, y: point.y, z: point.z },
      (col) => opts.onHit(col),
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
  }

  /** True if any collider (after filters) contains the point. */
  pointInsideAny(point: THREE.Vector3, opts: SceneQueryOpts = {}): boolean {
    let found = false;
    this.intersectionsWithPoint(point, {
      ...opts,
      onHit: () => {
        found = true;
        return false; // stop
      },
    });
    return found;
  }

  /** Exact ball overlaps (AoE / harvest). Callback return false to stop. */
  intersectionsWithBall(
    center: THREE.Vector3,
    radius: number,
    opts: SceneQueryOpts & { onHit: (collider: RAPIER.Collider) => boolean },
  ): void {
    const { filter } = this.resolveSceneQuery({
      role: opts.role ?? "aoe_damage",
      ...opts,
    });
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const shape = new RAPIER.Ball(radius);
    this.world.intersectionsWithShape(
      { x: center.x, y: center.y, z: center.z },
      { w: 1, x: 0, y: 0, z: 0 },
      shape,
      (col) => opts.onHit(col),
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
  }

  /** Exact cuboid overlaps. */
  intersectionsWithCuboid(
    halfExtents: THREE.Vector3,
    position: THREE.Vector3,
    opts: SceneQueryOpts & {
      onHit: (collider: RAPIER.Collider) => boolean;
      rotation?: { w: number; x: number; y: number; z: number };
    },
  ): void {
    const { filter } = this.resolveSceneQuery(opts);
    const [flags, groups, exCol, exRb, pred] = this.applyFilterArgs(filter);
    const shape = new RAPIER.Cuboid(halfExtents.x, halfExtents.y, halfExtents.z);
    this.world.intersectionsWithShape(
      { x: position.x, y: position.y, z: position.z },
      opts.rotation ?? { w: 1, x: 0, y: 0, z: 0 },
      shape,
      (col) => opts.onHit(col),
      flags,
      groups,
      exCol,
      exRb,
      pred,
    );
  }

  /**
   * Broad-phase AABB candidates only (not exact shape tests).
   * Official: collidersWithAabbIntersectingAabb.
   */
  collidersWithAabb(
    center: THREE.Vector3,
    halfExtents: THREE.Vector3,
    onHit: (collider: RAPIER.Collider) => boolean,
  ): void {
    this.world.collidersWithAabbIntersectingAabb(
      { x: center.x, y: center.y, z: center.z },
      { x: halfExtents.x, y: halfExtents.y, z: halfExtents.z },
      (col) => onHit(col),
    );
  }

  /** Downward ground probe (ground_probe preset). */
  groundCheck(x: number, z: number, fromY = 400): number | null {
    const hit = this.castRay(
      new THREE.Vector3(x, fromY, z),
      new THREE.Vector3(0, -1, 0),
      { role: "ground_probe", maxToi: fromY + 50 },
    );
    return hit ? hit.point.y : null;
  }

  // ── Serialization (https://rapier.rs/docs/user_guides/javascript/serialization)

  /**
   * Binary snapshot of the complete Rapier world (`world.takeSnapshot()`).
   * Save to disk/network; restore with restoreSnapshot.
   * Does NOT include Three.js, CCT handles, or fleet id maps.
   */
  takeSnapshot(): Uint8Array {
    return this.world.takeSnapshot();
  }

  /**
   * Fleet envelope: Rapier bytes + meta (nextDyn, gravity, tags).
   * Use fleetSnapshotToJson for JSON/base64 saves.
   */
  takeFleetSnapshot(
    meta?: FleetPhysicsSnapshotMeta,
  ): FleetPhysicsSnapshotV1 {
    return packFleetSnapshot(this.takeSnapshot(), {
      nextDyn: this.nextDyn,
      gravityY: this.world.gravity?.y ?? PHYSICS_GRAVITY_Y,
      fixedDt: this.fixedStep,
      ...meta,
    });
  }

  /**
   * Replace this.world with World.restoreSnapshot(data).
   *
   * HARD:
   * - Same Rapier version as when snapshot was taken
   * - Old world is free()'d
   * - Clears authored / player CCT / joint maps (handles invalid)
   * - EventQueue listeners kept; re-create CCT + syncAuthoredColliders after
   * - PhysicsHooks kept and re-used on next step
   */
  restoreSnapshot(data: Uint8Array): void {
    const restored = RAPIER.World.restoreSnapshot(data);
    const old = this.world;

    // Dispose CCT on the *old* world before free (handles still valid)
    for (const id of [...this.players.keys()]) {
      try {
        this.removePlayerController(id);
      } catch {
        this.players.delete(id);
      }
    }
    // Joint / authored maps only hold handles into old world — drop without
    // removeJoint (would call into old world after we swap; free cleans WASM).
    this.authored.clear();
    this.joints.clear();
    this.wrapped.clear();
    this.wrapPassKeep = null;
    this.groundBody = null;
    this.terrainBody = null;
    this.terrainCollider = null;

    this.world = restored;
    try {
      old.free();
    } catch {
      // already freed / wasm edge
    }
  }

  /**
   * Restore from fleet envelope (binary rapier field).
   * Applies nextDyn from meta when present.
   */
  restoreFleetSnapshot(snap: FleetPhysicsSnapshotV1): void {
    this.restoreSnapshot(snap.rapier);
    if (snap.meta?.nextDyn != null) {
      this.nextDyn = snap.meta.nextDyn;
    }
  }

  /**
   * Fixed-step world advance (1/60).
   * Determinism: always the same step size; do not use variable frame dt alone.
   * When EventQueue is enabled, steps with queue + optional PhysicsHooks and drains events.
   */
  update(dt: number): void {
    this.accumulated += dt;
    // Cap spiral-of-death if tab was backgrounded
    let guard = 0;
    while (this.accumulated >= this.fixedStep && guard++ < 8) {
      this.stepWorld();
      this.accumulated -= this.fixedStep;
    }
    if (this.accumulated > this.fixedStep * 2) {
      this.accumulated = 0;
    }
    this.helper?.update();
  }

  get fixedDt(): number {
    return this.fixedStep;
  }

  get authoredCount(): number {
    return this.authored.size;
  }

  get playerCount(): number {
    return this.players.size;
  }

  dispose(scene?: THREE.Scene): void {
    if (this.helper) {
      scene?.remove(this.helper.group);
      this.helper.dispose();
      this.helper = null;
    }
    for (const id of [...this.players.keys()]) {
      this.removePlayerController(id);
    }
    // Remove joints before bodies they link
    for (const id of [...this.joints.keys()]) {
      this.removeJoint(id, false);
    }
    for (const [, b] of this.authored) {
      this.world.removeCollider(b.collider, true);
      this.world.removeRigidBody(b.rigidBody);
    }
    this.authored.clear();
    this.clearAllWrapped();
    if (this.groundBody) {
      this.world.removeRigidBody(this.groundBody);
      this.groundBody = null;
    }
    if (this.terrainBody) {
      this.world.removeRigidBody(this.terrainBody);
      this.terrainBody = null;
      this.terrainCollider = null;
    }
    this.collisionListeners = [];
    this.contactForceListeners = [];
    this.physicsHooks = null;
    if (this.eventQueue) {
      this.eventQueue.free();
      this.eventQueue = null;
    }
    this.world.free();
  }
}
