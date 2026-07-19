# Three.js rendering & loaders (Mine-Loader / Voxel Realms)

**Pinned:** Three.js **0.185.x** via pnpm catalog (`pnpm-workspace.yaml`).  
**Module:** `artifacts/voxelcraft/src/lib/renderPipeline.ts` + `modelLibrary.ts`.

## Goals

1. **Smooth boss fights** — stable frame time, readable telegraphs, crisp local shadows.
2. **One loader path** — Meshopt + DRACO, local then CDN fallback.
3. **Consistent color** — sRGB textures + ACES filmic so HP bars / rings match world lighting.

## Renderer defaults

| Setting | Value | Why |
|---------|--------|-----|
| `powerPreference` | `high-performance` | Prefer discrete GPU |
| `antialias` | `false` | Voxel/fill-rate; soft edges from tone map |
| `pixelRatio` | `min(dpr, 1.5)` | Biggest fill-rate win on retina |
| `outputColorSpace` | `SRGBColorSpace` | Correct albedo / UI parity |
| `toneMapping` | `ACESFilmicToneMapping` | Film look; emissive FX pop |
| `toneMappingExposure` | `0.95` | Room for fire / slam rings |
| `shadowMap` | `PCFSoft` @ **1024** | Quality/cost balance |
| Shadow frustum | **~48u** around player in play | Sharp boss arena shadows |

Use `createGameRenderer(canvas)` / `configureGameRenderer(renderer)` — do not fork one-off WebGL settings.

## Loaders / importers

| Format | Path | Notes |
|--------|------|--------|
| **GLB / glTF** | `getGltfLoader()` | Meshopt always; DRACO wasm from gstatic; `cdnKey` → R2 fallback |
| **FBX** | `FBXLoader` + shared `LoadingManager` | Characters / legacy props |
| **OBJ+MTL** | `OBJLoader` / `MTLLoader` | Rare packs |
| **efjson** | Epic Fight loader | Voxel figures |

**Rules**

- Prefer **isMesh / isSkinnedMesh** flags over `instanceof` (multi-three graph risk).
- Skinned meshes: **`frustumCulled = false`** (bind-pose AABB wrong).
- Color maps: **`colorSpace = SRGBColorSpace`**.
- Dispose geometries/materials/textures on teardown; dispose DRACO via `disposeSharedLoaders()` only on full SPA exit.

## Instancing

- Static scatter (palms, rocks): **InstancedMesh batches** in `voxelEngine` (one draw call per submesh).
- Harvest debris: shared InstancedMesh pool (`harvest/debrisPool`).
- Boss slam: **not** instanced — one telegraph group (fill + edge + pulse).

## Boss combat readability

| Cue | Implementation |
|-----|----------------|
| AOE zone | Dual ring (disk fill + edge) full radius immediately |
| Timing | White pulse expands 0→1 with windup; HUD slam meter |
| Stages | HUD pips 1–3 + enrage badges; ground ring color ramp |
| Hint line | `CombatBossInfo.hint` (“DODGE NOW”, “Stage 2 — watch slams”) |

Play **The Hollow Arena** or Fallen Kings portal to validate.

## What not to add (yet)

- Full-screen bloom/SSAO every frame — too expensive on large chunk meshes.
- KTX2 transcoder — only when R2 assets ship BasisU; then wire `KTX2Loader` onto the shared GLTFLoader once.

## Verify

```bash
pnpm install
pnpm --filter @workspace/voxelcraft run typecheck
pnpm run build:web
```
