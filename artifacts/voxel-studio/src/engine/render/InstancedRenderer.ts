import * as THREE from "three";

// ---------------------------------------------------------------------------
// InstancedRenderer — draws many repeated entities/props in a handful of draw
// calls, with frustum + distance culling, distance LOD, and update throttling.
// ---------------------------------------------------------------------------
// Future creature/prop systems register a "kind" (shared geometry + material,
// optionally several LOD tiers), then add lightweight logical handles. Every
// frame `update(camera)` runs ONE pass over the handles: it culls anything out
// of the frustum or past `cullDistance`, picks the LOD tier for the distance,
// packs the survivors into the matching tier's InstancedMesh, and assigns each a
// throttle "band" (how often its AI/animation should tick). Off-screen / far
// entities land in the highest band so callers can cheaply skip their per-frame
// work — see `shouldTick`.
//
// All GPU resources are created with the kind's shared geometry/material; the
// InstancedMeshes themselves are owned here and freed on dispose().
// ---------------------------------------------------------------------------

/** 0 = update every frame (near), rising = update less often, 3 = culled (skip). */
export type ThrottleBand = 0 | 1 | 2 | 3;

export interface LodTier {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  /** Use this tier while camera distance <= maxDistance. Last tier: Infinity. */
  maxDistance: number;
}

export interface KindDef {
  id: string;
  /** LOD tiers ordered near → far (ascending maxDistance). At least one. */
  tiers: LodTier[];
  /** Initial per-tier instance capacity (grows automatically). */
  capacity?: number;
  castShadow?: boolean;
  /** Distance past which instances are culled entirely. Default 120. */
  cullDistance?: number;
  /** Approx bounding radius for frustum tests; auto from geometry if omitted. */
  boundingRadius?: number;
}

export interface AddOptions {
  position: THREE.Vector3;
  quaternion?: THREE.Quaternion;
  scale?: THREE.Vector3 | number;
  color?: THREE.Color | number;
}

export interface RenderStats {
  total: number;
  visible: number;
  drawCalls: number;
}

interface Instance {
  handle: number;
  kind: Kind;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
  color: THREE.Color | null;
  band: ThrottleBand;
  visible: boolean;
  /** Chosen LOD tier this frame (valid only when visible). */
  tier: number;
}

interface TierMesh {
  mesh: THREE.InstancedMesh;
  capacity: number;
}

interface Kind {
  def: KindDef;
  tiers: TierMesh[];
  cullDistance: number;
  boundingRadius: number;
  useColor: boolean;
  /** Per-tier scratch counters reused each frame (no per-frame allocation). */
  need: number[];
  cursor: number[];
}

// Band distance thresholds as fractions of cullDistance.
const BAND_NEAR = 0.35;
const BAND_MID = 0.65;
// Frames skipped per band (band 0 every frame, 1 every 2, 2 every 4).
const BAND_INTERVAL: Record<ThrottleBand, number> = { 0: 1, 1: 2, 2: 4, 3: Infinity };

export class InstancedRenderer {
  readonly group = new THREE.Group();
  private kinds = new Map<string, Kind>();
  private instances = new Map<number, Instance>();
  private nextHandle = 1;

  // Scratch — reused every frame, never allocate in the loop.
  private frustum = new THREE.Frustum();
  private projScreen = new THREE.Matrix4();
  private camPos = new THREE.Vector3();
  private sphere = new THREE.Sphere();
  private mat4 = new THREE.Matrix4();
  private stats: RenderStats = { total: 0, visible: 0, drawCalls: 0 };

  constructor(scene: THREE.Scene) {
    this.group.name = "instanced";
    scene.add(this.group);
  }

