---
name: Pixel-art block texture atlas
description: How the voxel engine's block face textures are sourced from a single pixel-art atlas, and the invariant that keeps non-atlas runs from breaking.
---

# Block texture atlas

The attached pixel-art block GLBs all share ONE embedded PNG atlas
(`Blocks_PixelArt`, 80×80 = a 5×5 grid of 16px tiles). It was extracted to
`artifacts/voxelcraft/public/assets/blocks/atlas.png` and is loaded once per
engine instance, sliced per-tile into Nearest-filtered CanvasTextures, and used
to override the procedural terrain textures + add decorative block textures.

## Identify tiles VISUALLY, not by UV
**Rule:** When picking which `[col,row]` tile a face uses, identify it by eye
from the atlas grid — do NOT reverse-engineer the GLB face UVs.
**Why:** The GLB UVs span −1..1 with axis flips, so per-face UV math gives the
wrong tile. A labeled `col,row` montage of the atlas is the reliable reference.
**How to apply:** Re-extract the atlas and build a labeled grid image, then read
off coordinates manually.

## Invariant — getTexKey must stay atlas-aware
**Rule:** Any texture key that is only created when the atlas image loaded
(`snowSide` and all decorative keys: bricks/ice/diamond/coal/planks/leaves/etc.)
must, in `getTexKey()`, fall back to a procedural key when
`this.blockAtlasImg` is null.
**Why:** `buildTextures()` only adds those keys inside `if (this.blockAtlasImg)`.
If the atlas 404s/fails, returning an atlas-only key yields an untextured face
(meshing guard would force it to plain "stone"), regressing terrain and any
placed decorative block.
**How to apply:** Loader resolves even on error (never blocks `generate()`); the
fallback lives in `getTexKey` keyed off `!!this.blockAtlasImg`.
