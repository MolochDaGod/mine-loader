# World Fleet — home, 9 sectors, lobby, events, instances

Bake + registry for modular ocean maps used by Pirate Test Island, sector sails, lobby, timed events, and instances.

## Bake (all-in-one)

```bash
cd artifacts/voxelcraft
pnpm process-world-fleet
# aliases: pnpm process-all-islands
```

This runs:

1. `process_pirate_island.mjs` — home pirate shell (trees/camp/rocks stripped)
2. `process_island_fleet.mjs` — raft, boat, upgraded raft, tropical practice
3. Sector / lobby / event / instance optimizes from `Documents/*.glb`
4. Writes `public/assets/islands/world_fleet_manifest.json`

Optional: `FLEET_SRC_DIR=C:\path\to\glbs pnpm process-world-fleet`

## Production deploy (complete + SI scale + cache)

Prefer the orchestrator (bake → completeness stamp → R2 → CDN verify):

```bash
# from Mine-Loader repo root
pnpm deploy:world-fleet
pnpm verify:world-fleet:live
```

See **[WORLD_CACHE_AND_DEPLOY.md](./WORLD_CACHE_AND_DEPLOY.md)** for cache clearing (Settings / `?clearCache=1`), SSOT `version.worldFleet`, and fleet-wide bust rules.

## Layout under `public/assets/islands/`

| Path | Role |
|------|------|
| `pirate_test_island.glb` | Home shell |
| `tropical_practice_island.glb` | Home sail target |
| `home_raft.glb` / `dock_boat.glb` / `upgraded_raft.glb` | Watercraft |
| `sectors/sector_01…09_*.glb` | **9 ocean sectors** |
| `lobby/lobby_*.glb` | Lobby hub + docks |
| `events/*.glb` | Events + reward + sink salvage |
| `instances/*.glb` | Instanced encounters |
| `world_fleet_manifest.json` | Bake report |

## Nine sectors

| # | Id | Source GLB (Documents) | Role |
|---|-----|------------------------|------|
| 1 | home_reef | `small_island.glb` | Adjacent reef |
| 2 | tropical | tropical pack | Palm ring |
| 3 | lowpoly | `lowpoly_island.glb` | Exploration |
| 4 | docks | wooden docks pack | Trade |
| 5 | terrain | modular terrain pack | Height tests |
| 6 | beach | `ssb3_beach_map.glb` | Landing |
| 7 | village | small_time_town pack | Settlement |
| 8 | skycastle | `skycastle.glb` | Fortress |
| 9 | castle_town | `castle_town.glb` | Capital edge |

Sources over **48 MB** are skipped (raise cap in script if needed).

## Lobby maps

Lobby → templates:

- **Pirate Test Island** (home dual-island 256)
- **Lobby Hub**
- **Sector 1–9**
- **Event · Beach / Sky Fort**
- **Reward · Rich Tropical**
- **Instance · Dungeon Isle**
- Starter Village / Hollow Arena (unchanged)

## Code

| Module | Path |
|--------|------|
| Registry | `src/lib/worldFleet.ts` (shells + **cdnKey** + archetype) |
| **Island seeds** | `src/lib/islandSeeds.ts` — archetypes, prefabs, deterministic fill |
| Map builders | `src/lib/mapTemplates.ts` (`ISLAND_SEED_TEMPLATES` lobby group) |
| Catalog keys | `lib/asset-catalog` PROPS + **cdnKey** → `models/islands/world-fleet/**` |
| Bake | `scripts/process_world_fleet.mjs` + `upload_world_fleet_r2.mjs` |
| Docs | [ISLAND_SEEDS.md](./ISLAND_SEEDS.md) |

## Production note

Warlords live ocean (Tactical Infinity) should load the same **roles** via CDN (`grudge-warlords-assets`) once shells are uploaded to R2 — this bake stages local GLBs for Mine-Loader testing first.
