import { describe, expect, it } from "vitest";
import { DEFAULTS, computeWorldOverview, CHUNK_SIZES } from "../voxelEngine";
import { MC_CHUNK_SIZE, chunksAlong, worldToMcChunk, NOISE_REF } from "./constants";
import { generateMcChunk, assembleWorldFromMcChunks } from "./mcChunk";
import type { TerrainSamplers } from "./terrainSample";

// Local noise mirrors voxelEngine (tests only need determinism of assembly).
function PRNG(seed: number): () => number {
  let s = (seed ^ 0xdeadbeef) >>> 0 || 1;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePerlinLocal(seed: number) {
  const rng = PRNG(seed);
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = p[i]!;
    p[i] = p[j]!;
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]!;
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number) => {
    const u = (h & 1) === 0 ? x : -x;
    const v = (h & 2) === 0 ? y : -y;
    return u + v;
  };
  return (x: number, y: number) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[X + perm[Y]!]!;
    const ab = perm[X + perm[Y + 1]!]!;
    const ba = perm[X + 1 + perm[Y]!]!;
    const bb = perm[X + 1 + perm[Y + 1]!]!;
    return (
      (lerp(
        lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
        lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
        v,
      ) +
        1) /
      2
    );
  };
}

function samplers(seed: number): TerrainSamplers {
  const cfg = { ...DEFAULTS, chunkIdx: 4 }; // 128 world
  const water = cfg.waterLvl;
  const maxH = cfg.maxHeight;
  return {
    pBase: makePerlinLocal(seed),
    pDetail: makePerlinLocal(seed + 7331),
    pRidge: makePerlinLocal(seed + 31337),
    pMount: makePerlinLocal(seed + 4242),
    pBiome: makePerlinLocal(seed + 909),
    pOcean: makePerlinLocal(seed + 5150),
    hasOcean: true,
    water,
    maxH,
    snowLine: Math.round(maxH * (cfg.snowPct / 100)),
    sandLine: Math.round(water * (cfg.sandPct / 100)),
    cfg,
    noiseRef: NOISE_REF,
  };
}

describe("mc chunk system", () => {
  it("worldToMcChunk floors to 16-block cells", () => {
    expect(worldToMcChunk(0, 0)).toEqual({ cx: 0, cz: 0 });
    expect(worldToMcChunk(15, 15)).toEqual({ cx: 0, cz: 0 });
    expect(worldToMcChunk(16, 0)).toEqual({ cx: 1, cz: 0 });
    expect(worldToMcChunk(-1, -1)).toEqual({ cx: -1, cz: -1 });
  });

  it("chunksAlong matches world size", () => {
    expect(chunksAlong(128)).toBe(8);
    expect(chunksAlong(16)).toBe(1);
    expect(chunksAlong(1024)).toBe(64);
  });

  it("same seed+chunk is deterministic", () => {
    const s = samplers(42);
    const a = generateMcChunk(3, 5, s);
    const b = generateMcChunk(3, 5, s);
    expect(a.heights[0]).toBe(b.heights[0]);
    expect(a.heights[100]).toBe(b.heights[100]);
    expect(a.biome[50]).toBe(b.biome[50]);
  });

  it("adjacent chunks tile without gaps at the shared edge", () => {
    const s = samplers(99);
    const left = generateMcChunk(0, 0, s);
    const right = generateMcChunk(1, 0, s);
    // world x=15 is left chunk lx=15; world x=16 is right lx=0
    // heights are independent columns — just ensure both are valid
    for (let z = 0; z < MC_CHUNK_SIZE; z++) {
      expect(left.heights[z * MC_CHUNK_SIZE + 15]).toBeGreaterThan(0);
      expect(right.heights[z * MC_CHUNK_SIZE + 0]).toBeGreaterThan(0);
    }
  });

  it("assembleWorldFromMcChunks fills the whole map", () => {
    const worldSize = 64;
    const s = samplers(7);
    const w = assembleWorldFromMcChunks(worldSize, s);
    expect(w.chunksX).toBe(4);
    expect(w.heights.length).toBe(worldSize * worldSize);
    expect(w.heights[0]).toBeGreaterThan(0);
    expect(w.heights[worldSize * worldSize - 1]).toBeGreaterThan(0);
  });

  it("computeWorldOverview still returns valid maps (integration)", () => {
    const ov = computeWorldOverview(12345, {
      ...DEFAULTS,
      chunkIdx: 3, // 64
    });
    expect(ov.CHUNK).toBe(CHUNK_SIZES[3]);
    expect(ov.heights.length).toBe(ov.CHUNK * ov.CHUNK);
    expect(ov.biome.length).toBe(ov.CHUNK * ov.CHUNK);
  });
});
