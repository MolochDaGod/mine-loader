// ---------------------------------------------------------------------------
// Voxel -> GLB exporter for the Character Builder.
//
// Takes a voxelization result + the source model and writes a GLB in the app's
// own usable format. When the source was rigged, each voxel cube is attached
// rigidly to its dominant cloned bone (in that bone's local bind space), so the
// original animation clips drive the cubes via plain node-hierarchy animation —
// no skinning math to re-derive, robust across rigs. Static models export as a
// single merged vertex-colored mesh.
//
// Never imports Engine.ts.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { clone as cloneSkeletonHierarchy } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { LoadedModel } from "./modelImport";
import type { VoxelResult } from "./voxelize";

/** Build a GLB ArrayBuffer from a voxelization result. */
export async function buildVoxelGlb(
  result: VoxelResult,
  model: LoadedModel,
): Promise<ArrayBuffer> {
  const { root, clips } = buildRiggedRoot(result, model);
  try {
    const exporter = new GLTFExporter();
    const out = await exporter.parseAsync(root, {
      binary: true,
      animations: clips,
      onlyVisible: false,
      embedImages: true,
    });
    return out as ArrayBuffer;
  } finally {
    disposeRiggedRoot(root);
  }
}

/**
 * Build the in-memory export hierarchy for a voxelization result: a rigged
 * armature (cubes parented to cloned bones) when the source was rigged, else a
 * single merged vertex-colored mesh. Shared by GLB export and the in-editor
 * animated preview. Caller frees it with {@link disposeRiggedRoot}.
 */
export function buildRiggedRoot(
  result: VoxelResult,
  model: LoadedModel,
): { root: THREE.Object3D; clips: THREE.AnimationClip[] } {
  const { cells, dim, rig } = result;
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
  });

  const animated =
    !!rig && rig.boneOfCell.size > 0 && model.clips.length > 0 && rig.boneNames.length > 0;

  let exportRoot: THREE.Object3D;
  let clips: THREE.AnimationClip[] = [];

  if (!animated) {
    // ---- static: one merged mesh ----------------------------------------
    const centers = allCenters(cells, dim, rig);
    const geo = buildCubes(centers, rig ? 1 / rig.scale : 1);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = "VoxelMesh";
    exportRoot = new THREE.Group();
    exportRoot.name = "VoxelCharacter";
    exportRoot.add(mesh);
  } else {
    // ---- animated: cubes parented to cloned bones ------------------------
    const armature = cloneSkeletonHierarchy(model.root);
    // Strip the source meshes — we only keep the bone/empty hierarchy.
    // Detach only — geometry/materials are shared with the source clone, so
    // disposing here would corrupt still-live references.
    const meshesToRemove: THREE.Object3D[] = [];
    armature.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshesToRemove.push(o);
    });
    for (const m of meshesToRemove) m.parent?.remove(m);

    const boneByName = new Map<string, THREE.Object3D>();
    armature.traverse((o) => {
      if (o.name && !boneByName.has(o.name)) boneByName.set(o.name, o);
    });

    const voxelSize = 1 / rig!.scale;
    const byBone = new Map<number, number[]>(); // bone index -> cell groups [x,y,z,rgb...]
    const unbound: number[] = [];
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const x = cells[i];
      const y = cells[i + 1];
      const z = cells[i + 2];
      const rgb = cells[i + 3];
      const key = x + y * dim + z * dim * dim;
      const bone = rig!.boneOfCell.get(key);
      if (bone == null || bone < 0) {
        unbound.push(x, y, z, rgb);
      } else {
        let arr = byBone.get(bone);
        if (!arr) {
          arr = [];
          byBone.set(bone, arr);
        }
        arr.push(x, y, z, rgb);
      }
    }

    const inv = new THREE.Matrix4();
    for (const [boneIdx, group] of byBone) {
      const name = rig!.boneNames[boneIdx];
      const target = name ? boneByName.get(name) : undefined;
      const centers = allCenters(group, dim, rig);
      const geo = buildCubes(centers, voxelSize);
      if (target) {
        inv.copy(rig!.boneWorldBind[boneIdx]).invert();
        geo.applyMatrix4(inv);
        const mesh = new THREE.Mesh(geo, material);
        mesh.name = `Vox_${name}`;
        target.add(mesh);
      } else {
        // Bone missing in clone — fall back to a static piece at world space.
        const mesh = new THREE.Mesh(geo, material);
        armature.add(mesh);
      }
    }

    if (unbound.length) {
      const centers = allCenters(unbound, dim, rig);
      const geo = buildCubes(centers, voxelSize);
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = "VoxStatic";
      armature.add(mesh);
    }

    exportRoot = new THREE.Group();
    exportRoot.name = "VoxelCharacter";
    exportRoot.add(armature);
    clips = model.clips;
  }

  return { root: exportRoot, clips };
}

