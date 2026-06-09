---
name: Voxel pixel tools
description: How the Minecraft-style extruded-pixel tool GLBs are authored/built and why textured GLBs can't be headless-verified.
---

# Voxel pixel tools

The held tools (sword/pickaxe/axe/shovel × wood/stone/gold/diamond) are
authentic Minecraft-style "extruded pixel" GLBs baked OFFLINE from OUR OWN
16x16 pixel-art (no Mojang/vanilla textures — copyright). Build script:
`artifacts/voxelcraft/scripts/build_pixel_tools.mjs` (mirrors `convert_bbmodel.mjs`). It draws each
tool's sprite grid programmatically, writes a 16x16 RGBA PNG (via `sharp`),
extrudes the silhouette one pixel deep (front+back quad per opaque pixel + a
side quad on every edge bordering a transparent pixel), and packs a single-mesh
GLB with the PNG embedded + a NEAREST sampler. Every face's UV maps to its own
texel so the one texture colours the whole model. Output → `public/assets/tools/<key>.glb`;
source PNGs → `artifacts/voxelcraft/scripts/pixel_tools_src/`. Keys match the in-game item `model`
keys (items.ts), so re-pointing the TOOLS catalog was the only code change.

**To tweak the art:** edit the grid builders / palettes in the build script and
re-run `node artifacts/voxelcraft/scripts/build_pixel_tools.mjs`. Don't hand-edit GLBs.

**Why headless GLB load tests fail:** `GLTFLoader.parse` on a textured GLB
stalls in Node — there's no DOM image decoder, so `onLoad` never fires (same for
the animal/parachute GLBs). Verify geometry by parsing the GLB JSON chunk
directly, and verify the *art* by upscaling the source PNGs into a montage and
viewing it — NOT by trying to fully load the GLB headlessly.
