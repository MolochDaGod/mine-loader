// ---------------------------------------------------------------------------
// Surface voxelizer for the Character Builder.
//
// Samples a loaded model's triangles in its bind pose, quantizes the samples
// into a cubic grid (feet at y=0, Y-up, fitted to the bounding box), reads the
// source textures for per-voxel color, and records the dominant skinning bone
// per voxel so the exporter can rig the cubes to the original skeleton.
//
// Quality passes:
//  - Symmetry-aware grid fit: a geometric mirror plane is detected across X
//    (coarse occupancy comparison) and the grid X offset is chosen so the
//    plane lands exactly on the dim/2 cell boundary. After sampling, if the
//    two sides also MATCH IN COLOR, mirrored cell pairs are merged so the
//    result is perfectly mirror-symmetric.
//  - Feature-preserving color: each cell keeps a small bounded histogram of
//    quantized color bins and resolves to the dominant bin's average (crisp
//    region colors) instead of a muddy all-sample mean.
//  - Salient-detail protection: a high-contrast minority bin with meaningful
//    share out-scores the background bin, so sub-cell features (eyes, mouths,
//    emblems) keep at least one voxel in the cells nearest their center.
//  - Deterministic surface-fair capping: past CHAR_MAX_VOXELS, cells are
//    dropped by an even stride over key-sorted cells (pair-aware when
//    symmetric), never by map insertion order.
//
// Everything is in the model's bind WORLD frame; the exporter re-attaches each
// voxel rigidly to its dominant bone (inverse(boneWorld) * voxelWorld), which
// reproduces the source animation without re-deriving skinning math.
//
// Bounded + capped (sample budget + CHAR_MAX_VOXELS). Never imports Engine.ts.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import { CHAR_MAX_VOXELS, clampDim } from "@/character/types";
import { makeColorSampler, materialsOf, type ColorSampler, type LoadedModel } from "./modelImport";

/** Hard ceiling on total triangle samples, so dense meshes stay bounded. */
const MAX_SAMPLES = 3_000_000;
/** Max subdivisions along a triangle edge regardless of size. */
const MAX_TRI_STEPS = 48;

/** Max distinct color bins tracked per cell (overflow merges into nearest). */
const MAX_BINS = 10;
/** Minority-bin share of cell samples required to compete as a salient pick. */
const SALIENT_MIN_SHARE = 0.22;
/** Normalized color distance to the dominant bin required to count as salient. */
const SALIENT_MIN_CONTRAST = 0.32;
/** Score multiplier strength for salient (high-contrast minority) bins. */
const SALIENT_BOOST = 2.2;
/** Min share for a losing high-contrast bin to register as a rescue candidate. */
const RESCUE_MIN_SHARE = 0.1;
/** Max distinct color families force-rescued per conversion (bounded). */
const MAX_RESCUE_FAMILIES = 32;
/** Max RGB euclidean distance (255,255,255 diagonal), for normalization. */
const MAX_COLOR_DIST = Math.sqrt(3 * 255 * 255);

/** Coarse occupancy resolution for mirror-plane detection. */
const SYM_RES = 48;
/** Point budget for the detection pre-pass. */
const SYM_POINT_BUDGET = 120_000;
/** Min matched fraction of occupied coarse cells to call the shape symmetric. */
const SYM_GEO_THRESHOLD = 0.85;
/** Min fraction of cells whose mirror exists with a close color to merge. */
const SYM_COLOR_THRESHOLD = 0.8;
/** Normalized color distance treated as "same color" for the symmetry check. */
const SYM_COLOR_TOL = 0.28;

export interface VoxelRig {
  /** Dominant source-bone index per packed cell (key = x + y*dim + z*dim^2). */
  boneOfCell: Map<number, number>;
  /** Bind-pose world matrix per source bone (index aligned to skeleton.bones). */
  boneWorldBind: THREE.Matrix4[];
  /** Source bone names (index aligned to skeleton.bones). */
  boneNames: string[];
  /** Fit transform mapping a cell back to bind world space. */
  min: THREE.Vector3;
  /** Uniform fit scale (world -> grid). worldSize per voxel = 1/scale. */
  scale: number;
  /** Per-axis centering offset applied during fit. */
  off: THREE.Vector3;
}

