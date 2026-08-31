# Seed worlds — Minecraft-style chunks (Mine-Loader)

**Repo:** https://github.com/MolochDaGod/mine-loader  
**Client:** `artifacts/voxelcraft`

## Goal

Create **normal seed environments** from a numeric **seed**, generated as a grid of **Minecraft-like 16×16 chunks** — not a single noise blob scaled to world size.

## Model

| Concept | Detail |
|---------|--------|
| **Seed** | `uint32` on the world row / local save (`WorldState.seed`) |
| **MC chunk** | `MC_CHUNK_SIZE = 16` blocks (X/Z) |
| **Loaded window** | `CHUNK_SIZES[chunkIdx]` square (16…1024) |
| **Noise UV** | Absolute `x / NOISE_REF` (`NOISE_REF = 1024`) so frequency does **not** depend on window size |

`chunkIdx` only chooses **how much** of the seed field is materialised. Terrain at (x,z) for a given seed is stable if you grow the window.

## Studio parity (do not invent a second planet)

Gold world: `https://grudox.grudge-studio.com/studio/` (`@workspace/voxel-engine` `TerrainGenerator`).

| Knob | Studio | Mine-Loader (`DEFAULTS`) |
|------|--------|--------------------------|
| Frequency | world voxel × `0.012` | `(x / NOISE_REF) * scale` with `scale = 0.012 * NOISE_REF` (12.288) |
| Water | Y 20 / max ~90 | `waterLvl` 24 / `maxHeight` 90 |
| Snow | Y 56 | `snowPct` 62 |

Do **not** ship `scale: 0.2` — that is a giant smooth blob, not studio rolling hills.

## Code

| Path | Role |
|------|------|
| `src/lib/chunkWorld/constants.ts` | `MC_CHUNK_SIZE`, `NOISE_REF`, coords |
| `src/lib/chunkWorld/terrainSample.ts` | Pure column height/biome |
| `src/lib/chunkWorld/mcChunk.ts` | `generateMcChunk`, `assembleWorldFromMcChunks` |
| `src/lib/voxelEngine.ts` → `computeWorldOverview` | Assembles window from MC chunks (setup map + genWorld share this) |

```ts
import { generateMcChunk, assembleWorldFromMcChunks, MC_CHUNK_SIZE } from "./chunkWorld";

// One 16×16 unit
const ch = generateMcChunk(cx, cz, samplers);

// Full playable square for Setup / Play
const { heights, biome } = assembleWorldFromMcChunks(worldSize, samplers);
```

## UI

**World** tab (`WorldControls`): seed + size slider shows **N×N Minecraft chunks**.  
**Setup** map (`WorldMap` / `computeWorldOverview`): same assembly as 3D gen.

## Create a world

1. Lobby → create private world (server assigns seed) **or** solo → set seed in World tab  
2. Pick size (more chunks = larger window)  
3. **Regenerate World** / enter Play  

## Tests

```bash
pnpm --filter @workspace/voxelcraft exec vitest run src/lib/chunkWorld/mcChunk.test.ts
```

## Note on Warlord Genesis

Chunk open-map work that landed under `warlord-genesis` was **mis-targeted**. Authoritative seed-chunk terrain for fleet Minecraft-style play is **Mine-Loader** only.
