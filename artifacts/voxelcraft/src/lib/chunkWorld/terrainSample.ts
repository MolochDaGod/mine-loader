/**
 * Pure per-column terrain sample for the infinite seed field.
 * Used by MC-chunk generation and by computeWorldOverview (via chunk assembly).
 */

import type { EngineConfig } from "../voxelEngine";

export type NoiseFn = (x: number, y: number) => number;

export interface TerrainSample {
  height: number;
  /** 0 plains, 1 forest, 2 mountain, 3 beach */
  biome: number;
  mount: number;
}

export interface TerrainSamplers {
  pBase: NoiseFn;
  pDetail: NoiseFn;
  pRidge: NoiseFn;
  pMount: NoiseFn;
  pBiome: NoiseFn;
  pOcean: NoiseFn;
  hasOcean: boolean;
  water: number;
  maxH: number;
  snowLine: number;
  sandLine: number;
  cfg: EngineConfig;
  /** Noise UV divisor (NOISE_REF) so frequency is size-independent. */
  noiseRef: number;
}

function fbm(
  p: NoiseFn,
  x: number,
  y: number,
  oct: number,
  lac: number,
  gain: number,
): number {
  let v = 0;
  let a = 1;
  let f = 1;
  let mx = 0;
  for (let i = 0; i < oct; i++) {
    v += a * p(x * f, y * f);
    mx += a;
    a *= gain;
    f *= lac;
  }
  return mx > 0 ? v / mx : 0;
}

function oceanHeight(hi: number, o: number, water: number): number {
  // Soft basins: o high → sink toward deep water
  if (o < 0.48) return hi;
  const t = Math.min(1, (o - 0.48) / 0.35);
  const deep = Math.max(2, water - 8);
  return Math.round(hi * (1 - t * 0.85) + deep * (t * 0.85));
}

/** Sample one column at integer world block (x, z). */
export function sampleTerrainColumn(
  x: number,
  z: number,
  s: TerrainSamplers,
): TerrainSample {
  const cfg = s.cfg;
  const nx = x / s.noiseRef;
  const nz = z / s.noiseRef;

  const base = fbm(
    s.pBase,
    nx * cfg.scale + 10,
    nz * cfg.scale + 7,
    cfg.oct,
    cfg.lac,
    cfg.gain,
  );
  const detail =
    fbm(
      s.pDetail,
      nx * cfg.dscale + 30,
      nz * cfg.dscale + 20,
      Math.min(4, cfg.oct),
      2.0,
      0.5,
    ) * cfg.dmix;
  let ridge =
    1 -
    Math.abs(
      fbm(s.pRidge, nx * cfg.rscale + 60, nz * cfg.rscale + 50, 3, 2.0, 0.5) * 2 -
        1,
    );
  ridge = Math.pow(ridge, 2) * cfg.rmix;
  const mraw = fbm(s.pMount, nx * 1.4 + 5, nz * 1.4 + 9, 3, 2.0, 0.5);
  const mount = Math.max(0, (mraw - 0.52) / 0.48);

  let h = base * cfg.basemix + detail + ridge;
  h += mount * mount * 0.9;
  h = Math.pow(Math.max(0, h), cfg.exp);
  let hi = Math.max(1, Math.min(s.maxH, Math.round(h * (s.maxH - 2) + 2)));

  if (s.hasOcean) {
    const o = fbm(s.pOcean, nx * 1.3 + 21, nz * 1.3 + 13, 3, 2.0, 0.5);
    hi = oceanHeight(hi, o, s.water);
  }

  const beachLine = s.sandLine + 2;
  let biome: number;
  if (hi <= beachLine && hi > s.water - 1) biome = 3;
  else if (mount > 0.32 || hi >= s.snowLine - 6) biome = 2;
  else {
    const bn = fbm(s.pBiome, nx * 2.2 + 3, nz * 2.2 + 11, 3, 2.0, 0.5);
    biome = bn > 0.52 ? 1 : 0;
  }

  return { height: hi, biome, mount };
}
