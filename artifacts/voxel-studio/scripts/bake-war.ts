// ---------------------------------------------------------------------------
// bake-war.ts — split the attached "Warcraft III heads humans & orcs" voxel
// GLB (4 characters standing in a row) into 4 standalone rigged voxel GLBs.
// ---------------------------------------------------------------------------
// Pipeline (reuses the Character Builder engine modules — all pure, no DOM):
//   1. GLTFLoader.parse the source GLB (solid-color materials, no textures).
//   2. World-transform every triangle, cluster triangles into 4 characters by
//      the 3 largest centroid gaps along the row axis.
//   3. Per character: re-bake triangles into a local LoadedModel (feet at
//      y=0, centered), voxelizeModel() at native voxel resolution,
//      templateToJoints("biped") + assembleManualRig() for a simple skeleton
//      with procedural idle/walk/attack clips, buildVoxelGlb() to export.
//   4. Write artifacts/voxel-studio/public/assets/creature/war/war{1..4}.glb
//
// Run:  pnpm --filter @workspace/voxel-studio exec tsx scripts/bake-war.ts
// ---------------------------------------------------------------------------

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { voxelizeModel } from "../src/engine/character/voxelize";
import { templateToJoints, assembleManualRig } from "../src/engine/character/creatureRig";
import { buildVoxelGlb } from "../src/engine/character/voxelGlbExport";
import type { LoadedModel } from "../src/engine/character/modelImport";

// GLTFExporter (inside buildVoxelGlb) merges buffers via Blob + FileReader;
// Node 24 has Blob but no FileReader — shim just the readAsArrayBuffer path.
if (typeof globalThis.FileReader === "undefined") {
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onload: ((ev: { target: NodeFileReader }) => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    readAsArrayBuffer(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onload?.({ target: this });
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
    readAsDataURL(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = `data:${blob.type || "application/octet-stream"};base64,${Buffer.from(buf).toString("base64")}`;
          this.onload?.({ target: this });
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  }
  (globalThis as Record<string, unknown>).FileReader = NodeFileReader;
}

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const SRC = path.join(
  ROOT,
  "attached_assets/warcraft_iii_-_tow_heads_humans__orcs_1783552612431.glb",
);
const OUT_DIR = path.join(
  ROOT,
  "artifacts/voxel-studio/public/assets/creature/war",
);

interface Tri {
  /** 9 floats: world-space vertices a,b,c. */
  p: Float32Array;
  /** Flat 0xRRGGBB material color. */
  rgb: number;
  /** Centroid along the row axis. */
  c: number;
}

async function loadScene(file: string): Promise<GLTF> {
  const bytes = readFileSync(file);
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  const loader = new GLTFLoader();
  return new Promise<GLTF>((resolve, reject) => {
    loader.parse(ab, "", resolve, reject);
  });
}

function colorOf(mat: THREE.Material | THREE.Material[] | undefined): number {
  const m = Array.isArray(mat) ? mat[0] : mat;
  const c = (m as { color?: THREE.Color } | undefined)?.color;
  if (!c) return 0x9aa3ad;
  return (
    (Math.round(c.r * 255) << 16) |
    (Math.round(c.g * 255) << 8) |
    Math.round(c.b * 255)
  );
}

function collectTriangles(scene: THREE.Object3D): {
  tris: Tri[];
  axis: "x" | "z";
  /** World size of ONE source voxel cube (geometry is authored in voxel units). */
  voxelUnit: number;
} {
  scene.updateMatrixWorld(true);
  const tris: Tri[] = [];
  const box = new THREE.Box3();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const scl = new THREE.Vector3();
  let voxelUnit = 0;

  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (voxelUnit === 0) {
      mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scl);
      voxelUnit = (Math.abs(scl.x) + Math.abs(scl.y) + Math.abs(scl.z)) / 3;
    }
    const geo = mesh.geometry;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    if (!pos) return;
    const idx = geo.getIndex();
    const rgb = colorOf(mesh.material);
    const mw = mesh.matrixWorld;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      va.fromBufferAttribute(pos, i0).applyMatrix4(mw);
      vb.fromBufferAttribute(pos, i1).applyMatrix4(mw);
      vc.fromBufferAttribute(pos, i2).applyMatrix4(mw);
      const p = new Float32Array([
        va.x, va.y, va.z,
        vb.x, vb.y, vb.z,
        vc.x, vc.y, vc.z,
      ]);
      tris.push({ p, rgb, c: 0 });
      box.expandByPoint(va).expandByPoint(vb).expandByPoint(vc);
    }
  });

  // Row axis = the wider horizontal extent (Y is up in world space).
  const size = box.getSize(new THREE.Vector3());
  const axis: "x" | "z" = size.x >= size.z ? "x" : "z";
  const ai = axis === "x" ? 0 : 2;
  for (const t of tris) {
    t.c = (t.p[ai] + t.p[3 + ai] + t.p[6 + ai]) / 3;
  }
  console.log(
    `source: ${tris.length} triangles, world bounds ` +
      `min(${box.min.x.toFixed(1)}, ${box.min.y.toFixed(1)}, ${box.min.z.toFixed(1)}) ` +
      `max(${box.max.x.toFixed(1)}, ${box.max.y.toFixed(1)}, ${box.max.z.toFixed(1)}), row axis ${axis}, voxelUnit ${voxelUnit.toFixed(4)}`,
  );
  return { tris, axis, voxelUnit };
}

