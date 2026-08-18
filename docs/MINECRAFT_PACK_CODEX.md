# Minecraft pack → Voxel Codex (Mine-Loader)

**Intake date:** 2026-08  
**Sources:** `D:\Games\Models\minecraft_*.glb` (+ minecarts, HL2 medkit)

## Law

- **Voxel Codex** owns placeable blocks + seed protocol (`docs/NEXUS_VOXEL_SSOT.md`).
- Placeable cells stay **terrain ids** or `cat:<slug>` with atlas faces.
- Multi-mesh **display packs** are `displayOnly` modelCatalog props — never seed as solid world cells.
- **`minecraft_block_assets*.glb`** (incl. `(4)`) is a **2-mesh Sketchfab sheet** — showcase only. Do not isolate it as cubes.
- **Named cubes** come from `block_pack.glb` via `extract_mc_blocks.mjs` → `props/minecraft/blocks/<id>.glb`.
- Isolated cubes are **held / drop / Codex preview / R2 UUID binaries**. World greedy-mesh still uses terrain ids.
- Asset UUID = `sha1("grudge-asset:" + r2Key)` (same as fleet D1).
- Full **arena map GLB (~118 MB)** is **not** vendored; optional external shell later.

## Staged assets

| Role | Path under `public/assets/` | Catalog key |
|------|------------------------------|-------------|
| Boat | `props/minecraft/boat.glb` | `mc_boat` |
| Minecarts + rails | `props/minecraft/minecarts.glb` | `mc_minecarts` |
| Medkit | `props/minecraft/medkit.glb` | `mc_medkit` |
| Arrow | `props/minecraft/arrow.glb` | `mc_arrow` |
| TNT | `props/minecraft/tnt_mc.glb` + `props/tnt.glb` | `mc_tnt` / `tnt` |
| Adventure kit | `props/minecraft/adventure_start_kit.glb` | `mc_adventure_kit` |
| Block atlases | `props/minecraft/block_*.glb` etc. | `mc_block_pack`, `mc_block_assets`, … (displayOnly) |
| Isolated cubes | `props/minecraft/blocks/<id>.glb` | `mc_cube_<id>` (1 m, meshing / held) |
| Animals pack | `animals/minecraft_animals.glb` | `mc_animals_pack` |
| Drowned foe | `creatures/minecraft_drowned.glb` | `mc_drowned` |

## Code SSOT

| Module | Role |
|--------|------|
| `src/lib/minecraftPackCodex.ts` | Blocks, pack assets, **seed prefabs**, UUID join |
| `src/lib/minecraftBlockMeshes.generated.ts` | Isolated cube r2Key + grudgeUuid |
| `scripts/extract_mc_blocks.mjs` | Isolate `block_pack.glb` groups → cubes + catalog |
| `src/lib/heldItemState.ts` | `PLACEABLE_BLOCK_TYPES` + `SMART_HELD_MODEL` cubes |
| `src/lib/items.ts` | `MATERIALS` for inventoriable drops (Codex grant) |
| `src/lib/mcClonePatterns.ts` | Ore clone ids for resource gen |
| `src/lib/seedRegistry.ts` | Featured lobby seeds from prefabs |
| `src/lib/islandSeeds.ts` | Home/mountain prop pools |
| `lib/asset-catalog` `modelCatalog` + `mcBlockCubes.generated.ts` | 3D + CDN keys |

## Blocks (seed + place)

Vanilla-style ids (map to existing terrain textures):

`grass_block`, `dirt`, `stone`, `cobblestone`, `sand`, `gravel`, `oak_planks`, `oak_log`, `brick`, `stone_bricks`, `smooth_stone`, `bedrock`, ores (`coal_ore`…`redstone_ore`), storage blocks (`gold_block`…), `tnt`, `sponge`, `birch_planks`, `birch_log`, `obsidian`.

Codex **Blocks** tab → **Minecraft Terrain** grants these as inventory items (bare ids, not `cat:`).

R2: `models/voxel/minecraft/blocks/<id>.glb` (24 cubes HEAD 200 2026-08-18; no `tnt.glb` cube — TNT is `props/minecraft/tnt_mc.glb`).  
Volcanic shell key: `models/islands/world-fleet/glowstone_mountain.glb`.  
Sectors: `models/islands/world-fleet/sectors/sector_02_tropical.glb` · `sector_08_skycastle.glb`.

Uses: `terrain_surface` | `terrain_fill` | `ore` | `build` | `storage` | `hazard` | `resource`.

## Seed prefabs (database / lobby)

| Prefab id | Seed | Tags |
|-----------|------|------|
| `mc-survival-plains` | 42 | survival, starter |
| `mc-coastal-drowned` | 1337 | coast, combat |
| `mc-mine-rail` | 777 | mine, ore, rail |
| `mc-adventure-kit` | 9001 | kit, adventure |

Each prefab lists `propPool`, `animalPool`, `foePool`, floor/build/ore block sets for agents + future generator hooks.

## Prefab / generation usage

```ts
import {
  MC_VANILLA_BLOCKS,
  MC_SEED_PREFABS,
  mcOreBlocks,
  mcSeedPropKeys,
  mcCodexSection,
} from "./minecraftPackCodex";

const prefab = MC_SEED_PREFABS.find((p) => p.id === "mc-mine-rail")!;
// scatter prefab.propPool, prefer prefab.oreIds in deep stone columns
```

## Railway Codex DB

Existing `blocks` table still seeds from `blockCatalog.generated.json` (250 sci-fi tiles).  
Minecraft **terrain** placeables use bare inventory ids → terrain textures (no atlas regen required).  
When atlas icons are sliced later, add matching `cat:mc-*` rows via `build_block_metadata.mjs`.

## Not in repo

- `minecraft_arena_map.glb` (~118 MB) — diorama shell only; do not ship as placeable.

## Tests

```bash
cd artifacts/voxelcraft
node scripts/extract_mc_blocks.mjs
# optional CDN:
node scripts/extract_mc_blocks.mjs --upload
pnpm exec vitest run src/lib/minecraftPackCodex.test.ts src/lib/mcClonePatterns.test.ts src/lib/heldItemState.test.ts --pool=forks
```
