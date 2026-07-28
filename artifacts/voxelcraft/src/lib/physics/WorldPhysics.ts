/**
 * WorldPhysics — Rapier world physics for Mine-Loader / voxelcraft worlds.
 *
 * Fleet SSOT (with GrudgeBuilder Island3D PhysicsWorld):
 *   - One Rapier World, 60Hz fixed step, SI meters
 *   - Authored editor colliders → fixed cuboids
 *   - Optional ground plane under spawn
 *   - RapierHelper debug wires (editor / ?physicsDebug=1)
 *
 * Voxel solidAtCell remains the primary locomotion filter; Rapier owns
 * authored boxes + future dynamic props / capsules.
 */
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import type { ColliderObject } from "../editorTypes";
import { RapierHelper, wantPhysicsDebug } from "./RapierHelper";

export interface WorldPhysicsConfig {
  gravity?: number;
  /** Infinite ground plane at this Y (default 0). Null = no plane. */
  groundY?: number | null;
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
  private accumulated = 0;
  private readonly fixedStep = 1 / 60;
  private nextDyn = 0;

  private constructor(world: RAPIER.World) {
    this.world = world;
  }

  static async create(config: WorldPhysicsConfig = {}): Promise<WorldPhysics> {
    await RAPIER.init();
    const g = config.gravity ?? -30;
    const world = new RAPIER.World({ x: 0, y: g, z: 0 });
    const phys = new WorldPhysics(world);
    if (config.groundY !== null) {
      phys.setGroundPlane(config.groundY ?? 0);
    }
    return phys;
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
    // Thin cuboid as ground slab
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfExtent, 0.25, halfExtent)
        .setFriction(1.0)
        .setRestitution(0),
      body,
    );
    this.groundBody = body;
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
      if (existing) {
        existing.rigidBody.setTranslation({ x: c.pos.x, y: c.pos.y, z: c.pos.z }, true);
        // Rebuild collider if size changed (simple always-rebuild path)
        this.world.removeCollider(existing.collider, true);
        const col = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.8).setRestitution(0),
          existing.rigidBody,
        );
        existing.collider = col;
      } else {
        const rb = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(c.pos.x, c.pos.y, c.pos.z),
        );
        const col = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.8).setRestitution(0),
          rb,
        );
        this.authored.set(c.id, { id: c.id, rigidBody: rb, collider: col });
      }
    }
  }

  /** Dynamic ball (debris / thrown) — returns body id */
  addDynamicBall(
    radius: number,
    position: THREE.Vector3,
    velocity?: THREE.Vector3,
  ): string {
    const id = `dyn_ball_${this.nextDyn++}`;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setLinvel(velocity?.x ?? 0, velocity?.y ?? 0, velocity?.z ?? 0)
        .setLinearDamping(0.2),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(radius).setFriction(0.5).setRestitution(0.25).setDensity(1),
      rb,
    );
    return id;
  }

  /** Capsule for characters (kinematic position-based) */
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
      RAPIER.ColliderDesc.capsule(halfHeight, radius)
        .setFriction(0.6)
        .setRestitution(0),
      rb,
    );
    return rb;
  }

  castRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxToi = 100,
  ): { point: THREE.Vector3; toi: number } | null {
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRay(ray, maxToi, true);
    if (!hit) return null;
    const p = ray.pointAt(hit.timeOfImpact);
    return {
      point: new THREE.Vector3(p.x, p.y, p.z),
      toi: hit.timeOfImpact,
    };
  }

  groundCheck(x: number, z: number, fromY = 400): number | null {
    const hit = this.castRay(
      new THREE.Vector3(x, fromY, z),
      new THREE.Vector3(0, -1, 0),
      fromY + 50,
    );
    return hit ? hit.point.y : null;
  }

  update(dt: number): void {
    this.accumulated += dt;
    while (this.accumulated >= this.fixedStep) {
      this.world.step();
      this.accumulated -= this.fixedStep;
    }
    this.helper?.update();
  }

  get authoredCount(): number {
    return this.authored.size;
  }

  dispose(scene?: THREE.Scene): void {
    if (this.helper) {
      scene?.remove(this.helper.group);
      this.helper.dispose();
      this.helper = null;
    }
    for (const [, b] of this.authored) {
      this.world.removeCollider(b.collider, true);
      this.world.removeRigidBody(b.rigidBody);
    }
    this.authored.clear();
    if (this.groundBody) {
      this.world.removeRigidBody(this.groundBody);
      this.groundBody = null;
    }
    this.world.free();
  }
}
