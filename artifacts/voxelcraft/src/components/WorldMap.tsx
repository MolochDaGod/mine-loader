import { useEffect, useMemo, useRef } from "react";
import {
  computeWorldOverview,
  DEFAULTS,
  type EngineConfig,
  type WorldOverview,
} from "@/lib/voxelEngine";

/* =====================================================
   WORLD MAP (2D overhead preview)
   Renders the seed-deterministic world overview (the SAME data genWorld
   consumes) to a 2D canvas: height-shaded biome colors, water depth,
   snowcaps, and markers for villages, enemy camps, and the underground
   cavern/dungeon entrances. No THREE.js — safe on the pre-game setup screen
   before the 3D engine ever boots.
===================================================== */

interface Props {
  seed: number;
  cfg?: EngineConfig;
  className?: string;
  /** show the village/enemy/cavern markers (default true) */
  markers?: boolean;
}

/** Paint the overview into an ImageData (one pixel per world column). */
export function paintOverview(ov: WorldOverview, img: ImageData) {
  const { CHUNK, WATER, heights, biome, snowLine } = ov;
  const data = img.data;
  const maxH = Math.max(1, ov.heights.reduce((m, h) => (h > m ? h : m), 1));
  for (let z = 0; z < CHUNK; z++)
    for (let x = 0; x < CHUNK; x++) {
      const idx = z * CHUNK + x;
      const h = heights[idx];
      let r: number, g: number, b: number;
      if (h < WATER) {
        // water: deeper = darker blue
        const d = Math.min(1, (WATER - h) / 24);
        r = 38 - d * 18;
        g = 92 - d * 40;
        b = 168 - d * 50;
      } else {
        const bio = biome[idx];
        if (h >= snowLine) {
          r = 235;
          g = 240;
          b = 245;
        } else if (bio === 3) {
          r = 216;
          g = 200;
          b = 148;
        } else if (bio === 2) {
          r = 138;
          g = 132;
          b = 124;
        } else if (bio === 1) {
          r = 46;
          g = 110;
          b = 52;
        } else {
          r = 96;
          g = 152;
          b = 72;
        }
        // height shading: higher ground reads brighter
        const shade = 0.62 + 0.38 * Math.min(1, h / maxH);
        r *= shade;
        g *= shade;
        b *= shade;
      }
      const o = idx * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  scale: number,
  fill: string,
  shape: "circle" | "diamond",
) {
  const px = (x + 0.5) * scale;
  const pz = (z + 0.5) * scale;
  const r = Math.max(4, scale * 2.4);
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(px, pz, r, 0, Math.PI * 2);
  } else {
    ctx.moveTo(px, pz - r);
    ctx.lineTo(px + r, pz);
    ctx.lineTo(px, pz + r);
    ctx.lineTo(px - r, pz);
    ctx.closePath();
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.25);
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.stroke();
}

/** Render size: the bitmap is CHUNK×CHUNK columns, upscaled for markers. */
const MARKER_UPSCALE = 2;

export function WorldMap({ seed, cfg = DEFAULTS, className, markers = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // The overview is deterministic per (seed,cfg) — memo so tab switches on
  // the setup screen don't recompute a 512×512 noise field every render.
  const overview = useMemo(() => computeWorldOverview(seed, cfg), [seed, cfg]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { CHUNK } = overview;
    const scale = MARKER_UPSCALE;
    canvas.width = CHUNK * scale;
    canvas.height = CHUNK * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // paint terrain at 1px/column, then upscale (nearest-neighbour keeps the
    // crisp voxel look)
    const base = document.createElement("canvas");
    base.width = CHUNK;
    base.height = CHUNK;
    const bctx = base.getContext("2d");
    if (!bctx) return;
    const img = bctx.createImageData(CHUNK, CHUNK);
    paintOverview(overview, img);
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0, canvas.width, canvas.height);

    if (markers) {
      for (const v of overview.villages)
        drawMarker(ctx, v.x, v.z, scale, "#ffd75e", "circle");
      for (const e of overview.enemies)
        drawMarker(ctx, e.x, e.z, scale, "#ff5e5e", "diamond");
      for (const c of overview.caverns)
        drawMarker(
          ctx,
          c.x,
          c.z,
          scale,
          c.dungeon ? "#b06effff" : "#8f6f4b",
          "diamond",
        );
    }
  }, [overview, markers]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ imageRendering: "pixelated", width: "100%", height: "auto" }}
      aria-label="World map preview"
    />
  );
}
