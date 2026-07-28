/**
 * Cannonball VFX — trail + muzzle flash + water splash / impact spark.
 * Used by VoxelEngine.fireCannon / updateProjectiles (kind: "cannon").
 * Showcase feel from "Pirates in the sea" without custom shaders per-ball.
 */
import * as THREE from "three";

const MAX_TRAILS = 48;
const MAX_SPLASHES = 24;

export type CannonVfxKind = "muzzle" | "splash" | "impact" | "trail";

export interface CannonTrail {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export interface CannonSplash {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  grow: number;
}

const ballGeo = new THREE.SphereGeometry(0.28, 10, 10);
const ballMat = new THREE.MeshStandardMaterial({
  color: 0x2a2a30,
  metalness: 0.75,
  roughness: 0.4,
  emissive: 0x111114,
  emissiveIntensity: 0.15,
});

const trailGeo = new THREE.SphereGeometry(0.08, 6, 6);
const trailMat = new THREE.MeshBasicMaterial({
  color: 0x8899aa,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});

const splashGeo = new THREE.RingGeometry(0.15, 0.55, 16);
const splashMat = new THREE.MeshBasicMaterial({
  color: 0xa8d4ff,
  transparent: true,
  opacity: 0.7,
  side: THREE.DoubleSide,
  depthWrite: false,
});

const impactGeo = new THREE.SphereGeometry(0.2, 8, 8);
const impactMat = new THREE.MeshBasicMaterial({
  color: 0xffaa44,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});

/** Shared dark iron ball mesh for cannon projectiles. */
export function createCannonballMesh(): THREE.Mesh {
  const m = new THREE.Mesh(ballGeo, ballMat.clone());
  m.castShadow = true;
  m.renderOrder = 998;
  m.userData.cannonball = true;
  return m;
}

export class CannonVfxSystem {
  private scene: THREE.Scene;
  private trails: CannonTrail[] = [];
  private splashes: CannonSplash[] = [];
  private trailClock = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** Muzzle flash puff at barrel. */
  spawnMuzzle(pos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      impactGeo,
      impactMat.clone(),
    );
    mesh.position.copy(pos);
    mesh.scale.setScalar(0.6);
    this.scene.add(mesh);
    this.splashes.push({
      mesh,
      life: 0,
      maxLife: 0.18,
      grow: 2.8,
    });
    // smoke ring
    const ring = new THREE.Mesh(splashGeo, splashMat.clone());
    ring.position.copy(pos);
    ring.rotation.x = -Math.PI / 2;
    (ring.material as THREE.MeshBasicMaterial).color.setHex(0x888888);
    this.scene.add(ring);
    this.splashes.push({
      mesh: ring,
      life: 0,
      maxLife: 0.35,
      grow: 3.5,
    });
  }

  /** Smoke trail segment behind a flying ball (call each frame while live). */
  maybeTrail(pos: THREE.Vector3, dt: number): void {
    this.trailClock += dt;
    if (this.trailClock < 0.04) return;
    this.trailClock = 0;
    if (this.trails.length >= MAX_TRAILS) {
      const old = this.trails.shift();
      if (old) {
        this.scene.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose?.();
      }
    }
    const mesh = new THREE.Mesh(trailGeo, trailMat.clone());
    mesh.position.copy(pos);
    mesh.position.y += 0.05;
    this.scene.add(mesh);
    this.trails.push({ mesh, life: 0, maxLife: 0.45 });
  }

  /** Water splash ring + vertical spray. */
  spawnSplash(pos: THREE.Vector3, waterY: number): void {
    const y = waterY + 0.05;
    const ring = new THREE.Mesh(splashGeo, splashMat.clone());
    ring.position.set(pos.x, y, pos.z);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    this.splashes.push({ mesh: ring, life: 0, maxLife: 0.55, grow: 4.2 });

    // spray droplets
    for (let i = 0; i < 5; i++) {
      const drop = new THREE.Mesh(
        trailGeo,
        new THREE.MeshBasicMaterial({
          color: 0xc8e8ff,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        }),
      );
      drop.position.set(
        pos.x + (Math.random() - 0.5) * 0.4,
        y + 0.1,
        pos.z + (Math.random() - 0.5) * 0.4,
      );
      drop.userData.vy = 2.5 + Math.random() * 3;
      drop.userData.vx = (Math.random() - 0.5) * 2;
      drop.userData.vz = (Math.random() - 0.5) * 2;
      this.scene.add(drop);
      this.splashes.push({ mesh: drop, life: 0, maxLife: 0.7, grow: 0 });
    }
  }

  /** Land / hull impact spark. */
  spawnImpact(pos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(impactGeo, impactMat.clone());
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.splashes.push({ mesh, life: 0, maxLife: 0.22, grow: 3.2 });
  }

  update(dt: number): void {
    // trails fade
    const aliveT: CannonTrail[] = [];
    for (const t of this.trails) {
      t.life += dt;
      const u = t.life / t.maxLife;
      const mat = t.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.55 * (1 - u);
      t.mesh.scale.setScalar(1 + u * 1.5);
      if (t.life >= t.maxLife) {
        this.scene.remove(t.mesh);
        mat.dispose();
      } else {
        aliveT.push(t);
      }
    }
    this.trails = aliveT;

    const aliveS: CannonSplash[] = [];
    for (const s of this.splashes) {
      s.life += dt;
      const u = Math.min(1, s.life / s.maxLife);
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      if (s.grow > 0) {
        const sc = 0.4 + u * s.grow;
        s.mesh.scale.set(sc, sc, sc);
      }
      // droplet ballistic
      if (s.mesh.userData.vy != null) {
        s.mesh.userData.vy -= 12 * dt;
        s.mesh.position.x += (s.mesh.userData.vx ?? 0) * dt;
        s.mesh.position.y += s.mesh.userData.vy * dt;
        s.mesh.position.z += (s.mesh.userData.vz ?? 0) * dt;
      }
      mat.opacity = Math.max(0, (1 - u) * 0.75);
      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        mat.dispose();
      } else {
        aliveS.push(s);
      }
    }
    this.splashes = aliveS;
    // hard caps
    while (this.splashes.length > MAX_SPLASHES) {
      const s = this.splashes.shift()!;
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose?.();
    }
  }

  dispose(): void {
    for (const t of this.trails) {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose?.();
    }
    for (const s of this.splashes) {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose?.();
    }
    this.trails = [];
    this.splashes = [];
  }
}
