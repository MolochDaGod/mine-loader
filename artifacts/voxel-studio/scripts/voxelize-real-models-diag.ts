// Headless diagnostic: run the Character Builder's real import -> voxelize ->
// animated-GLB-export pipeline on actual textured character GLBs from
// public/assets, and report fidelity metrics that a visual check would judge:
//  - left/right balance (mirror occupancy + color agreement)
//  - color vividness (saturation vs the source texture, near-grey fraction)
//  - texture palette coverage (do the source's major color families survive?)
//  - facial features (high-contrast minority families in the head region)
//  - animated export round-trip (clips survive, cubes actually move)
//
// Headless WebGL is unavailable, but none of this pipeline needs a GPU: the
// voxelizer is pure CPU and texture reads go through a 2D canvas, which we
// polyfill here with sharp.
//
// Each model is gated by explicit fidelity thresholds (see CHECKS below); any
// violation or load/export error makes the script exit non-zero, so it can be
// used as a regression gate, not just a report.
//
// Prerequisite: texture decoding borrows `sharp` from the @workspace/scripts
// package (scripts/package.json) via createRequire — it is NOT a dependency of
// voxel-studio itself. If scripts ever drops sharp, this diagnostic breaks.
//
// Run: cd artifacts/voxel-studio && npx tsx scripts/voxelize-real-models-diag.ts
//  or: pnpm --filter @workspace/voxel-studio run diag:voxelize
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(HERE, "../../../scripts/package.json"));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sharp: any = req("sharp");

// ---------------------------------------------------------------------------
// Node polyfills for the browser APIs the pipeline touches.
// ---------------------------------------------------------------------------

interface FakeBitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  close(): void;
}

/** Every texture decoded during the current model parse (for palette stats). */
let decodedTextures: FakeBitmap[] = [];

(globalThis as Record<string, unknown>).createImageBitmap = async (
  blob: Blob,
): Promise<FakeBitmap> => {
  const buf = Buffer.from(await blob.arrayBuffer());
  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const bmp: FakeBitmap = {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    close() {},
  };
  decodedTextures.push(bmp);
  return bmp;
};

/** Minimal 2D canvas good enough for modelImport.readTexture(). */
function makeFakeCanvas(): Record<string, unknown> {
  const canvas: Record<string, unknown> = { width: 0, height: 0 };
  let src: FakeBitmap | null = null;
  let dw = 0;
  let dh = 0;
  canvas.getContext = () => ({
    drawImage(img: FakeBitmap, _x: number, _y: number, w: number, h: number) {
      src = img;
      dw = Math.max(1, Math.round(w ?? img.width));
      dh = Math.max(1, Math.round(h ?? img.height));
    },
    getImageData(_x: number, _y: number, w: number, h: number) {
      const out = new Uint8ClampedArray(w * h * 4);
      if (src) {
        for (let y = 0; y < h; y++) {
          const sy = Math.min(src.height - 1, Math.floor(((y + 0.5) / dh) * src.height));
          for (let x = 0; x < w; x++) {
            const sx = Math.min(src.width - 1, Math.floor(((x + 0.5) / dw) * src.width));
            const si = (sy * src.width + sx) * 4;
            const di = (y * w + x) * 4;
            out[di] = src.data[si];
            out[di + 1] = src.data[si + 1];
            out[di + 2] = src.data[si + 2];
            out[di + 3] = src.data[si + 3];
          }
        }
      }
      return { data: out, width: w, height: h };
    },
  });
  return canvas;
}

(globalThis as Record<string, unknown>).document = {
  createElement(tag: string) {
    if (tag === "canvas") return makeFakeCanvas();
    throw new Error(`document.createElement(${tag}) not polyfilled`);
  },
  createElementNS(_ns: string, tag: string) {
    if (tag === "canvas") return makeFakeCanvas();
    throw new Error(`document.createElementNS(${tag}) not polyfilled`);
  },
};

/** FileReader for GLTFExporter's binary (GLB) assembly path. */
class FileReaderPoly {
  onload: ((ev: { target: FileReaderPoly }) => void) | null = null;
  onloadend: ((ev: { target: FileReaderPoly }) => void) | null = null;
  onerror: ((err: unknown) => void) | null = null;
  result: ArrayBuffer | string | null = null;
  readAsArrayBuffer(blob: Blob): void {
    blob
      .arrayBuffer()
      .then((b) => {
        this.result = b;
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      })
      .catch((e) => this.onerror?.(e));
  }
  readAsDataURL(blob: Blob): void {
    blob
      .arrayBuffer()
      .then((b) => {
        this.result = "data:application/octet-stream;base64," + Buffer.from(b).toString("base64");
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      })
      .catch((e) => this.onerror?.(e));
  }
}
(globalThis as Record<string, unknown>).FileReader = FileReaderPoly;
(globalThis as Record<string, unknown>).self = globalThis;

