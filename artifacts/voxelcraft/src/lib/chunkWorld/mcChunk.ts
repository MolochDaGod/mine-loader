/**
 * Generate one Minecraft-style 16×16 chunk of height + biome for a world seed.
 */

import {
  MC_CHUNK_SIZE,
  mcChunkOrigin,
  NOISE_REF,
} from "./constants";
import { sampleTerrainColumn, type TerrainSamplers } from "./terrainSample";

export interface McChunkData {
  cx: number;
  cz: number;
  /** Row-major local [lz * 16 + lx] absolute heights */
  heights: Int32Array;
  biome: Uint8Array;
  mountMask: Float32Array;
}

export function generateMcChunk(
  cx: number,
  cz: number,
  samplers: TerrainSamplers,
): McChunkData {
  const { ox, oz } = mcChunkOrigin(cx, cz);
  const n = MC_CHUNK_SIZE;
  const heights = new Int32Array(n * n);
  const biome = new Uint8Array(n * n);
  const mountMask = new Float32Array(n * n);

  for (let lz = 0; lz < n; lz++) {
    for (let lx = 0; lx < n; lx++) {
      const wx = ox + lx;
      const wz = oz + lz;
      const s = sampleTerrainColumn(wx, wz, samplers);
      const i = lz * n + lx;
      heights[i] = s.height;
      biome[i] = s.biome;
      mountMask[i] = s.mount;
    }
  }

  return { cx, cz, heights, biome, mountMask };
}

/**
 * Stamp MC chunks into a square world buffer [0, worldSize)².
 * World cells use local coords; generation uses absolute world = local
 * (origin at 0,0 of the loaded window — same as classic Mine-Loader).
 */
export function assembleWorldFromMcChunks(
  worldSize: number,
  samplers: TerrainSamplers,
): {
  heights: Int32Array;
  biome: Uint8Array;
  mountMask: Float32Array;
  chunksX: number;
  chunksZ: number;
} {
  const heights = new Int32Array(worldSize * worldSize);
  const biome = new Uint8Array(worldSize * worldSize);
  const mountMask = new Float32Array(worldSize * worldSize);

  const chunksX = Math.ceil(worldSize / MC_CHUNK_SIZE);
  const chunksZ = Math.ceil(worldSize / MC_CHUNK_SIZE);

  for (let cz = 0; cz < chunksZ; cz++) {
    for (let cx = 0; cx < chunksX; cx++) {
      const ch = generateMcChunk(cx, cz, samplers);
      const { ox, oz } = mcChunkOrigin(cx, cz);
      for (let lz = 0; lz < MC_CHUNK_SIZE; lz++) {
        const wz = oz + lz;
        if (wz < 0 || wz >= worldSize) continue;
        for (let lx = 0; lx < MC_CHUNK_SIZE; lx++) {
          const wx = ox + lx;
          if (wx < 0 || wx >= worldSize) continue;
          const src = lz * MC_CHUNK_SIZE + lx;
          const dst = wz * worldSize + wx;
          heights[dst] = ch.heights[src]!;
          biome[dst] = ch.biome[src]!;
          mountMask[dst] = ch.mountMask[src]!;
        }
      }
    }
  }

  return { heights, biome, mountMask, chunksX, chunksZ };
}

export { NOISE_REF };
