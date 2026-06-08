---
name: Voxel Realms 3D model assets
description: How Synty/MagicaVoxel FBX/OBJ assets are loaded, scaled, and placed in Voxel Realms, and why NPCs are static (not skeletally animated).
---

# Voxel Realms model assets

Curated assets live in `artifacts/voxelcraft/public/assets/{characters,animations,props,dungeon,weapons}`; loaded/scaled by `src/lib/modelLibrary.ts` and placed by `voxelEngine.ts populateModels()`.

## Hard constraint: NPCs cannot be skeletally animated with the bundled assets
The character FBX (DungeonCrawler `TPose_*`, Apocalypse `Character_Hero`/`Zombie`) are **static meshes with no skeleton** — `strings` shows only `RootNodeL` + mesh-part names, no `Hips/Spine/...` bones. The animation pack FBX (`Idle/Run/Attack/Hit/Death`) are the inverse: full Mixamo-style skeleton tracks but **zero geometry/deformer** (no mesh).
**Why:** the two can't retarget onto each other. Attaching an `AnimationMixer` + clip to a character just emits dozens of `THREE.PropertyBinding: No target node found for track: Hips.position` warnings and animates nothing.
**How to apply:** keep NPCs as static posed meshes. "Movement" (enemy patrols) is transform-only — translate the holder along a path in the render loop. Don't reintroduce mixers/`loadAnimations` unless the assets are replaced with rigged characters that share the clip skeleton names.

## Loading/scaling/placement rules
- Templates are loaded once and cached by key; each placement is a clone (`SkeletonUtils.clone`). Clones **share** the template's geometry/materials.
- Normalize by bbox to `targetHeight` in blocks (1 voxel = 1 world unit), base at y=0, centered in x/z. Surface placement Y = `heights[idx] + 1`.
- DungeonCrawler characters ship without per-part PNGs → force the shared `paletteOverride` atlas onto every material. Use `NearestFilter` on all model textures for the blocky look.
- `clearWorldModels()` only **detaches** entity/prop group children — never dispose them, or the shared cached templates are corrupted for the next regenerate.

## Vite gotcha
`three` must be in `resolve.dedupe` (with react/react-dom) in `vite.config.ts`, else the `three/examples/jsm` loaders pull a 2nd three copy → "Multiple instances of Three.js" + broken `instanceof`.

## Asset pipeline
`.local/build_assets.mjs` curated + compressed the uploads (4096² atlases → 1024² via `sharp`), keeping the bundle ~7MB. Already run; rerun only if re-importing raw uploads.