// ---------------------------------------------------------------------------
// Pipeline imports (after polyfills).
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { voxelizeModel } from "../src/engine/character/voxelize";
import { buildVoxelGlb } from "../src/engine/character/voxelGlbExport";
import type { LoadedModel, LoadedModelInfo } from "../src/engine/character/modelImport";
import { CHAR_DEFAULT_DIM } from "../src/character/types";

const ASSETS = path.join(HERE, "../public/assets/character");

const MODELS = [
  "voxelforge/player_pirate.glb",
  "tvs/palace/king.glb",
  "tvs/wizards/wizard.glb",
  "misc/sanji_fighting_style_1780812780497.glb",
];

// ---- color helpers ---------------------------------------------------------

function satOf(rgb: number): number {
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

function quantKey(rgb: number): number {
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  return ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
}

function keyCenter(key: number): [number, number, number] {
  return [(((key >> 8) & 0xf) << 4) + 8, (((key >> 4) & 0xf) << 4) + 8, ((key & 0xf) << 4) + 8];
}

function dist(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db) / Math.sqrt(3 * 255 * 255);
}

function hex(rgb: number): string {
  return "#" + rgb.toString(16).padStart(6, "0");
}

// ---- model loading (mirrors modelImport.finalizeModel, GLB-only) ----------

async function loadGlb(file: string): Promise<LoadedModel> {
  const buf = await readFile(file);
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    "",
  );
  const root: THREE.Object3D = gltf.scene;
  const clips: THREE.AnimationClip[] = gltf.animations ?? [];
  root.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  const skinned: THREE.SkinnedMesh[] = [];
  let skeleton: THREE.Skeleton | null = null;
  let triangleCount = 0;
  let hasTextures = false;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      meshes.push(mesh);
      const geo = mesh.geometry;
      if (geo) {
        const idx = geo.getIndex();
        const pos = geo.getAttribute("position");
        triangleCount += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if ((m as THREE.MeshStandardMaterial)?.map) hasTextures = true;
      }
    }
    const sk = o as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh) {
      skinned.push(sk);
      if (!skeleton && sk.skeleton) skeleton = sk.skeleton;
    }
  });
  const info: LoadedModelInfo = {
    format: "glb",
    meshCount: meshes.length,
    triangleCount: Math.round(triangleCount),
    boneCount: skeleton ? (skeleton as THREE.Skeleton).bones.length : 0,
    clips: clips.map((c) => ({ name: c.name || "clip", duration: c.duration })),
    hasTextures,
  };
  return { root, meshes, skinned, skeleton, clips, info, dispose() {} };
}

// ---- analysis ---------------------------------------------------------------

interface CellRec {
  x: number;
  y: number;
  z: number;
  rgb: number;
}

// ---- fidelity gates ---------------------------------------------------------
// Any violation fails the run (non-zero exit). Values are deliberately loose
// enough for faithful conversions of any humanoid model, but tight enough to
// catch real regressions (muddy colors, broken symmetry, frozen exports).
const CHECKS = {
  /** A humanoid at dim 24 should produce a substantial shell. */
  minVoxels: 200,
  /** All bundled test models are symmetric humanoids. */
  minMirrorOccupancy: 0.95,
  minMirrorColorMatch: 0.9,
  /** Head region must keep several distinct color families (face detail). */
  minHeadFamilies: 3,
  /** Every major (>=2% share) source-texture family must survive. */
  requireFullPaletteCoverage: true,
  /** Rigged + animated models must export clips that actually move cubes. */
  minMovedVertFraction: 0.3,
} as const;

