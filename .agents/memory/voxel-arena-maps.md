---
name: Voxel pre-made arena maps
description: How bounded "arena" maps (containment box + walls + lake + authored village) are wired into the procedural engine.
---

# Pre-made "arena" maps

Bounded, hand-authored worlds you drop into (first = "Starter Village"). Decisions
& invariants that aren't obvious from the code:

## Why the spec lives in `SceneDoc.map` (not engineConfig)
**Why:** the saved `engineConfig` is NEVER applied to the engine on load (only
chunkIdx/tod/autoRotate/wireframe are set individually), and the multiplayer
`WorldSnapshot` doesn't carry it. The `SceneDoc`, by contrast, flows through the
solo localStorage save, the co-op/persistent-world snapshots, and the save-adopt
paths for free, and the engine runs `setScene()` before `generate()`.
**How to apply:** any new "whole-world" parameter that must survive save/load and
multiplayer should ride the scene, not engineConfig.

## genWorld → genArena branch
`genWorld` early-branches to `genArena(seed, map)` when `scene_.map?.kind ===
"arena"`. `genArena` must return the **exact same shape** as `genWorld`
(colMap/typeNames/CHUNK/heights/biome/snow|tree|pine|sandLine/WATER/villages/
enemies/caverns) or the rest of `generate()` breaks. Arena returns empty
villages/enemies/caverns and all-plains biome. The procedural path resets
`arenaActive=false` so switching from an arena back to a normal world clears the
unbreakable bounds.

## colMap / heights / swim
- `colMap[idx]` is a flat `[y, typeId, y, typeId, …]` of **solid cells only**
  (air is implicit gaps). Water is a real per-cell `"water"` type (not a plane).
- `heights[idx]` must be the top **solid** cell — `surfaceY()` reads it directly,
  and swim detection is `heights[idx] < waterLevel`. So a sunken pool works by
  setting the pool column's height to the (low) stone floor while land columns
  keep the high grass height; `WATER` (waterLevel) = the lake surface.

## Unbreakable enforcement
`tryMineBlock` checks `arenaActive` and rejects mining of the perimeter walls
(within `arenaWallT` of any edge) and any `y <= arenaBedrockTop`. Ore + stone
lining stay mineable resources. There is no global "place block" guard — only
mining is gated (sufficient for "can't dig through / escape the box").

## Authored content, not procedural
`populateModels` early-returns for arenas (skips the procedural village/animal
scatter). Villagers/animals/props come ONLY from the authored scene:
`applyScene` → `spawnAuthoredNpc`/`spawnAuthoredProp`, which run independently of
`populateModels` in `generate()`. Animals are just NPCs with `behavior:"idle"`
(they play their "Idle" clip; no swim/walk AI). Friendly chat villagers =
`box_hero` model + an `npcId` from `npcs.ts` (blacksmith/witch/explorer/
librarian/trader). `forge` + `anvil` props are the only functional crafting
stations (walking up + pressing E opens the forge UI).

## Entity Y
Authored entities are placed at their `pos` directly (no gravity). A grass cap at
cell G means stand-on-top Y = G+1 (mirrors `setSpawn` = `surfaceY()+1`).

## Lobby entry = solo
The Lobby "Pre-made Maps" row calls `flushWorld(world, scene)` then
`setCurrentWorld(null)` and navigates `/play`. `currentWorld=null` keeps it a
purely local single-player world (Game only auto-joins a lobby world when
`currentWorld` is set).
