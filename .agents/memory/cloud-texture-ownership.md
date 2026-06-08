---
name: Cloud texture ownership
description: Who owns/disposes the voxel engine's shared cloud CanvasTexture across rebuilds
---

The voxel engine's clouds (`buildClouds` in `voxelEngine.ts`) are voxel cubes
sharing ONE cached `CanvasTexture` (`cloudTex`, built by `getCloudTexture()`).

**Rule:** cloud *materials* are disposed per rebuild (in `buildClouds` and
`disposeGroup`), but the cloud *texture* is engine-owned and disposed ONLY at
engine teardown (`dispose()`), then nulled.

**Why:** in three.js `Material.dispose()` does NOT free its referenced textures
(`material.map`), and `disposeGroup` only disposes geometry+material — so the
shared `cloudTex` correctly survives cloud rebuilds and is not double-freed.

**How to apply:** if you ever make the cloud texture depend on theme/seed and
need to rebuild it, add an explicit invalidation that disposes + nulls
`cloudTex` before the next `getCloudTexture()` call. Don't rely on material
disposal to free it.