function analyze(name: string, cells: number[], dim: number, failures: string[]): void {
  const recs: CellRec[] = [];
  const occ = new Set<string>();
  for (let i = 0; i + 3 < cells.length; i += 4) {
    recs.push({ x: cells[i], y: cells[i + 1], z: cells[i + 2], rgb: cells[i + 3] });
    occ.add(`${cells[i]},${cells[i + 1]},${cells[i + 2]}`);
  }
  const colorAt = new Map<string, number>();
  for (const r of recs) colorAt.set(`${r.x},${r.y},${r.z}`, r.rgb);

  // mirror balance
  let mirrorOcc = 0;
  let mirrorColorClose = 0;
  for (const r of recs) {
    const mk = `${dim - 1 - r.x},${r.y},${r.z}`;
    if (occ.has(mk)) {
      mirrorOcc++;
      const mc = colorAt.get(mk)!;
      const a = keyCenter(quantKey(r.rgb));
      const b = keyCenter(quantKey(mc));
      if (dist(a, b) < 0.2) mirrorColorClose++;
    }
  }

  // saturation / grey stats
  let satSum = 0;
  let grey = 0;
  for (const r of recs) {
    const s = satOf(r.rgb);
    satSum += s;
    if (s < 0.08) grey++;
  }

  // families
  const fams = new Map<number, number>();
  for (const r of recs) fams.set(quantKey(r.rgb), (fams.get(quantKey(r.rgb)) ?? 0) + 1);

  // head region: top 25% of the occupied Y range
  const ys = recs.map((r) => r.y);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const headY = yMax - Math.max(1, Math.round((yMax - yMin) * 0.25));
  const head = recs.filter((r) => r.y >= headY);
  const headFams = new Map<number, { n: number; rgb: number }>();
  for (const r of head) {
    const k = quantKey(r.rgb);
    const e = headFams.get(k);
    if (e) e.n++;
    else headFams.set(k, { n: 1, rgb: r.rgb });
  }
  let domFam: { n: number; rgb: number } | null = null;
  for (const e of headFams.values()) if (!domFam || e.n > domFam.n) domFam = e;
  const minority: string[] = [];
  if (domFam) {
    const domC: [number, number, number] = [
      (domFam.rgb >> 16) & 0xff,
      (domFam.rgb >> 8) & 0xff,
      domFam.rgb & 0xff,
    ];
    for (const e of headFams.values()) {
      if (e === domFam) continue;
      const c: [number, number, number] = [(e.rgb >> 16) & 0xff, (e.rgb >> 8) & 0xff, e.rgb & 0xff];
      if (e.n <= Math.max(3, head.length * 0.12) && dist(c, domC) > 0.3) {
        minority.push(`${hex(e.rgb)}×${e.n}`);
      }
    }
  }

  console.log(`  voxels=${recs.length}  colorFamilies=${fams.size}`);
  console.log(
    `  mirrorOccupancy=${((mirrorOcc / recs.length) * 100).toFixed(1)}%  mirrorColorMatch=${((mirrorColorClose / recs.length) * 100).toFixed(1)}%`,
  );
  console.log(
    `  meanSaturation=${(satSum / recs.length).toFixed(3)}  nearGrey=${((grey / recs.length) * 100).toFixed(1)}%`,
  );
  console.log(
    `  head: cells=${head.length} families=${headFams.size} highContrastMinority=[${minority.slice(0, 8).join(" ")}]${minority.length > 8 ? ` +${minority.length - 8}` : ""}`,
  );

  if (recs.length < CHECKS.minVoxels) {
    failures.push(`${name}: only ${recs.length} voxels (< ${CHECKS.minVoxels})`);
  }
  if (mirrorOcc / recs.length < CHECKS.minMirrorOccupancy) {
    failures.push(
      `${name}: mirror occupancy ${((mirrorOcc / recs.length) * 100).toFixed(1)}% (< ${CHECKS.minMirrorOccupancy * 100}%)`,
    );
  }
  if (mirrorColorClose / recs.length < CHECKS.minMirrorColorMatch) {
    failures.push(
      `${name}: mirror color match ${((mirrorColorClose / recs.length) * 100).toFixed(1)}% (< ${CHECKS.minMirrorColorMatch * 100}%)`,
    );
  }
  if (headFams.size < CHECKS.minHeadFamilies) {
    failures.push(`${name}: head has ${headFams.size} color families (< ${CHECKS.minHeadFamilies})`);
  }
}

/** Fraction of the source texture's major color families that survive. */
function paletteCoverage(
  name: string,
  cells: number[],
  textures: FakeBitmap[],
  failures: string[],
): string {
  const texFams = new Map<number, number>();
  let total = 0;
  for (const t of textures) {
    const step = Math.max(1, Math.floor((t.width * t.height) / 100_000));
    for (let i = 0; i < t.width * t.height; i += step) {
      const a = t.data[i * 4 + 3];
      if (a < 128) continue;
      const rgb = (t.data[i * 4] << 16) | (t.data[i * 4 + 1] << 8) | t.data[i * 4 + 2];
      texFams.set(quantKey(rgb), (texFams.get(quantKey(rgb)) ?? 0) + 1);
      total++;
    }
  }
  if (!total) return "no textures";
  const major = [...texFams.entries()].filter(([, n]) => n / total >= 0.02);
  const voxFams = new Set<number>();
  for (let i = 3; i < cells.length; i += 4) voxFams.add(quantKey(cells[i]));
  const voxCenters = [...voxFams].map(keyCenter);
  let covered = 0;
  const missing: string[] = [];
  for (const [k, n] of major) {
    const c = keyCenter(k);
    const ok = voxCenters.some((v) => dist(v, c) < 0.16);
    if (ok) covered++;
    else {
      missing.push(
        `${hex((c[0] << 16) | (c[1] << 8) | c[2])}(${((n / total) * 100).toFixed(1)}%)`,
      );
    }
  }
  if (CHECKS.requireFullPaletteCoverage && covered < major.length) {
    failures.push(
      `${name}: only ${covered}/${major.length} major texture families covered (missing ${missing.join(" ")})`,
    );
  }
  return `${covered}/${major.length} major texture families covered${missing.length ? `; missing: ${missing.join(" ")}` : ""}`;
}