export interface VoxelResult {
  dim: number;
  /** Flat [x, y, z, rgb] groups for the editor grid. */
  cells: number[];
  voxelCount: number;
  /** Rig data when the source had a skeleton; null for static meshes. */
  rig: VoxelRig | null;
  /** True when the voxel count hit the cap and some surface was dropped. */
  capped: boolean;
}

interface ColorBin {
  /** Quantized color key (4 bits per channel). */
  key: number;
  n: number;
  r: number;
  g: number;
  b: number;
}

interface CellAcc {
  bins: ColorBin[];
  n: number;
  /** Bone-index -> sample votes; the dominant bone wins at resolve time. */
  bones: Map<number, number> | null;
}

/**
 * Voxelize a loaded model into a cubic grid of `dim` edge length. The model is
 * read in its current pose (call after orienting / resetting to bind pose).
 */
export function voxelizeModel(model: LoadedModel, dimInput: number): VoxelResult {
  const dim = clampDim(dimInput);

  // Put any skeleton at bind pose so we sample the rest shape.
  for (const sk of model.skinned) sk.skeleton?.pose();
  model.root.updateMatrixWorld(true);

  // ---- pass 1: bind-pose world AABB -------------------------------------
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  for (const mesh of model.meshes) {
    const geo = mesh.geometry;
    if (!geo || !geo.getAttribute("position")) continue;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) continue;
    tmpBox.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
    box.union(tmpBox);
  }
  if (box.isEmpty()) {
    return { dim, cells: [], voxelCount: 0, rig: null, capped: false };
  }

  const size = box.getSize(new THREE.Vector3());
  const maxExtent = Math.max(size.x, size.y, size.z) || 1;
  const scale = (dim - 1) / maxExtent;

  // ---- symmetry-aware X offset ------------------------------------------
  // Detect a geometric mirror plane across X; when found, shift the grid so
  // the plane lands exactly on the dim/2 cell boundary (mirror cell of cx is
  // then always dim-1-cx), instead of centering on the raw AABB, which drifts
  // when an off-center accessory skews the bounds.
  const planeX = detectMirrorPlaneX(model.meshes, box, size);
  let offX = (dim - size.x * scale) / 2;
  let planeAligned = false;
  if (planeX !== null) {
    const cand = dim / 2 - (planeX - box.min.x) * scale;
    if (cand >= 0 && size.x * scale + cand <= dim - 1e-6) {
      offX = cand;
      planeAligned = true;
    }
  }
  const off = new THREE.Vector3(
    offX,
    0, // feet at the grid floor
    (dim - size.z * scale) / 2,
  );

  // ---- bone bind data ----------------------------------------------------
  const skeleton = model.skeleton;
  const boneWorldBind: THREE.Matrix4[] = [];
  const boneNames: string[] = [];
  if (skeleton) {
    for (const b of skeleton.bones) {
      boneWorldBind.push(b.matrixWorld.clone());
      boneNames.push(b.name);
    }
  }

  // ---- pass 2: surface sampling -----------------------------------------
  const cells = new Map<number, CellAcc>();
  let sampleBudget = MAX_SAMPLES;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (const mesh of model.meshes) {
    if (sampleBudget <= 0) break;
    const geo = mesh.geometry;
    const pos = geo?.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!geo || !pos) continue;
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
    const idx = geo.getIndex();
    const mw = mesh.matrixWorld;

    const domBone = computeDominantBones(geo, boneNames.length ? skeleton : null);
    const samplers = materialsOf(mesh).map((m) => makeColorSampler(m));
    const groups = geo.groups.length ? geo.groups : null;

    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      if (sampleBudget <= 0) break;
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(mw);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(mw);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(mw);

      // uvs
      const ua = uv ? uv.getX(i0) : 0;
      const va = uv ? uv.getY(i0) : 0;
      const ub = uv ? uv.getX(i1) : 0;
      const vb = uv ? uv.getY(i1) : 0;
      const uc = uv ? uv.getX(i2) : 0;
      const vc = uv ? uv.getY(i2) : 0;

      const sampler = pickSampler(samplers, groups, t * 3);

      const eAB = vA.distanceTo(vB);
      const eBC = vB.distanceTo(vC);
      const eCA = vC.distanceTo(vA);
      const maxEdge = Math.max(eAB, eBC, eCA);
      let steps = Math.ceil((maxEdge * scale) / 0.7);
      steps = Math.max(1, Math.min(MAX_TRI_STEPS, steps));

      for (let a = 0; a <= steps; a++) {
        for (let b = 0; b <= steps - a; b++) {
          if (sampleBudget <= 0) break;
          sampleBudget--;
          const wa = a / steps;
          const wb = b / steps;
          const wc = 1 - wa - wb;

          p.set(
            vA.x * wa + vB.x * wb + vC.x * wc,
            vA.y * wa + vB.y * wb + vC.y * wc,
            vA.z * wa + vB.z * wb + vC.z * wc,
          );

          const cx = Math.floor((p.x - box.min.x) * scale + off.x);
          const cy = Math.floor((p.y - box.min.y) * scale + off.y);
          const cz = Math.floor((p.z - box.min.z) * scale + off.z);
          if (cx < 0 || cx >= dim || cy < 0 || cy >= dim || cz < 0 || cz >= dim) {
            continue;
          }

          const su = ua * wa + ub * wb + uc * wc;
          const sv = va * wa + vb * wb + vc * wc;
          const rgb = sampler(su, sv);

          // dominant bone of the corner with the largest barycentric weight
          let bone = -1;
          if (domBone) {
            bone = wa >= wb && wa >= wc ? domBone[i0] : wb >= wc ? domBone[i1] : domBone[i2];
          }

          const key = cx + cy * dim + cz * dim * dim;
          let acc = cells.get(key);
          if (!acc) {
            acc = { bins: [], n: 0, bones: null };
            cells.set(key, acc);
          }
          addSample(acc, (rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff);
          if (bone >= 0) {
            if (!acc.bones) acc.bones = new Map();
            acc.bones.set(bone, (acc.bones.get(bone) ?? 0) + 1);
          }
        }
      }
    }
  }

  // ---- symmetry merge -----------------------------------------------------
  // Only when the shape is plane-aligned AND the two sides also agree in
  // color (a shape-symmetric model with asymmetric texturing must NOT be
  // color-mirrored).
  const mirrored = planeAligned && cellsColorSymmetric(cells, dim);
  if (mirrored) {
    mirrorMergeCells(cells, dim, boneNames);
  }

  // ---- deterministic, surface-fair capping --------------------------------
  const sortedKeys = [...cells.keys()].sort((a, b) => a - b);
  let keptKeys = sortedKeys;
  let capped = false;
  if (sortedKeys.length > CHAR_MAX_VOXELS) {
    capped = true;
    keptKeys = capKeys(sortedKeys, dim, mirrored, CHAR_MAX_VOXELS);
  }

  // ---- resolve cells -----------------------------------------------------
  const out: number[] = [];
  const boneOfCell = new Map<number, number>();
  /** cell key -> index of its rgb slot in `out` (for the rescue pass). */
  const outSlot = new Map<number, number>();
  /** Quantized families present in the resolved output. */
  const resolvedFamilies = new Set<number>();
  /** family -> best losing candidate {share, cellKey, rgb}. */
  const rescue = new Map<number, { share: number; cellKey: number; rgb: number }>();

  for (const key of keptKeys) {
    const acc = cells.get(key)!;
    const rgb = resolveCellColor(acc);
    const cx = key % dim;
    const cy = Math.floor(key / dim) % dim;
    const cz = Math.floor(key / (dim * dim));
    outSlot.set(key, out.length + 3);
    out.push(cx, cy, cz, rgb);
    resolvedFamilies.add(quantKey((rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff));
    collectRescueCandidates(acc, rgb, key, rescue);
    if (acc.bones) {
      let bestBone = -1;
      let bestVotes = -1;
      for (const [b2, v] of acc.bones) {
        if (v > bestVotes || (v === bestVotes && b2 < bestBone)) {
          bestVotes = v;
          bestBone = b2;
        }
      }
      if (bestBone >= 0) boneOfCell.set(key, bestBone);
    }
  }

  // ---- salient-detail rescue ----------------------------------------------
  // A high-contrast minority color (an eye, an emblem) whose samples straddle
  // cell boundaries can lose the per-cell pick everywhere. Guarantee each such
  // color family at least one voxel: force it into the cell where its share
  // was highest (and that cell's mirror when symmetric, so eyes stay paired).
  for (const [family, cand] of rescue) {
    if (resolvedFamilies.has(family)) continue;
    const slot = outSlot.get(cand.cellKey);
    if (slot === undefined) continue;
    out[slot] = cand.rgb;
    if (mirrored) {
      const mslot = outSlot.get(mirrorKeyOf(cand.cellKey, dim));
      if (mslot !== undefined) out[mslot] = cand.rgb;
    }
    resolvedFamilies.add(family);
  }

  const rig: VoxelRig | null = skeleton
    ? { boneOfCell, boneWorldBind, boneNames, min: box.min.clone(), scale, off }
    : null;

  return { dim, cells: out, voxelCount: keptKeys.length, rig, capped };
}