  registerKind(def: KindDef): void {
    if (this.kinds.has(def.id)) throw new Error(`kind "${def.id}" already registered`);
    if (def.tiers.length === 0) throw new Error(`kind "${def.id}" needs at least one LOD tier`);
    const capacity = Math.max(1, def.capacity ?? 256);
    const useColor = false;
    const tiers: TierMesh[] = def.tiers.map((tier) =>
      this.makeTier(tier, capacity, def.castShadow ?? false),
    );
    let boundingRadius = def.boundingRadius ?? 0;
    if (!boundingRadius) {
      const geo = def.tiers[0].geometry;
      geo.computeBoundingSphere();
      boundingRadius = geo.boundingSphere?.radius ?? 1;
    }
    this.kinds.set(def.id, {
      def,
      tiers,
      cullDistance: def.cullDistance ?? 120,
      boundingRadius,
      useColor,
      need: new Array(def.tiers.length).fill(0),
      cursor: new Array(def.tiers.length).fill(0),
    });
  }

  private makeTier(tier: LodTier, capacity: number, castShadow: boolean): TierMesh {
    const mesh = new THREE.InstancedMesh(tier.geometry, tier.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = castShadow;
    mesh.frustumCulled = false; // we cull per-instance ourselves
    mesh.count = 0;
    this.group.add(mesh);
    return { mesh, capacity };
  }

  add(kindId: string, opts: AddOptions): number {
    const kind = this.kinds.get(kindId);
    if (!kind) throw new Error(`unknown kind "${kindId}"`);
    const handle = this.nextHandle++;
    const scale =
      typeof opts.scale === "number"
        ? new THREE.Vector3(opts.scale, opts.scale, opts.scale)
        : (opts.scale?.clone() ?? new THREE.Vector3(1, 1, 1));
    const color =
      opts.color === undefined
        ? null
        : opts.color instanceof THREE.Color
          ? opts.color.clone()
          : new THREE.Color(opts.color);
    if (color && !kind.useColor) this.enableColor(kind);
    this.instances.set(handle, {
      handle,
      kind,
      position: opts.position.clone(),
      quaternion: opts.quaternion?.clone() ?? new THREE.Quaternion(),
      scale,
      color,
      band: 0,
      visible: false,
      tier: 0,
    });
    return handle;
  }

  private enableColor(kind: Kind): void {
    kind.useColor = true;
    for (const t of kind.tiers) {
      if (!t.mesh.instanceColor) {
        t.mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(t.capacity * 3),
          3,
        );
        t.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
    }
  }

  setTransform(
    handle: number,
    position?: THREE.Vector3,
    quaternion?: THREE.Quaternion,
    scale?: THREE.Vector3 | number,
  ): void {
    const inst = this.instances.get(handle);
    if (!inst) return;
    if (position) inst.position.copy(position);
    if (quaternion) inst.quaternion.copy(quaternion);
    if (scale !== undefined) {
      if (typeof scale === "number") inst.scale.set(scale, scale, scale);
      else inst.scale.copy(scale);
    }
  }

  setColor(handle: number, color: THREE.Color | number): void {
    const inst = this.instances.get(handle);
    if (!inst) return;
    if (!inst.kind.useColor) this.enableColor(inst.kind);
    if (!inst.color) inst.color = new THREE.Color();
    if (color instanceof THREE.Color) inst.color.copy(color);
    else inst.color.set(color);
  }

  remove(handle: number): void {
    this.instances.delete(handle);
  }

  /** Throttle band for an instance (3 = culled). */
  band(handle: number): ThrottleBand {
    return this.instances.get(handle)?.band ?? 3;
  }

  /** Whether an instance should run its AI/animation tick this frame. */
  shouldTick(handle: number, frame: number): boolean {
    const band = this.instances.get(handle)?.band ?? 3;
    const interval = BAND_INTERVAL[band];
    if (!Number.isFinite(interval)) return false;
    return frame % interval === 0;
  }

  /**
   * Cull, choose LOD, pack instances into the InstancedMeshes, assign bands.
   * Call once per frame before rendering.
   */
  update(camera: THREE.Camera): void {
    this.projScreen.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.projScreen);
    camera.getWorldPosition(this.camPos);

    // Reset per-tier "need" tallies (in-place, no allocation).
    for (const kind of this.kinds.values()) kind.need.fill(0);

    // Pass A — cull, choose LOD tier + throttle band, tally how many each tier
    // needs. No GPU writes yet, so growth can happen cleanly afterward.
    let visible = 0;
    for (const inst of this.instances.values()) {
      const kind = inst.kind;
      const maxScale = Math.max(inst.scale.x, inst.scale.y, inst.scale.z);
      const dist = this.camPos.distanceTo(inst.position);

      if (dist > kind.cullDistance) {
        inst.visible = false;
        inst.band = 3;
        continue;
      }
      this.sphere.center.copy(inst.position);
      this.sphere.radius = kind.boundingRadius * maxScale;
      if (!this.frustum.intersectsSphere(this.sphere)) {
        inst.visible = false;
        inst.band = 3;
        continue;
      }

      const frac = dist / kind.cullDistance;
      inst.band = frac <= BAND_NEAR ? 0 : frac <= BAND_MID ? 1 : 2;
      inst.visible = true;
      visible++;

      let tierIndex = kind.tiers.length - 1;
      for (let i = 0; i < kind.def.tiers.length; i++) {
        if (dist <= kind.def.tiers[i].maxDistance) {
          tierIndex = i;
          break;
        }
      }
      inst.tier = tierIndex;
      kind.need[tierIndex]++;
    }

    // Grow any tier that can't hold this frame's count, then reset write cursors.
    // Growth happens before any matrix is written, so nothing is corrupted.
    for (const kind of this.kinds.values()) {
      for (let i = 0; i < kind.tiers.length; i++) {
        if (kind.need[i] > kind.tiers[i].capacity) this.growTier(kind, i, kind.need[i]);
        kind.cursor[i] = 0;
      }
    }

    // Pass B — pack visible instances into their tier's InstancedMesh.
    for (const inst of this.instances.values()) {
      if (!inst.visible) continue;
      const kind = inst.kind;
      const tier = kind.tiers[inst.tier];
      const slot = kind.cursor[inst.tier]++;
      this.mat4.compose(inst.position, inst.quaternion, inst.scale);
      tier.mesh.setMatrixAt(slot, this.mat4);
      if (inst.color && tier.mesh.instanceColor) tier.mesh.setColorAt(slot, inst.color);
    }

    // Commit per-tier counts + buffer updates.
    let drawCalls = 0;
    for (const kind of this.kinds.values()) {
      for (let i = 0; i < kind.tiers.length; i++) {
        const tier = kind.tiers[i];
        tier.mesh.count = kind.cursor[i];
        tier.mesh.instanceMatrix.needsUpdate = true;
        if (tier.mesh.instanceColor) tier.mesh.instanceColor.needsUpdate = true;
        if (kind.cursor[i] > 0) drawCalls++;
      }
    }

    this.stats.total = this.instances.size;
    this.stats.visible = visible;
    this.stats.drawCalls = drawCalls;
  }

