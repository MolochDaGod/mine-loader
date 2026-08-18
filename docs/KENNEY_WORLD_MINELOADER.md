# Kenney world packs → Mine-Loader

**CDN:** `https://assets.grudge-studio.com/models/world/kenney/<kit>/<file>.glb`  
**SSOT:** `shared/nature/kenneyWorldPacks.ts` · catalog `models/world/WORLD_GAP_CATALOG.json`  
**Verified HEAD 2026-08-18:** `nature-kit/tree_oak.glb`, `tree_pineDefaultA.glb`, `flower_purpleA.glb`, `pirate-kit/palm-straight.glb`.  
Harvest `modelKey`s `kenney_oak_tree` / `kenney_pine_tree` / `kenney_flower_herb` / `kenney_palm` are catalog keys with those `cdnKey`s.  
**Do not invent** a second harvest/build/craft stack — extend existing systems.

## Systems (already production)

| System | Path | Kenney use |
|--------|------|------------|
| Harvest | `harvest/defs.ts` + `HarvestWorld` | `oak_tree` / `palm_tree` / `rock_chunk` / new pine+flower → Kenney `modelKey` |
| Seeds | `islandSeeds.ts` biome kits | harvestPool + propPool include Kenney keys |
| Models | `@workspace/asset-catalog` PROPS | `cdnKey` on every Kenney entry |
| Preload | `productionAssets.ts` | `CRITICAL_NATURE_KEYS` + build walls |
| Craft | `recipes.ts` + gridCraft | Still Codex materials; anvil prop `world_anvil` at forge |
| Build | place blocks + `kenney_build_wall` / floor props | 1 m SI prototype pieces |
| Multiplayer | `worldNet.ts` + Railway API | Seed/harvest state already shared; meshes resolve from CDN per client |
| Combat / loco | `weaponSkills.ts` + `playerLocomotion` + Danger Room | Swing clips alias Axe/SwordAttack used by harvest |

## Explorer animation (Danger Room parity)

Harvest swings call the **same** one-shot clip names as weapon skills:

- Axe, Attack, SwordAttack, GreatSword, Pickaxe, Gather  

`CharacterAnimator` + `animRetarget` resolve these for box_hero / grudge6 / TVS.  
Locomotion remains `playerLocomotion` (WASD, sprint, jump) — not replaced by Kenney.

## Progressive LOD (skill)

Heavy multipacks → Needle progressive on Open r185 (`threejs-loaders`).  
Kenney singles are already small — **no Needle**; use CDN + targetHeight + instancing.

## Deploy

```bash
# From Mine-Loader root
pnpm --filter @workspace/asset-catalog exec tsc -b   # if catalog builds
cd artifacts/voxelcraft && pnpm exec vitest run src/lib/harvest/harvest.test.ts --pool=forks
pnpm build:web
# smoke: mineloader.grudge-studio.com / mine-loader.vercel.app
```

## Hard bans

- ❌ Second harvest world  
- ❌ Loading whole Kenney multipacks as one entity  
- ❌ Meshy / capsule heroes  
- ❌ Treating Kenney static props as skinned anim packs  