// ---- per-cell color histogram ---------------------------------------------

function quantKey(r: number, g: number, b: number): number {
  return ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
}

function addSample(acc: CellAcc, r: number, g: number, b: number): void {
  acc.n++;
  const key = quantKey(r, g, b);
  const bins = acc.bins;
  for (let i = 0; i < bins.length; i++) {
    if (bins[i].key === key) {
      const bin = bins[i];
      bin.n++;
      bin.r += r;
      bin.g += g;
      bin.b += b;
      return;
    }
  }
  if (bins.length < MAX_BINS) {
    bins.push({ key, n: 1, r, g, b });
    return;
  }
  // Overflow: merge into the nearest existing bin (by bin average color).
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < bins.length; i++) {
    const bin = bins[i];
    const dr = bin.r / bin.n - r;
    const dg = bin.g / bin.n - g;
    const db = bin.b / bin.n - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const bin = bins[best];
  bin.n++;
  bin.r += r;
  bin.g += g;
  bin.b += b;
}

/** Merge `src` bins into `dst` (used by the symmetry pair-merge). */
function mergeBins(dst: CellAcc, src: CellAcc): void {
  for (const bin of src.bins) {
    const bins = dst.bins;
    let found = false;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].key === bin.key) {
        bins[i].n += bin.n;
        bins[i].r += bin.r;
        bins[i].g += bin.g;
        bins[i].b += bin.b;
        found = true;
        break;
      }
    }
    if (!found) {
      if (bins.length < MAX_BINS) {
        bins.push({ ...bin });
      } else {
        let best = 0;
        let bestD = Infinity;
        const ar = bin.r / bin.n;
        const ag = bin.g / bin.n;
        const ab = bin.b / bin.n;
        for (let i = 0; i < bins.length; i++) {
          const dr = bins[i].r / bins[i].n - ar;
          const dg = bins[i].g / bins[i].n - ag;
          const db = bins[i].b / bins[i].n - ab;
          const d = dr * dr + dg * dg + db * db;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        bins[best].n += bin.n;
        bins[best].r += bin.r;
        bins[best].g += bin.g;
        bins[best].b += bin.b;
      }
    }
  }
  dst.n += src.n;
}

