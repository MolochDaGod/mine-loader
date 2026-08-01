// ---------------------------------------------------------------------------
// Auto-rigger for the Character Builder.
//
// Rigs a *hand-built* voxel character (no source skeleton of its own) onto the
// project's canonical humanoid rig — the same cube-world character GLB the NPCs
// animate with, so its shared idle/walk/run/etc clips drive the result. The
// canonical skeleton's bind pose is fitted into the build's bounding box and each
// voxel is bound to its nearest bone. The output is the exact `VoxelResult` shape
// the GLB exporter already consumes for imported models, so the rigid bone-attach
// + clip wiring is reused unchanged.
//
// Auto-rigging is heuristic (nearest-bone region assignment): it works best for
// roughly humanoid builds standing upright with arms/legs distinguishable.
//
// Never imports Engine.ts.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import { namedModelUrl } from "../assets/modelCatalog";
import { loadModelFromUrl, type LoadedModel } from "./modelImport";
import type { VoxelResult, VoxelRig } from "./voxelize";

let cached: Promise<LoadedModel> | null = null;

/**
 * Load the project's canonical humanoid rig (cached). Shares the bone hierarchy,
 * bind pose, and the idle/walk/run/... clips used by the in-world NPCs.
 */
export function loadCanonicalRig(): Promise<LoadedModel> {
  if (cached) return cached;
  const url = namedModelUrl("characterMale");
  if (!url) {
    return Promise.reject(new Error("Canonical character rig is unavailable."));
  }
  const p = loadModelFromUrl(url).catch((e) => {
    if (cached === p) cached = null; // allow retry on failure
    throw e;
  });
  cached = p;
  return p;
}

/** True when a model carries a usable skeleton + at least one clip. */
export function canonicalHasRig(model: LoadedModel): boolean {
  return !!model.skeleton && model.clips.length > 0;
}

/**
 * Auto-rig a hand-built voxel grid (`[x,y,z,rgb]` groups) to the canonical
 * humanoid skeleton, producing a {@link VoxelResult} whose `rig` the GLB exporter
 * turns into an animated GLB. Returns a rig-less result (static) when the model
 * has no skeleton or the build is empty.
 */
export function rigCellsToCanonical(
  cells: number[],
  dim: number,
  model: LoadedModel,
): VoxelResult {
  const voxelCount = Math.floor(cells.length / 4);
  const fallback: VoxelResult = {
    dim,
    cells: cells.slice(),
    voxelCount,
    rig: null,
    capped: false,
  };

  // Put the canonical skeleton at bind pose and read it in world frame.
  for (const sk of model.skinned) sk.skeleton?.pose();
  model.root.updateMatrixWorld(true);
  const skeleton = model.skeleton;
  if (!skeleton || voxelCount === 0) return fallback;

  // Per-bone bind data (index-aligned to skeleton.bones).
  const boneWorldBind: THREE.Matrix4[] = [];
  const boneNames: string[] = [];
  const bonePos: THREE.Vector3[] = [];
  for (const b of skeleton.bones) {
    const m = b.matrixWorld.clone();
    boneWorldBind.push(m);
    boneNames.push(b.name);
    bonePos.push(new THREE.Vector3().setFromMatrixPosition(m));
  }
  if (bonePos.length === 0) return fallback;

  // Canonical bind-pose world AABB (over its mesh geometry).
  const canonBox = new THREE.Box3();
  const tmp = new THREE.Box3();
  for (const mesh of model.meshes) {
    const geo = mesh.geometry;
    if (!geo || !geo.getAttribute("position")) continue;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) continue;
    tmp.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
    canonBox.union(tmp);
  }
  if (canonBox.isEmpty()) return fallback;

  // Build (filled-voxel) bounding box in grid space.
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i + 3 < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  // Fit transform: height-match the build to the canonical rig; reconstruct the
  // exporter's mapping  world = min + (c + 0.5 - off)/scale  with off = 0.
  const bH = maxY - minY + 1;
  const cH = canonBox.max.y - canonBox.min.y || 1;
  const wpv = cH / bH; // world units per voxel
  const scale = 1 / wpv; // voxels per world unit (== rig.scale)

  const bcx = (minX + maxX + 1) / 2;
  const bcz = (minZ + maxZ + 1) / 2;
  const ccx = (canonBox.min.x + canonBox.max.x) / 2;
  const ccz = (canonBox.min.z + canonBox.max.z) / 2;
  const off = new THREE.Vector3(0, 0, 0);
  const min = new THREE.Vector3(
    ccx - bcx * wpv,
    canonBox.min.y - minY * wpv,
    ccz - bcz * wpv,
  );

  // Bind each voxel to its nearest bone (by bind-world joint position).
  const boneOfCell = new Map<number, number>();
  const p = new THREE.Vector3();
  for (let i = 0; i + 3 < cells.length; i += 4) {
    const cx = cells[i], cy = cells[i + 1], cz = cells[i + 2];
    p.set(
      min.x + (cx + 0.5) * wpv,
      min.y + (cy + 0.5) * wpv,
      min.z + (cz + 0.5) * wpv,
    );
    let best = -1;
    let bestD = Infinity;
    for (let b = 0; b < bonePos.length; b++) {
      const d = p.distanceToSquared(bonePos[b]);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best >= 0) boneOfCell.set(cx + cy * dim + cz * dim * dim, best);
  }

  const rig: VoxelRig = { boneOfCell, boneWorldBind, boneNames, min, scale, off };
  return { dim, cells: cells.slice(), voxelCount, rig, capped: false };
}
