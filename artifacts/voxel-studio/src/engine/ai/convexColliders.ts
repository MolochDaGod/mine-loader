import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import type { EntityModels } from "../assets/EntityModels";

// ---------------------------------------------------------------------------
// Convex-hull hit colliders — accurate, mesh-derived, cached per model.
// ---------------------------------------------------------------------------
// Crude capsule/box proxies over-cover thin limbs and under-cover broad bodies.
// This module derives a tight convex hull from a model's ACTUAL merged geometry
// (the same unit-height position buffer EntityModels bakes for instancing) so a
// shootable creature's raycast proxy matches its silhouette far better. Hulls
// are:
//   - built once per model URL and CACHED (the geometry is shared across every
//     creature using that model — never disposed per-entity, only by dispose()),
//   - recentered on their own bounding-box centre and normalized to unit height,
//     so a consumer can position the proxy at the body centre and scale it by the
//     creature's bodyHeight (uniform scale preserves the model's aspect),
//   - point-capped before hull construction (ConvexHull is O(n log n); models can
//     carry thousands of verts) to keep build cost bounded.
//
// Identity: every hittable object already carries a stable THREE uuid. The
// `HitIndex` keys those uuids to their Hittable so the CombatSystem can resolve
// "what did this ray hit?" in O(1) instead of a linear scan — additive, the
// owner-based AoE dedupe and limb proxies are untouched.
//
// Imports are `three` + a type-only EntityModels handle; nothing from Engine.
// ---------------------------------------------------------------------------

/** Upper bound on input points fed to ConvexHull per model (evenly subsampled).
 *  A few hundred points already capture a creature silhouette; more only slows
 *  the one-time build. */
const MAX_HULL_POINTS = 256;

/** Minimum distinct points needed to form a 3D hull. */
const MIN_HULL_POINTS = 4;

/**
 * Build a unit-height convex hull geometry from a merged position buffer.
 * Returns null when the geometry is too sparse/degenerate to hull. The result is
 * recentred on its bbox centre and scaled so its height is 1.
 */
export function buildConvexHull(merged: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const pos = merged.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!pos || pos.count < MIN_HULL_POINTS) return null;

  const stride = Math.max(1, Math.floor(pos.count / MAX_HULL_POINTS));
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i += stride) {
    points.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  if (points.length < MIN_HULL_POINTS) return null;

  let hull: THREE.BufferGeometry;
  try {
    hull = new ConvexGeometry(points);
  } catch {
    // ConvexHull throws on coplanar/degenerate input — fall back to no hull.
    return null;
  }
  const hp = hull.getAttribute("position");
  if (!hp || hp.count < MIN_HULL_POINTS) {
    hull.dispose();
    return null;
  }

  hull.computeBoundingBox();
  const box = hull.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const height = size.y > 1e-4 ? size.y : 1;
  // Recentre on the bbox centre, then normalize to unit height.
  hull.translate(-center.x, -center.y, -center.z);
  hull.scale(1 / height, 1 / height, 1 / height);
  hull.computeBoundingBox();
  return hull;
}

/**
 * Per-model convex-hull cache. Hulls are keyed by the EntityModels URL so every
 * creature sharing a model shares one geometry. Returns null until the model is
 * loaded (buildMergedGeometry resolves) or when the mesh can't be hulled.
 */
export class ConvexColliderCache {
  private readonly cache = new Map<string, THREE.BufferGeometry | null>();

  constructor(private readonly models: EntityModels) {}

  /** Get (building + caching on first call) the unit-height hull for a model URL.
   *  A cached `null` means "tried and could not hull" — we don't retry. */
  hull(url: string): THREE.BufferGeometry | null {
    const cached = this.cache.get(url);
    if (cached !== undefined) return cached;
    const merged = this.models.buildMergedGeometry(url);
    if (!merged) return null; // not loaded yet — leave uncached so we retry later
    const hull = buildConvexHull(merged);
    this.cache.set(url, hull);
    return hull;
  }

  dispose(): void {
    for (const g of this.cache.values()) g?.dispose();
    this.cache.clear();
  }
}

/**
 * A stable-UUID index from a hittable's object to the hittable itself, rebuilt
 * per shot from the live `extra` list. Lets the CombatSystem answer "which
 * hittable owns the object this ray struck?" by `object.uuid` in O(1). Limb
 * proxies and the body proxy all index to their own entry; owner-based dedupe
 * still happens downstream via each entry's `owner`.
 */
export function indexHittables<H extends { object: THREE.Object3D }>(
  extra: H[],
): Map<string, H> {
  const map = new Map<string, H>();
  for (const h of extra) map.set(h.object.uuid, h);
  return map;
}