/**
 * Resolve a cell's display color: the dominant bin's average, unless a
 * high-contrast minority bin with a meaningful share out-scores it (salient
 * feature protection — keeps eyes/emblems from being averaged away).
 */
function resolveCellColor(acc: CellAcc): number {
  const bins = acc.bins;
  if (bins.length === 0) return 0x9aa3ad;
  // Dominant bin by sample count (key ties broken low for determinism).
  let dom = bins[0];
  for (const bin of bins) {
    if (bin.n > dom.n || (bin.n === dom.n && bin.key < dom.key)) dom = bin;
  }
  let best = dom;
  let bestScore = dom.n;
  const domR = dom.r / dom.n;
  const domG = dom.g / dom.n;
  const domB = dom.b / dom.n;
  for (const bin of bins) {
    if (bin === dom) continue;
    if (bin.n / acc.n < SALIENT_MIN_SHARE) continue;
    const dr = bin.r / bin.n - domR;
    const dg = bin.g / bin.n - domG;
    const db = bin.b / bin.n - domB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / MAX_COLOR_DIST;
    if (dist < SALIENT_MIN_CONTRAST) continue;
    const score = bin.n * (1 + SALIENT_BOOST * dist);
    if (score > bestScore || (score === bestScore && bin.key < best.key)) {
      best = bin;
      bestScore = score;
    }
  }
  const r = Math.round(best.r / best.n) & 0xff;
  const g = Math.round(best.g / best.n) & 0xff;
  const b = Math.round(best.b / best.n) & 0xff;
  return (r << 16) | (g << 8) | b;
}

