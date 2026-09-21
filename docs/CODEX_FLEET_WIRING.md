# Codex fleet wiring — prefabs, items, blocks, buildables

Consolidate every connection that lands in Mine-Loader play onto the Codex.

**Live Codex:** `GET https://mine.grudge-studio.com/api/blocks` (250)  
**ObjectStore bridge:** `GET https://objectstore.grudge-studio.com/api/v1/voxel-codex-bridge.json`  
**Open package:** `@workspace/voxel-canonical` `codexWiring.ts`

## Ownership

| Asset | Host | Voxel runtime |
|-------|------|---------------|
| Codex blocks | this repo `/api/blocks` | cell `cat:<slug>` |
| Terrain palette | voxelcraft `dV` + Open `PLACEABLE_TERRAIN` | bare ids |
| Weapon / tool prefabs | ObjectStore `master-weapon-prefabs.json` | `createInventoryItem` + modelMap |
| Materials | ObjectStore `master-materials.json` | `materialToCell.placeType` |
| 15 buildings | ObjectStore `master-buildings.json` | `buildingsToStations` → shipped station GLBs |
| 118 buildables | ObjectStore `buildable-prefabs.json` | `scene.props` on 1 m grid |
| MC pack cubes | `minecraftPackCodex.ts` | held / drop; world mesh stays terrain |
| Warlords migrated weapons | `lib/arsenal` warlordsVoxelMigration | tags `warlords-migrate` — **no class kits** |

## Wiring path (create → assign → render → script)

1. Codex Create / Grant uses `grantContent(id)` or `grantContent("cat:"+slug)`.
2. `createInventoryItem` is the only inventory shape (`docs/CONTENT_SSOT.md`).
3. Held mesh from `resolveModelKey` / `resolveHeldFromContent`.
4. Place uses `placeType` only (`stone` or `cat:…`).
5. Stations / fortress pieces spawn as props — never as greedy-mesh cells unless 1×1 terrain.

## Shipped station aliases (do not revive 404s)

| Authoring id | Live mesh |
|--------------|-----------|
| workbench, blacksmith_workbench, Miner's Forge | `stations/workbench_advanced.glb` |
| forge, smeltery, Engineer's Workshop | `blacksmith/forge.obj` |
| shelving / meat_rack / fur_rack | `crate` stand-in |

## Tests

```bash
pnpm --filter @workspace/voxelcraft test -- src/lib/content/objectStoreBridge.test.ts
```

See also: CONTENT_SSOT.md · MINECRAFT_PACK_CODEX.md · WARLORDS_VOXEL_PREFAB_MIGRATION.md · NEXUS_VOXEL_SSOT.md
