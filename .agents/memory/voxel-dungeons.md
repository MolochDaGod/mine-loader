---
name: Voxel modular dungeons
description: Grid-based DungeonSpec → 3D dungeon pipeline (rides SceneDoc.map alongside arenas)
---

# Modular grid dungeons

Bounded pre-made dungeons are a second `MapSpec` variant (`MapSpec = ArenaSpec | DungeonSpec`),
riding `SceneDoc.map` exactly like arenas, so they flow through solo localStorage + multiplayer
snapshots for free.

- **Spec is an ASCII grid.** `DungeonSpec.cells: string[]` — one char per square cell
  (`DUNGEON_CHARS` in editorTypes). `#`/space = solid rock; `.` floor; features baked on open
  cells (`L`ava `~`water `O`well `^`spike `C`hest `*`crystal `A`ltar `I`pillar `T`orch `S`tatue
  `R`itual `D`oor `K`cracked) + roles (`E`ntrance=spawn, `B`oss, `e`nemy). Boss name/scale live
  on `spec.boss`; its position comes from the `B` cell.
- **The kit is the single source of truth.** `dungeonBuilder.ts` `KIT` maps each feature →
  blocks/props/hazard so geometry (`dungeonColumn`) and imperative content (`dungeonContent`)
  can't drift. Builder is pure (no THREE), unit-tested headlessly.
- **`K` cracked = solid-but-mineable.** Use it to seal hidden-treasure rooms; the main
  entrance→boss path must NOT require digging through `K`.
- **Engine.** `genWorld` branches on `map.kind==="dungeon"` → `genDungeon` (mirrors genArena
  shape); `tryMineBlock` makes walls+bedrock unbreakable, cracked mineable; `spawnDungeonContent`
  places props (chests registered as openable) + box_hero foes/boss (authored NPCs don't animate
  attacks — same rule as boss arenas); spike DoT in `updatePlay` mirrors lava (0.5s cadence,
  `dungeonSpikeAcc` reset in enterPlay).
- **Footprint must fit the chunk.** world = gridCells × cellSize. Templates use cellSize 6 ×
  21 cells = 126 ≤ chunkIdx 4 (128). Validate new templates with a flood-fill (entrance reaches
  boss; chests reachable through `K`) before shipping — easy to author a disconnected grid.
- **Templates + UI.** 4 hand-digitized maps in `mapTemplates.ts` (`DUNGEON_TEMPLATES`, each with
  `dungeon: spec` for the minimap); Lobby "Dungeons" section + `DungeonMinimap.tsx` (canvas draws
  cells from the same DUNGEON_CHARS palette).
