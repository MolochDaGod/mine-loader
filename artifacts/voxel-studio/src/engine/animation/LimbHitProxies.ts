import * as THREE from "three";
import type { AnimatedCharacter, LimbAttachment } from "./AnimationSystem";

// ---------------------------------------------------------------------------
// Limb hit-proxies — animation-coupled secondary raycast targets for limbs.
// ---------------------------------------------------------------------------
// A skinned humanoid's main hit-proxy is a single capsule/box on the torso. A
// swung, lunged or outstretched arm reaches OUTSIDE that capsule, so shots that
// visually connect with the extended arm/weapon miss. This attaches one small
// invisible sphere per arm bone and moves it with the LIVE bone every frame, so
// each proxy sits wherever its limb currently is — out at the hand during a
// swing, tucked at the side when idle (never a hitbox over empty air).
//
// The spheres are plain Meshes parented to the owner's group; combat raycasts
// them non-recursively just like the torso capsule (Mesh.raycast ignores
// material.visible, so an invisible material still registers hits). This class
// owns ONLY its proxy meshes + their shared geo/material — never the model, the
// skeleton, or any shared GPU resource owned by the AssetManager.
// ---------------------------------------------------------------------------

export class LimbHitProxies {
  private geo = new THREE.SphereGeometry(1, 8, 6);
  private mat = new THREE.MeshBasicMaterial({ visible: false });
  private proxies: { mesh: THREE.Mesh; att: LimbAttachment }[] = [];
  private built = false;
  private disposed = false;

  constructor(
    private parent: THREE.Object3D,
    private anim: AnimatedCharacter,
  ) {}

  /** The raycastable proxy meshes (empty until the model has loaded/built). */
  get meshes(): THREE.Mesh[] {
    return this.proxies.map((p) => p.mesh);
  }

  /** True when `obj` is one of these limb proxies. */
  has(obj: THREE.Object3D): boolean {
    return this.proxies.some((p) => p.mesh === obj);
  }

  /**
   * Build the proxies once the model is ready (idempotent — safe to call every
   * frame). A rig without limb bones yields no proxies.
   */
  ensure(): void {
    if (this.built || this.disposed || !this.anim.ready) return;
    this.built = true;
    for (const att of this.anim.getLimbAttachments()) {
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.scale.setScalar(att.radius);
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.proxies.push({ mesh, att });
    }
  }

  /** Move each proxy to its bone's current (animated) world position. The bone's
   *  world matrix is refreshed from the live local pose set by the mixer. */
  update(): void {
    for (const p of this.proxies) {
      p.att.bone.updateWorldMatrix(true, false);
      p.mesh.position.copy(p.att.localTip).applyMatrix4(p.att.bone.matrixWorld);
    }
  }

  /** Remove the proxy meshes from the scene and free this instance's geo/material. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const p of this.proxies) this.parent.remove(p.mesh);
    this.proxies = [];
    this.geo.dispose();
    this.mat.dispose();
  }
}