/**
 * Record high-contrast minority bins that LOST the cell pick as rescue
 * candidates, keyed by quantized color family; per family the cell where the
 * color had its highest share wins (ties break on the lower cell key).
 */
function collectRescueCandidates(
  acc: CellAcc,
  chosenRgb: number,
  cellKey: number,
  rescue: Map<number, { share: number; cellKey: number; rgb: number }>,
): void {
  const cr = (chosenRgb >> 16) & 0xff;
  const cg = (chosenRgb >> 8) & 0xff;
  const cb = chosenRgb & 0xff;
  for (const bin of acc.bins) {
    const share = bin.n / acc.n;
    if (share < RESCUE_MIN_SHARE) continue;
    const br = bin.r / bin.n;
    const bg = bin.g / bin.n;
    const bb = bin.b / bin.n;
    const dr = br - cr;
    const dg = bg - cg;
    const db = bb - cb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / MAX_COLOR_DIST;
    if (dist < SALIENT_MIN_CONTRAST) continue;
    const family = quantKey(Math.round(br) & 0xff, Math.round(bg) & 0xff, Math.round(bb) & 0xff);
    const prev = rescue.get(family);
    if (!prev) {
      if (rescue.size >= MAX_RESCUE_FAMILIES) continue;
      const r = Math.round(br) & 0xff;
      const g = Math.round(bg) & 0xff;
      const b = Math.round(bb) & 0xff;
      rescue.set(family, { share, cellKey, rgb: (r << 16) | (g << 8) | b });
    } else if (share > prev.share || (share === prev.share && cellKey < prev.cellKey)) {
      const r = Math.round(br) & 0xff;
      const g = Math.round(bg) & 0xff;
      const b = Math.round(bb) & 0xff;
      rescue.set(family, { share, cellKey, rgb: (r << 16) | (g << 8) | b });
    }
  }
}

/** Cell mean color as [r,g,b] floats (for the symmetry color check). */
function cellMean(acc: CellAcc): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const bin of acc.bins) {
    r += bin.r;
    g += bin.g;
    b += bin.b;
  }
  const n = Math.max(1, acc.n);
  return [r / n, g / n, b / n];
}

// ---- mirror-plane detection & symmetry merge --------------------------------

/**
 * Detect a mirror plane perpendicular to X by comparing a coarse occupancy
 * grid of sampled vertex positions against its reflection, searching candidate
 * plane positions near the AABB center. Returns the plane's world X, or null
 * when the shape is not near-symmetric. Bounded by a fixed point budget.
 */
export function detectMirrorPlaneX(
  meshes: THREE.Mesh[],
  box: THREE.Box3,
  size: THREE.Vector3,
): number | null {
  const sx = Math.max(size.x, 1e-6) / SYM_RES;
  const sy = Math.max(size.y, 1e-6) / SYM_RES;
  const sz = Math.max(size.z, 1e-6) / SYM_RES;

  // Count points first so we can stride to the budget.
  let totalPoints = 0;
  for (const mesh of meshes) {
    const pos = mesh.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (pos) totalPoints += pos.count;
  }
  if (totalPoints < 3) return null;
  const stride = Math.max(1, Math.ceil(totalPoints / SYM_POINT_BUDGET));

  const occ = new Set<number>();
  const v = new THREE.Vector3();
  const clampIdx = (i: number): number => Math.min(SYM_RES - 1, Math.max(0, i));
  for (const mesh of meshes) {
    const pos = mesh.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    const mw = mesh.matrixWorld;
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw);
      const ix = clampIdx(Math.floor((v.x - box.min.x) / sx));
      const iy = clampIdx(Math.floor((v.y - box.min.y) / sy));
      const iz = clampIdx(Math.floor((v.z - box.min.z) / sz));
      occ.add(ix + iy * SYM_RES + iz * SYM_RES * SYM_RES);
    }
  }
  if (occ.size === 0) return null;

  const center = (box.min.x + box.max.x) / 2;
  let bestScore = -1;
  let bestX = center;
  let bestAbsK = Infinity;
  for (let k = -12; k <= 12; k++) {
    const xc = center + k * sx * 0.5;
    let match = 0;
    for (const key of occ) {
      const ix = key % SYM_RES;
      const rest = key - ix;
      const wx = box.min.x + (ix + 0.5) * sx;
      const rx = 2 * xc - wx;
      const rix = Math.floor((rx - box.min.x) / sx);
      let hit = false;
      for (const d of [0, -1, 1]) {
        const cxi = rix + d;
        if (cxi < 0 || cxi >= SYM_RES) continue;
        if (occ.has(cxi + rest)) {
          hit = true;
          break;
        }
      }
      if (hit) match++;
    }
    const score = match / occ.size;
    if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && Math.abs(k) < bestAbsK)) {
      bestScore = score;
      bestX = xc;
      bestAbsK = Math.abs(k);
    }
  }
  return bestScore >= SYM_GEO_THRESHOLD ? bestX : null;
}

