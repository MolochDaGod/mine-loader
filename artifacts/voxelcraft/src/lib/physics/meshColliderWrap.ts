/**
 * Mesh → Rapier collider wrap helpers (same idea as three.js heightfield terrain:
 * visual mesh + matching physics shape).
 *
 * Prefer:
 *  - capsule  → characters / NPCs / bosses (SI humanoid)
 *  - cuboid   → buildings, props, harvestables (AABB from mesh)
 *  - sensor   → harvest swing targets / triggers
 *  - trimesh  → fixed buildings only, low poly (never dynamic)
 *
 * Official: https://rapier.rs/docs/user_guides/javascript/colliders
 * three.js pattern: https://threejs.org/examples/#physics_rapier_terrain
 */

import * as THREE from "three";
import type { FleetColliderRole } from "./colliderPresets";

export type MeshWrapKind = "cuboid" | "capsule" | "sensor_cuboid" | "trimesh";

export type MeshWrapRole =
  | "building"
  | "prop"
  | "harvestable"
  | "npc"
  | "boss"
  | "player"
  | "debris";

export type MeshAabbMeasure = {
  /** World-space center of AABB */
  center: THREE.Vector3;
  /** Half-extents (world) */
  half: THREE.Vector3;
  /** Full height of AABB */
  height: number;
  /** Suggested capsule radius (XZ) */
  radius: number;
  /** Capsule half-height (cylinder section) for ~full AABB height */
  capsuleHalfHeight: number;
  /** Min Y (feet / base) */
  minY: number;
  ok: boolean;
};

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/**
 * Measure world AABB of a holder (call after updateWorldMatrix).
 * Padding slightly larger for forgiving contact (harvest best practice).
 */
export function measureWorldAabb(
  root: THREE.Object3D,
  padding = 0.05,
): MeshAabbMeasure {
  root.updateWorldMatrix(true, true);
  _box.setFromObject(root);
  if (_box.isEmpty()) {
    return {
      center: new THREE.Vector3(),
      half: new THREE.Vector3(0.3, 0.9, 0.3),
      height: 1.8,
      radius: 0.3,
      capsuleHalfHeight: 0.55,
      minY: 0,
      ok: false,
    };
  }
  _box.getCenter(_center);
  _box.getSize(_size);
  const hx = Math.max(0.08, _size.x * 0.5 + padding);
  const hy = Math.max(0.08, _size.y * 0.5 + padding);
  const hz = Math.max(0.08, _size.z * 0.5 + padding);
  const height = Math.max(0.4, _size.y + padding * 2);
  // Capsule: radius from XZ, halfH so 2*r + 2*halfH ≈ height
  let radius = Math.max(0.12, Math.min(hx, hz) * 0.9);
  let capsuleHalfHeight = Math.max(0.1, (height - 2 * radius) * 0.5);
  if (capsuleHalfHeight < 0.08) {
    radius = Math.min(radius, height * 0.35);
    capsuleHalfHeight = Math.max(0.08, (height - 2 * radius) * 0.5);
  }
  return {
    center: _center.clone(),
    half: new THREE.Vector3(hx, hy, hz),
    height,
    radius,
    capsuleHalfHeight,
    minY: _box.min.y,
    ok: true,
  };
}

/** Default wrap shape for a gameplay role. */
export function wrapKindForRole(role: MeshWrapRole): MeshWrapKind {
  switch (role) {
    case "player":
    case "npc":
    case "boss":
      return "capsule";
    case "harvestable":
      return "sensor_cuboid"; // swing hits; solid optional via preferSolid
    case "building":
      return "cuboid"; // use trimesh only when explicitly requested
    case "debris":
      return "cuboid";
    case "prop":
    default:
      return "cuboid";
  }
}

/** Fleet material role for contact / groups. */
export function materialForWrapRole(
  role: MeshWrapRole,
  kind: MeshWrapKind,
): FleetColliderRole {
  if (kind === "sensor_cuboid") return "sensor_trigger";
  switch (role) {
    case "building":
      return "wall";
    case "player":
      return "player_capsule";
    case "npc":
    case "boss":
      // Solid NPC body — use wall groups until dedicated NPC material is expanded
      return "wall";
    case "harvestable":
      return "wood_prop";
    case "debris":
      return "stone_prop";
    case "prop":
    default:
      return "wood_prop";
  }
}

/** Heuristic: prop model key / name looks like a building. */
export function looksLikeBuilding(modelKey: string | undefined | null): boolean {
  if (!modelKey) return false;
  const k = modelKey.toLowerCase();
  return (
    /house|hut|cabin|tower|wall|fort|castle|building|dock|pier|bridge|temple|barn|mill|shop|inn|keep|gate|ruin|tavern|forge|anvil/.test(
      k,
    ) || k.includes("building")
  );
}

/**
 * Collect triangle mesh for fixed trimesh colliders (low-poly only).
 * Returns null if too many verts (avoid heavy trimesh).
 */
export function collectMeshGeometry(
  root: THREE.Object3D,
  maxVertices = 4000,
): { vertices: Float32Array; indices: Uint32Array } | null {
  root.updateWorldMatrix(true, true);
  const positions: number[] = [];
  const indices: number[] = [];
  let base = 0;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    const pos = geo.getAttribute("position");
    if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    const m = mesh.matrixWorld;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      positions.push(v.x, v.y, v.z);
    }
    const idx = geo.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(base + idx.getX(i));
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(base + i);
    }
    base += pos.count;
  });
  if (positions.length / 3 > maxVertices || positions.length < 9) return null;
  return {
    vertices: new Float32Array(positions),
    indices: new Uint32Array(indices),
  };
}
