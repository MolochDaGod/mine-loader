---
name: Blockbench bbmodel → engine assets
description: How to bring a Blockbench .bbmodel into the voxel engine, and the offline-conversion decision.
---

# Blockbench `.bbmodel` → voxel engine

The voxel engine has no runtime `.bbmodel` loader. To use a Blockbench model,
convert it **offline to GLB** with `.local/convert_bbmodel.mjs`, drop the GLB
under `artifacts/voxelcraft/public/assets/<dir>/`, and register it in a
modelLibrary catalog (`PROPS`/`CHARACTERS`/…) like any other GLB.

**Why:** the engine already has a GLTFLoader + `instantiate()` path that
bbox-normalizes and caches templates. Reusing it means a bbmodel becomes "just
another prop" with zero new runtime loader code, no new dependency, and the same
clone-detach lifecycle invariants as every other model.

**How to apply:**
- `node .local/convert_bbmodel.mjs <in.bbmodel> <out.glb>`. It bakes each
  `java_block` element's box geometry + per-element rotation-about-origin,
  splits primitives by texture index, and embeds the PNG textures
  NEAREST-filtered (hand-rolled GLB packer).
- bbmodel gotchas the converter already handles: faces with a null/missing
  texture are skipped; only element-level rotation is baked (single-level
  outliners have no group rotation — verify if a model uses nested groups);
  `box_uv:false` per-face UVs are used.
- After converting, treat the result as a shared cached template: instances are
  clones, so **detach only, never dispose** (disposing corrupts the template
  cache for later instantiations). Guard async `getTemplate().then()` with a
  token + `this.disposed` so a stale load can't attach after teardown/reset.