function mirrorKeyOf(key: number, dim: number): number {
  const cx = key % dim;
  return key - cx + (dim - 1 - cx);
}

/**
 * True when the sampled cells are also symmetric in COLOR across the aligned
 * plane: enough cells have an existing mirror cell whose mean color is close.
 */
function cellsColorSymmetric(cells: Map<number, CellAcc>, dim: number): boolean {
  if (cells.size === 0) return false;
  let matched = 0;
  for (const [key, acc] of cells) {
    const other = cells.get(mirrorKeyOf(key, dim));
    if (!other) continue;
    const a = cellMean(acc);
    const b = cellMean(other);
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / MAX_COLOR_DIST;
    if (dist <= SYM_COLOR_TOL) matched++;
  }
  return matched / cells.size >= SYM_COLOR_THRESHOLD;
}

/**
 * Make the cell map exactly mirror-symmetric: matched pairs share a merged
 * color histogram (bones stay per-side); one-sided cells are mirror-filled,
 * with the bone mapped to its lateral counterpart by name (skipped when a
 * skeleton exists but the bone has no mirror — a wrong-side attach would
 * animate incorrectly).
 */
function mirrorMergeCells(cells: Map<number, CellAcc>, dim: number, boneNames: string[]): void {
  const mirrorBone = buildMirrorBoneMap(boneNames);
  const snapshot = [...cells.keys()].sort((a, b) => a - b);
  for (const key of snapshot) {
    const mkey = mirrorKeyOf(key, dim);
    if (mkey === key) continue;
    const acc = cells.get(key)!;
    const other = cells.get(mkey);
    if (other) {
      if (key < mkey) {
        // Merge both histograms once; both cells resolve to the same color.
        mergeBins(acc, other);
        other.bins = acc.bins;
        other.n = acc.n;
      }
      continue;
    }
    // One-sided cell: mirror-fill.
    let bones: Map<number, number> | null = null;
    if (boneNames.length > 0) {
      if (!acc.bones) continue; // rigged model but unbound cell — skip
      let bestBone = -1;
      let bestVotes = -1;
      for (const [b, v] of acc.bones) {
        if (v > bestVotes || (v === bestVotes && b < bestBone)) {
          bestVotes = v;
          bestBone = b;
        }
      }
      const mb = bestBone >= 0 ? mirrorBone[bestBone] : -1;
      if (mb < 0) continue; // no lateral counterpart — leave asymmetric
      bones = new Map([[mb, bestVotes]]);
    }
    cells.set(mkey, { bins: acc.bins, n: acc.n, bones });
  }
}

// ---- bone name mirroring -----------------------------------------------------

const LATERAL_SEP = /[_.\-\s:]/;

/**
 * Lateral counterpart of a bone name ("LeftArm" -> "RightArm", "hand_l" ->
 * "hand_r", "armL" -> "armR"). Returns null when the name carries no
 * recognizable laterality (central bones like "spine" mirror to themselves).
 */