/** Split triangles into `n` clusters at the (n-1) widest centroid gaps. */
function clusterByGaps(tris: Tri[], n: number): Tri[][] {
  const sorted = [...tris].sort((a, b) => a.c - b.c);
  // Threshold is RELATIVE to the row extent (the source GLB carries an
  // arbitrary Sketchfab root scale, so absolute units mean nothing).
  const extent = sorted[sorted.length - 1].c - sorted[0].c;
  const minGap = extent / 50;
  const gaps: { at: number; size: number }[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const size = sorted[i].c - sorted[i - 1].c;
    if (size > minGap) gaps.push({ at: i, size });
  }
  gaps.sort((a, b) => b.size - a.size);
  console.log(
    `row extent ${extent.toFixed(2)}, gap candidates: ` +
      gaps.slice(0, 6).map((g) => g.size.toFixed(3)).join(", "),
  );
  const cuts = gaps
    .slice(0, n - 1)
    .map((g) => g.at)
    .sort((a, b) => a - b);
  if (cuts.length !== n - 1) {
    throw new Error(
      `expected ${n - 1} row gaps, found ${cuts.length} — clustering failed`,
    );
  }
  const out: Tri[][] = [];
  let start = 0;
  for (const cut of cuts) {
    out.push(sorted.slice(start, cut));
    start = cut;
  }
  out.push(sorted.slice(start));
  return out;
}

/** Build a synthetic LoadedModel for one cluster: single mesh, grouped by
 *  material color, positions re-based so feet sit at y=0 and X/Z centered. */
function clusterToModel(tris: Tri[]): LoadedModel {
  // Bounds of this character.
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const t of tris) {
    for (let k = 0; k < 9; k += 3) {
      min.x = Math.min(min.x, t.p[k]);
      min.y = Math.min(min.y, t.p[k + 1]);
      min.z = Math.min(min.z, t.p[k + 2]);
      max.x = Math.max(max.x, t.p[k]);
      max.y = Math.max(max.y, t.p[k + 1]);
      max.z = Math.max(max.z, t.p[k + 2]);
    }
  }
  const cx = (min.x + max.x) / 2;
  const cz = (min.z + max.z) / 2;

  // Group triangles by color so the geometry gets one group per material
  // (voxelize's pickSampler resolves samplers via geometry groups).
  const byColor = new Map<number, Tri[]>();
  for (const t of tris) {
    let arr = byColor.get(t.rgb);
    if (!arr) {
      arr = [];
      byColor.set(t.rgb, arr);
    }
    arr.push(t);
  }

  const positions = new Float32Array(tris.length * 9);
  const geo = new THREE.BufferGeometry();
  const materials: THREE.Material[] = [];
  let vtx = 0;
  for (const [rgb, group] of byColor) {
    const start = vtx;
    for (const t of group) {
      for (let k = 0; k < 9; k += 3) {
        positions[vtx * 3] = t.p[k] - cx;
        positions[vtx * 3 + 1] = t.p[k + 1] - min.y;
        positions[vtx * 3 + 2] = t.p[k + 2] - cz;
        vtx++;
      }
    }
    geo.addGroup(start, vtx - start, materials.length);
    materials.push(new THREE.MeshStandardMaterial({ color: rgb }));
  }
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const mesh = new THREE.Mesh(geo, materials);
  mesh.name = "WarCharacter";
  const root = new THREE.Group();
  root.add(mesh);
  root.updateMatrixWorld(true);

  return {
    root,
    meshes: [mesh],
    skinned: [],
    skeleton: null,
    clips: [],
    info: {
      format: "glb",
      meshCount: 1,
      triangleCount: tris.length,
      boneCount: 0,
      clips: [],
      hasTextures: false,
    },
    dispose: () => {
      geo.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

async function main(): Promise<void> {
  const gltf = await loadScene(SRC);
  const { tris, voxelUnit } = collectTriangles(gltf.scene);
  const clusters = clusterByGaps(tris, 4);
  mkdirSync(OUT_DIR, { recursive: true });

  for (let i = 0; i < clusters.length; i++) {
    const name = `war${i + 1}`;
    const cluster = clusters[i];
    const model = clusterToModel(cluster);

    // Native voxel resolution: source cubes are `voxelUnit` wide in world
    // space, so dim = extent-in-voxels + 1 keeps a 1:1 source-voxel -> cell
    // mapping (clampDim inside voxelizeModel caps at the grid ceiling).
    const bb = new THREE.Box3().setFromObject(model.root);
    const size = bb.getSize(new THREE.Vector3());
    const maxExtent = Math.max(size.x, size.y, size.z);
    const dim = Math.round(maxExtent / voxelUnit) + 1;

    const vox = voxelizeModel(model, dim);
    if (vox.voxelCount === 0) throw new Error(`${name}: voxelization empty`);
    if (vox.capped) console.warn(`${name}: voxel cap hit — surface dropped!`);

    const joints = templateToJoints("biped", vox.cells, vox.dim);
    const rig = assembleManualRig(vox.cells, vox.dim, joints);
    const glb = await buildVoxelGlb(rig.result, rig.model);

    const outPath = path.join(OUT_DIR, `${name}.glb`);
    writeFileSync(outPath, Buffer.from(glb));
    console.log(
      `${name}: ${cluster.length} tris -> ${vox.voxelCount} voxels ` +
        `(dim ${vox.dim}, ${size.x.toFixed(1)}x${size.y.toFixed(1)}x${size.z.toFixed(1)}) ` +
        `-> ${path.relative(ROOT, outPath)} (${glb.byteLength} bytes, clips: ${rig.model.clips.map((c) => c.name).join("/")})`,
    );
    model.dispose();
  }
  console.log("done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
