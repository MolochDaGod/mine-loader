---
name: Voxel Realms 3D model assets
description: How Synty/MagicaVoxel FBX/OBJ assets are loaded, scaled, and placed in Voxel Realms, and why NPCs are static (not skeletally animated).
---

# Voxel Realms model assets

Curated assets live in `artifacts/voxelcraft/public/assets/{characters,animations,props,dungeon,weapons}`; loaded/scaled by `src/lib/modelLibrary.ts` and placed by `voxelEngine.ts populateModels()`.

## UPDATE: in-world humanoids now use the rigged `box_hero` GLB, not the FBX
Procedural humanoids (villagers/zombies/boss/foes) are now skeletally animated on a single baked GLB (`public/assets/characters/box_hero.glb`) via `CharacterAnimator` — see [character-animator.md](character-animator.md). The static FBX below are NO LONGER placed in the world; the facts about them still hold (and are why we switched), but don't reach for them for new humanoids.

## The character FBX cannot be skeletally animated — but the GLB animals CAN
The character FBX (DungeonCrawler `TPose_*`, Apocalypse `Character_Hero`/`Zombie`) are **static meshes with no skeleton** — `strings` shows only `RootNodeL` + mesh-part names, no `Hips/Spine/...` bones. The animation pack FBX (`Idle/Run/Attack/Hit/Death`) are the inverse: full Mixamo-style skeleton tracks but **zero geometry/deformer** (no mesh).
**Why:** the two can't retarget onto each other. Attaching an `AnimationMixer` + clip to a character just emits dozens of `THREE.PropertyBinding: No target node found for track: Hips.position` warnings and animates nothing.
**How to apply:** keep the FBX NPCs as static posed meshes. Their "movement" (enemy patrols) is transform-only — translate the holder along a path in the render loop. Don't reintroduce mixers for them.

**The GLB animals are different** (`public/assets/animals/*.glb`: Cat/Dog/Pig/Sheep/Horse/Wolf/Raccoon/Chicken/Chick). Each is ONE skinned mesh that ships its OWN clips embedded (mammals: Death/Headbutt/Idle/Idle_Eating/Jump_Loop/Jump_Start/Run/Walk; Chicken: Attack/Death/Idle/Idle_Peck/Run) and its own embedded PNG texture. Because mesh+skeleton+clips travel together in one file, a per-clone `AnimationMixer` works. `instantiate()` returns `{holder, mixer?, actions?}` (mixer/actions present only when `template.animations.length`). `SkeletonUtils.clone` is skinned-safe and clips are name-based, so each clone gets independent actions. **Must set `frustumCulled=false` on the skinned meshes** — bind-pose bounds make THREE wrongly cull animated animals; distance culling is done manually instead.

## Loading/scaling/placement rules
- Templates are loaded once and cached by key; each placement is a clone (`SkeletonUtils.clone`). Clones **share** the template's geometry/materials.
- Normalize by bbox to `targetHeight` in blocks (1 voxel = 1 world unit), base at y=0, centered in x/z. Surface placement Y = `heights[idx] + 1`.
- DungeonCrawler characters ship without per-part PNGs → force the shared `paletteOverride` atlas onto every material. Use `NearestFilter` on all model textures for the blocky look.
- `clearWorldModels()` only **detaches** entity/prop group children — never dispose them, or the shared cached templates are corrupted for the next regenerate.

## Vite gotcha
`three` must be in `resolve.dedupe` (with react/react-dom) in `vite.config.ts`, else the `three/examples/jsm` loaders pull a 2nd three copy → "Multiple instances of Three.js" + broken `instanceof`.

## Asset pipeline
`.local/build_assets.mjs` curated + compressed the uploads (4096² atlases → 1024² via `sharp`), keeping the bundle ~7MB. Already run; rerun only if re-importing raw uploads.