  /** Grow a tier's InstancedMesh capacity (doubles until it fits minCapacity).
   *  Called before any writes this frame, so no instance data needs migrating. */
  private growTier(kind: Kind, tierIndex: number, minCapacity: number): void {
    const old = kind.tiers[tierIndex];
    let newCap = old.capacity;
    while (newCap < minCapacity) newCap *= 2;
    const def = kind.def.tiers[tierIndex];
    const mesh = new THREE.InstancedMesh(def.geometry, def.material, newCap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = kind.def.castShadow ?? false;
    mesh.frustumCulled = false;
    mesh.count = 0;
    if (kind.useColor) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(newCap * 3),
        3,
      );
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.group.remove(old.mesh);
    old.mesh.dispose();
    this.group.add(mesh);
    kind.tiers[tierIndex] = { mesh, capacity: newCap };
  }

  getStats(): RenderStats {
    return this.stats;
  }

  /** Remove every instance but keep registered kinds. */
  clearInstances(): void {
    this.instances.clear();
    for (const kind of this.kinds.values()) {
      for (const tier of kind.tiers) tier.mesh.count = 0;
    }
  }

  dispose(): void {
    for (const kind of this.kinds.values()) {
      for (const tier of kind.tiers) {
        this.group.remove(tier.mesh);
        tier.mesh.dispose();
      }
    }
    this.kinds.clear();
    this.instances.clear();
    this.group.parent?.remove(this.group);
  }
}
