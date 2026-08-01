// ---------------------------------------------------------------------------
// Image → voxel-character import pipeline for the Character Builder.
//
// Step 1 (AI background removal): an imported photo/illustration is run through
// an in-browser segmentation model (`@imgly/background-removal`, lazy-loaded so
// the ~model weights are only fetched when the feature is first used) to strip
// the background, leaving a clean subject cutout with an alpha channel.
//
// Step 2 (voxelization): the cutout is cropped to its opaque bounds, scaled to
// fit the character grid, and every sufficiently-opaque pixel becomes a small
// slab of voxels (extruded along Z) coloured by that pixel — turning a flat
// image into an editable, standing voxel character (feet at y=0, Y-up).
//
// Bounded + capped (CHAR_MAX_VOXELS). Never imports Engine.ts.
// ---------------------------------------------------------------------------

import { CHAR_MAX_VOXELS, clampDim } from "@/character/types";

/** Accept attribute for the image file picker. */
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/bmp";

/** Default front-to-back thickness (voxels) of the extruded image slab. */
export const DEFAULT_IMAGE_DEPTH = 3;
/** Alpha (0-255) at/above which a cutout pixel becomes a solid voxel. */
const ALPHA_SOLID = 128;

/** Progress phases reported by {@link removeImageBackground}. */
export type BgRemovalPhase = "fetch" | "compute";

/** A loaded source image plus an object URL for previewing it. */
export interface LoadedImage {
  bitmap: ImageBitmap;
  /** Object URL of the ORIGINAL file (revoke when done). */
  url: string;
  width: number;
  height: number;
}

/** Result of voxelizing a cutout image. */
export interface ImageVoxelResult {
  /** Flat [x, y, z, rgb] groups for the editor grid. */
  cells: number[];
  /** Number of filled voxels. */
  voxelCount: number;
  /** Grid edge length used. */
  dim: number;
  /** True when the voxel cap was hit and some pixels were dropped. */
  capped: boolean;
}

/** Decode a user-selected image file into an ImageBitmap + preview URL. */
export async function loadImageFile(file: File): Promise<LoadedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (PNG, JPG, WebP, …).");
  }
  const bitmap = await createImageBitmap(file);
  return {
    bitmap,
    url: URL.createObjectURL(file),
    width: bitmap.width,
    height: bitmap.height,
  };
}

/**
 * Remove the background from an image with the in-browser segmentation model.
 * The model + WASM runtime are lazy-loaded on first use (a one-time download),
 * so this can be slow the first time and fast afterwards. Returns the cutout as
 * an ImageBitmap (transparent background) plus an object URL for previewing.
 */
export async function removeImageBackground(
  file: File | Blob,
  onProgress?: (phase: BgRemovalPhase, ratio: number) => void,
): Promise<{ bitmap: ImageBitmap; blob: Blob; url: string }> {
  const { removeBackground } = await import("@imgly/background-removal");
  const blob = await removeBackground(file, {
    output: { format: "image/png" },
    progress: (key, current, total) => {
      if (!onProgress || total <= 0) return;
      // Keys look like "fetch:<asset>" while downloading the model and
      // "compute:inference" while running it.
      const phase: BgRemovalPhase = key.startsWith("compute")
        ? "compute"
        : "fetch";
      onProgress(phase, Math.min(1, current / total));
    },
  });
  const bitmap = await createImageBitmap(blob);
  return { bitmap, blob, url: URL.createObjectURL(blob) };
}

/** Draw an image source onto a fresh 2D canvas and read its pixels. */
function readPixels(
  src: CanvasImageSource,
  w: number,
  h: number,
  smooth: boolean,
  sx = 0,
  sy = 0,
  sw = w,
  sh = h,
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.imageSmoothingEnabled = smooth;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** Find the bounding box of pixels with alpha ≥ ALPHA_SOLID. */
function opaqueBounds(
  data: ImageData,
): { x: number; y: number; w: number; h: number } | null {
  const { width, height, data: px } = data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] >= ALPHA_SOLID) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null; // fully transparent
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Voxelize a cutout image (transparent background) into a standing voxel
 * character. The subject is cropped to its opaque bounds, scaled to fit a
 * `dim`-edge grid, centred horizontally with feet at y=0, and extruded `depth`
 * voxels along Z. Each opaque pixel contributes a coloured voxel column.
 */
export function imageToVoxelCells(
  bitmap: ImageBitmap,
  dimInput: number,
  depthInput = DEFAULT_IMAGE_DEPTH,
): ImageVoxelResult {
  const dim = clampDim(dimInput);
  const depth = Math.max(1, Math.min(dim, Math.round(depthInput)));

  // Read the cutout at native size to locate the subject.
  const full = readPixels(bitmap, bitmap.width, bitmap.height, false);
  const bounds = opaqueBounds(full);
  if (!bounds) {
    return { cells: [], voxelCount: 0, dim, capped: false };
  }

  // Scale the cropped subject to fit within the grid (preserve aspect).
  const scale = Math.min(dim / bounds.w, dim / bounds.h);
  const tw = Math.max(1, Math.min(dim, Math.round(bounds.w * scale)));
  const th = Math.max(1, Math.min(dim, Math.round(bounds.h * scale)));
  const small = readPixels(
    bitmap,
    tw,
    th,
    true,
    bounds.x,
    bounds.y,
    bounds.w,
    bounds.h,
  );

  const offX = Math.floor((dim - tw) / 2);
  const zStart = Math.floor((dim - depth) / 2);
  const cells: number[] = [];
  let voxelCount = 0;
  let capped = false;

  outer: for (let py = 0; py < th; py++) {
    // Top image row → top of grid; bottom row (feet) → y=0.
    const gy = th - 1 - py;
    for (let px = 0; px < tw; px++) {
      const i = (py * tw + px) * 4;
      if (small.data[i + 3] < ALPHA_SOLID) continue;
      const rgb =
        (small.data[i] << 16) | (small.data[i + 1] << 8) | small.data[i + 2];
      const gx = offX + px;
      for (let z = zStart; z < zStart + depth; z++) {
        if (voxelCount >= CHAR_MAX_VOXELS) {
          capped = true;
          break outer;
        }
        cells.push(gx, gy, z, rgb);
        voxelCount++;
      }
    }
  }

  return { cells, voxelCount, dim, capped };
}