export function mirrorBoneName(name: string): string | null {
  const left = /left/i.exec(name);
  const right = /right/i.exec(name);
  if (left && right) return null;
  if (left) {
    return name.slice(0, left.index) + matchCase(left[0], "right") + name.slice(left.index + 4);
  }
  if (right) {
    return name.slice(0, right.index) + matchCase(right[0], "left") + name.slice(right.index + 5);
  }
  if (name.length > 1) {
    const last = name[name.length - 1];
    if (/[lr]/i.test(last)) {
      const prev = name[name.length - 2];
      const camel = last === last.toUpperCase() && /[a-z0-9]/.test(prev);
      if (LATERAL_SEP.test(prev) || camel) {
        return name.slice(0, -1) + swapLR(last);
      }
    }
    const first = name[0];
    if (/[lr]/i.test(first) && LATERAL_SEP.test(name[1])) {
      return swapLR(first) + name.slice(1);
    }
  }
  return null;
}

function swapLR(c: string): string {
  if (c === "l") return "r";
  if (c === "L") return "R";
  if (c === "r") return "l";
  return "L";
}

function matchCase(src: string, repl: string): string {
  if (src === src.toUpperCase()) return repl.toUpperCase();
  if (src[0] === src[0].toUpperCase()) return repl[0].toUpperCase() + repl.slice(1);
  return repl;
}

/** Bone index -> mirrored bone index; self for central bones, -1 if unmappable. */
function buildMirrorBoneMap(names: string[]): Int32Array {
  const byName = new Map<string, number>();
  for (let i = 0; i < names.length; i++) {
    if (!byName.has(names[i])) byName.set(names[i], i);
  }
  const out = new Int32Array(names.length);
  for (let i = 0; i < names.length; i++) {
    const cand = mirrorBoneName(names[i]);
    if (cand === null) {
      out[i] = i; // central — its own mirror
    } else {
      const j = byName.get(cand);
      out[i] = j === undefined ? -1 : j;
    }
  }
  return out;
}

// ---- deterministic capping ---------------------------------------------------

/**
 * Pick at most `cap` keys from the (ascending-sorted) key list with an even
 * error-diffusion stride, keeping mirrored pairs together when `mirrored`.
 * Deterministic: depends only on the key set.
 */
function capKeys(sortedKeys: number[], dim: number, mirrored: boolean, cap: number): number[] {
  // Group into units (mirror pairs stay atomic so capping keeps symmetry).
  const units: number[][] = [];
  if (mirrored) {
    const keySet = new Set(sortedKeys);
    const seen = new Set<number>();
    for (const k of sortedKeys) {
      if (seen.has(k)) continue;
      const m = mirrorKeyOf(k, dim);
      if (m !== k && keySet.has(m) && !seen.has(m)) {
        units.push(k < m ? [k, m] : [m, k]);
        seen.add(k);
        seen.add(m);
      } else {
        units.push([k]);
        seen.add(k);
      }
    }
  } else {
    for (const k of sortedKeys) units.push([k]);
  }

  const ratio = cap / sortedKeys.length;
  const kept: number[] = [];
  let credit = 0;
  for (const unit of units) {
    credit += unit.length * ratio;
    if (credit >= unit.length && kept.length + unit.length <= cap) {
      for (const k of unit) kept.push(k);
      credit -= unit.length;
    }
  }
  kept.sort((a, b) => a - b);
  return kept;
}

// ---- skinning helpers ----------------------------------------------------------

/** Per-vertex dominant bone index (argmax skin weight), or null if unskinned. */
function computeDominantBones(
  geo: THREE.BufferGeometry,
  skeleton: THREE.Skeleton | null,
): Int32Array | null {
  if (!skeleton) return null;
  const si = geo.getAttribute("skinIndex") as THREE.BufferAttribute | undefined;
  const sw = geo.getAttribute("skinWeight") as THREE.BufferAttribute | undefined;
  if (!si || !sw) return null;
  const n = si.count;
  const out = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    let best = 0;
    let bestW = -1;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(v, k);
      if (w > bestW) {
        bestW = w;
        best = si.getComponent(v, k);
      }
    }
    out[v] = best;
  }
  return out;
}

function pickSampler(
  samplers: ColorSampler[],
  groups: THREE.BufferGeometry["groups"] | null,
  vertexStart: number,
): ColorSampler {
  if (samplers.length === 0) return () => 0x9aa3ad;
  if (samplers.length === 1 || !groups) return samplers[0];
  for (const g of groups) {
    if (vertexStart >= g.start && vertexStart < g.start + g.count) {
      const mi = g.materialIndex ?? 0;
      return samplers[mi] ?? samplers[0];
    }
  }
  return samplers[0];
}
