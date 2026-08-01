import { resolveAssetUrl } from "../assets/cdn";

// Crosshair library — data + CSS-sprite helpers for the selectable reticle.
//
// The art is a set of 10 color sprite sheets (one PNG per color) shipped in
// public/assets/ui/crosshairs/. Each sheet is a 16x16 grid of 16px glyph cells
// (256x256 total); only the first ~7 rows are populated. We render one cell at a
// time via an upscaled, pixelated CSS background so the pixel art stays crisp at
// any HUD size.

import type { CSSProperties } from "react";

// Sheet geometry: 16 columns x 16 rows of cells.
export const CROSSHAIR_GRID = 16;

export interface CrosshairColor {
  id: string; // matches the file suffix: crosshairs_<id>.png
  label: string;
  hex: string; // swatch preview color (approximation of the art)
}

// Order chosen for a tidy swatch row; `id` maps to the shipped file name.
export const CROSSHAIR_COLORS: CrosshairColor[] = [
  { id: "white", label: "White", hex: "#ffffff" },
  { id: "black", label: "Black", hex: "#111111" },
  { id: "red", label: "Red", hex: "#ff4d4d" },
  { id: "orange", label: "Orange", hex: "#ff9a3c" },
  { id: "yellow", label: "Yellow", hex: "#ffe14d" },
  { id: "green", label: "Green", hex: "#5fd35f" },
  { id: "cyan", label: "Cyan", hex: "#4de1e1" },
  { id: "blue", label: "Blue", hex: "#4d9aff" },
  { id: "purple", label: "Purple", hex: "#b06bf0" },
  { id: "pink", label: "Pink", hex: "#ff7ad1" },
];

// The populated glyph cells as [col, row] pairs. Derived from the sheet layout:
// rows 1-5 are fully filled (16 each), row 0 is missing cols 6 & 7, and row 6
// holds cols 0-6 only. Generated rather than hand-listed so it can't drift.
function buildCells(): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let row = 0; row <= 6; row++) {
    const maxCol = row === 6 ? 6 : CROSSHAIR_GRID - 1;
    for (let col = 0; col <= maxCol; col++) {
      if (row === 0 && (col === 6 || col === 7)) continue;
      cells.push([col, row]);
    }
  }
  return cells;
}

export const CROSSHAIR_CELLS: ReadonlyArray<readonly [number, number]> =
  buildCells();
export const CROSSHAIR_COUNT = CROSSHAIR_CELLS.length;

export function clampStyleIndex(i: number): number {
  if (!Number.isFinite(i)) return 0;
  return Math.min(CROSSHAIR_COUNT - 1, Math.max(0, Math.floor(i)));
}

export function clampColorIndex(i: number): number {
  if (!Number.isFinite(i)) return 0;
  return Math.min(CROSSHAIR_COLORS.length - 1, Math.max(0, Math.floor(i)));
}

export function crosshairSheetUrl(colorIndex: number): string {
  const color = CROSSHAIR_COLORS[clampColorIndex(colorIndex)];
  return resolveAssetUrl(`${import.meta.env.BASE_URL}assets/ui/crosshairs/crosshairs_${color.id}.png`);
}

// Build the background CSS for a single sprite cell scaled to `size` pixels.
export function crosshairCss(
  styleIndex: number,
  colorIndex: number,
  size: number,
  opacity = 1,
): CSSProperties {
  const [col, row] = CROSSHAIR_CELLS[clampStyleIndex(styleIndex)];
  const sheet = size * CROSSHAIR_GRID;
  return {
    width: size,
    height: size,
    backgroundImage: `url("${crosshairSheetUrl(colorIndex)}")`,
    backgroundRepeat: "no-repeat",
    backgroundSize: `${sheet}px ${sheet}px`,
    backgroundPosition: `-${col * size}px -${row * size}px`,
    imageRendering: "pixelated",
    opacity,
  };
}
