// Rasterizes the in-code ASCII pixel-art sprites (see sprites.ts) into cached
// crisp PNG data URLs. Each sprite is drawn once at native pixel resolution and
// reused everywhere; the consuming <img> upscales with image-rendering:pixelated
// so it stays sharp at any size. A 1px dark outline is generated automatically
// around every sprite's silhouette for a cohesive game-icon look.

import { OUTLINE, PALETTE, resolveSprite, spriteRows } from "./sprites";

const cache = new Map<string, string>();

function rasterize(token: string): string {
  const rows = spriteRows(token);
  const h = rows.length;
  const w = rows.reduce((m, r) => Math.max(m, r.length), 0);

  // Build a color grid (null = transparent).
  const grid: (string | null)[][] = [];
  for (let y = 0; y < h; y++) {
    const line = rows[y];
    const out: (string | null)[] = [];
    for (let x = 0; x < w; x++) {
      const ch = line[x] ?? ".";
      out.push(ch === "." || ch === " " ? null : (PALETTE[ch] ?? null));
    }
    grid.push(out);
  }

  // Auto-outline: any transparent cell adjacent (8-neighbour) to a filled,
  // non-outline cell becomes the outline color.
  const outlined: (string | null)[][] = grid.map((r) => r.slice());
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== null) continue;
      let touch = false;
      for (let dy = -1; dy <= 1 && !touch; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const ny = y + dy;
          const nx = x + dx;
          if (ny < 0 || ny >= h || nx < 0 || nx >= w) continue;
          const c = grid[ny][nx];
          if (c !== null && c !== OUTLINE) {
            touch = true;
            break;
          }
        }
      }
      if (touch) outlined[y][x] = OUTLINE;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = outlined[y][x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas.toDataURL("image/png");
}

// Returns a cached data URL for the sprite resolved from `token`. Caches by the
// canonical sprite key so aliases share one raster.
export function spriteUrl(token: string): string {
  const key = resolveSprite(token);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = "";
  try {
    url = rasterize(key);
  } catch {
    url = "";
  }
  cache.set(key, url);
  return url;
}