/**
 * Free the geometry + material created by {@link buildRiggedRoot}. Only the cube
 * meshes we generated are disposed; cloned bones carry no GPU resources and the
 * source model's clips/material are owned elsewhere.
 */
export function disposeRiggedRoot(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose?.();
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((mm) => materials.add(mm));
    else if (m) materials.add(m);
  });
  for (const m of materials) m.dispose();
  root.parent?.remove(root);
}

/** Map flat [x,y,z,rgb] cells to bind-world cube centers. */
function allCenters(
  cells: number[],
  dim: number,
  rig: VoxelResult["rig"],
): { x: number; y: number; z: number; rgb: number }[] {
  const out: { x: number; y: number; z: number; rgb: number }[] = [];
  if (rig) {
    const { min, scale, off } = rig;
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const cx = cells[i];
      const cy = cells[i + 1];
      const cz = cells[i + 2];
      out.push({
        x: min.x + (cx + 0.5 - off.x) / scale,
        y: min.y + (cy + 0.5 - off.y) / scale,
        z: min.z + (cz + 0.5 - off.z) / scale,
        rgb: cells[i + 3],
      });
    }
  } else {
    // No rig: place cubes on a unit grid centered in X/Z, feet at y=0.
    for (let i = 0; i + 3 < cells.length; i += 4) {
      out.push({
        x: cells[i] - dim / 2 + 0.5,
        y: cells[i + 1] + 0.5,
        z: cells[i + 2] - dim / 2 + 0.5,
        rgb: cells[i + 3],
      });
    }
  }
  return out;
}

// Unit-cube template (36 verts, outward normals), centered at origin.
const CUBE_POS = buildCubePositions();
const CUBE_NRM = buildCubeNormals();

/** Build a merged BufferGeometry of colored cubes at the given centers. */
function buildCubes(
  centers: { x: number; y: number; z: number; rgb: number }[],
  size: number,
): THREE.BufferGeometry {
  const n = centers.length;
  const vertsPerCube = 36;
  const total = n * vertsPerCube;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const h = size / 2;

  let o = 0;
  for (let c = 0; c < n; c++) {
    const { x, y, z, rgb } = centers[c];
    const r = ((rgb >> 16) & 0xff) / 255;
    const g = ((rgb >> 8) & 0xff) / 255;
    const b = (rgb & 0xff) / 255;
    for (let v = 0; v < vertsPerCube; v++) {
      const pi = v * 3;
      positions[o] = x + CUBE_POS[pi] * h;
      positions[o + 1] = y + CUBE_POS[pi + 1] * h;
      positions[o + 2] = z + CUBE_POS[pi + 2] * h;
      normals[o] = CUBE_NRM[pi];
      normals[o + 1] = CUBE_NRM[pi + 1];
      normals[o + 2] = CUBE_NRM[pi + 2];
      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
      o += 3;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildCubePositions(): number[] {
  // 6 faces, 2 tris each, half-unit cube (+/-1 corners, scaled by h at use).
  const f = [
    // +X
    [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, -1], [1, 1, 1], [1, -1, 1],
    // -X
    [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, 1, -1], [-1, -1, -1],
    // +Y
    [-1, 1, -1], [-1, 1, 1], [1, 1, 1], [-1, 1, -1], [1, 1, 1], [1, 1, -1],
    // -Y
    [-1, -1, 1], [-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, -1], [1, -1, 1],
    // +Z
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, -1, 1], [1, 1, 1], [-1, 1, 1],
    // -Z
    [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1],
  ];
  return f.flat();
}

function buildCubeNormals(): number[] {
  const faces = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const out: number[] = [];
  for (const nrm of faces) {
    for (let i = 0; i < 6; i++) out.push(nrm[0], nrm[1], nrm[2]);
  }
  return out;
}

/** Trigger a browser download of a GLB ArrayBuffer. */
export function downloadGlb(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], { type: "model/gltf-binary" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".glb") ? filename : `${filename}.glb`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