// ---- animated export round-trip --------------------------------------------

async function checkAnimatedExport(
  name: string,
  result: Awaited<ReturnType<typeof voxelizeModel>>,
  model: LoadedModel,
  failures: string[],
): Promise<void> {
  if (!model.clips.length || !result.rig || result.rig.boneOfCell.size === 0) {
    console.log("  export: static (no clips or no rig) — skipping animation check");
    return;
  }
  const glb = await buildVoxelGlb(result, model);
  const loader = new GLTFLoader();
  const parsed = await loader.parseAsync(glb, "");
  const clips = parsed.animations ?? [];
  console.log(
    `  export: GLB=${(glb.byteLength / 1024).toFixed(0)}kb clips=[${clips.map((c) => `${c.name}:${c.duration.toFixed(2)}s`).slice(0, 4).join(" ")}]${clips.length > 4 ? ` +${clips.length - 4}` : ""}`,
  );
  if (!clips.length) {
    failures.push(`${name}: no animation clips survived the GLB export`);
    return;
  }
  // Do cube VERTICES actually move under the busiest clip? (Mesh origins sit
  // at the bone pivot, so a pure parent rotation never displaces them — sample
  // a geometry vertex through matrixWorld instead.)
  const clip = clips.reduce((a, b) => (b.tracks.length > a.tracks.length ? b : a));
  const scene = parsed.scene;
  scene.updateMatrixWorld(true);
  const cubes: THREE.Mesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) cubes.push(o as THREE.Mesh);
  });
  const vertexWorld = (m: THREE.Mesh): THREE.Vector3 => {
    const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    return new THREE.Vector3().fromBufferAttribute(pos, 0).applyMatrix4(m.matrixWorld);
  };
  const sample = cubes.slice(0, 60);
  const before = sample.map(vertexWorld);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  mixer.update(clip.duration * 0.4);
  scene.updateMatrixWorld(true);
  let moved = 0;
  let maxD = 0;
  sample.forEach((c, i) => {
    const d = vertexWorld(c).distanceTo(before[i]);
    maxD = Math.max(maxD, d);
    if (d > 1e-4) moved++;
  });
  console.log(
    `  export: cubeMeshes=${cubes.length} clip="${clip.name}" tracks=${clip.tracks.length} movedVerts=${moved}/${sample.length} maxDisplacement=${maxD.toFixed(3)} (source units)`,
  );
  if (sample.length > 0 && moved / sample.length < CHECKS.minMovedVertFraction) {
    failures.push(
      `${name}: exported animation moved only ${moved}/${sample.length} sampled cube vertices (< ${CHECKS.minMovedVertFraction * 100}%)`,
    );
  }
}

// ---- main -------------------------------------------------------------------

async function main(): Promise<void> {
  const failures: string[] = [];
  for (const rel of MODELS) {
    const file = path.join(ASSETS, rel);
    decodedTextures = [];
    console.log(`\n=== ${rel} ===`);
    try {
      const model = await loadGlb(file);
      const textures = decodedTextures.slice();
      console.log(
        `  source: tris=${model.info.triangleCount} bones=${model.info.boneCount} clips=${model.info.clips.length} textures=${textures.length}`,
      );
      const result = voxelizeModel(model, CHAR_DEFAULT_DIM);
      analyze(rel, result.cells, result.dim, failures);
      console.log(`  palette: ${paletteCoverage(rel, result.cells, textures, failures)}`);
      console.log(`  capped=${result.capped}`);
      await checkAnimatedExport(rel, result, model, failures);
    } catch (e) {
      failures.push(`${rel}: ${(e as Error).message}`);
      console.log(`  ERROR: ${(e as Error).message}`);
    }
  }

  if (failures.length) {
    console.log(`\nFAIL — ${failures.length} fidelity gate violation(s):`);
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
  console.log(`\nPASS — all ${MODELS.length} models cleared every fidelity gate.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
