# Pirate Test Island (Home + Modular Archipelago)

Sandbox for **grudge6 / Warlords RTS** characters & buildings, **harvest**, **defense**, **land height** edits, and **raft sailing** (Tactical Infinity–style ocean feel).

## Dual islands (256 arena)

| Island | Shell asset | Role |
|--------|-------------|------|
| **Home** | `pirate_test_island.glb` | Buildings, dock, defensive cannons, grass meadow |
| **Tropical practice** | `tropical_practice_island.glb` | Sail target, richer harvest (iron/gold/herb) |

Ocean **channel** between them for:

- Board raft/boat (**E**)
- **WASD** steer / throttle, water bob + roll
- **Sit** pose on mount
- Deck **cannon** fire while mounted
- Cross to tropical island and harvest reward nodes

Lobby map: **Pirate Test Island** · id `pirate-test-island`.

Entering the map applies the **island test kit**: harvest tools (pick/axe/shovel) for **Harvest / Build** HUD mode, swords + crossbow for **Combat** mode, plus dirt/sand/grass/stone for terrain height tests, and raft upgrade mats.

## Watercraft

| Asset | Source | Rideable |
|-------|--------|----------|
| `home_raft.glb` | Pirates pack **Raft** (dock) | Yes |
| `dock_boat.glb` | Pirates pack **Boat** | Yes + cannon |
| `upgraded_raft.glb` | `Documents/upgradedraft.glb` (optimized) | Yes + sails/chest/cannon modules |
| `rowboat` / `boat` | Existing beach props | Yes |

### Raft upgrade chain (QuickCraft / 5×5 bench)

```
home_raft
  → raft_upgrade_sails   (logs + string)     → sails module
  → raft_upgrade_chest   (logs + iron)       → + deck chest
  → raft_upgrade_cannon  (iron + stone)      → + deck cannon
  → raft_upgrade_full    (logs + iron + gold)→ upgraded_raft.glb visual
```

Engine attaches modules from `raftUpgrade.ts`:

- **sails** — mast + canvas (or baked into upgraded mesh)
- **chest** — `chest` on deck (lootable)
- **cannon** — `cannon.glb` stern mount, **E** to fire when boarded

## Modular island concept (events / sink rewards)

`MODULAR_ISLANDS` in `raftUpgrade.ts`:

| Role | Use |
|------|-----|
| `home` | Player home shell + dock progression |
| `practice` | Sail / combat range |
| `event` | Temporary live event island |
| `reward` | Richer harvest after sink / victory |
| `sink_salvage` | Post-sink loot island |

Production path: same shells + harvest defs, spawn via fleet map / Tactical Infinity ocean graph.

## Bake scripts

```bash
cd artifacts/voxelcraft
pnpm process-pirate-island   # strip trees/camp/rocks from pirates pack
pnpm process-island-fleet    # extract raft/boat, tropical, optimize upgradedraft
```

Sources (Documents):

- `free_demo_of_low_poly_pirates_village_life_pack.glb`
- `upgradedraft.glb`
- `low_poly_tropical_island_pack__free_download.glb`

Outputs: `public/assets/islands/*`

## Code map

| Piece | Path |
|-------|------|
| Map template | `mapTemplates.ts` → `buildPirateTestIsland` |
| Raft tiers / kit | `raftUpgrade.ts` |
| Ride + modules | `voxelEngine` boats + attachCannon/Chest/Sails |
| Craft recipes | `gridCraft.ts` raft_upgrade_* |
| Grass field | `islandGrass.ts` |
| Harvest defs | `palm_tree`, `rock_chunk` |
| HUD modes | `PlayModeHud` Harvest / Combat toggle |
| Cannonball VFX | `cannonVfx.ts` (trail, splash, impact) |
| Ocean polish | `oceanWaterPolish.ts` (Gerstner-ish + caustic tint) |
| shipCatalog bridge | `shipCatalogBridge.ts` (rowboat→galleon ↔ raft tiers) |
| Enemy flotilla AI | `enemyWatercraft.ts` + far `dock_boat` / tropical raft |

## Showcase parity (Pirates in the sea)

Reference: https://adapt-three-js-water-bmff.bolt.host/?ref=threejsresources

| Feature | Status |
|---------|--------|
| Board & sail | Done (E / WASD) |
| Deck cannon + ball VFX | Done (trail / splash / impact) |
| Dynamic water look | Ocean polish plane on pirate map |
| Raft upgrade craft | Done |
| Fleet ship class bridge | `resolveWatercraftStats` |
| Enemy ships | Hostile craft mid-channel + tropical dock |
| Multi-class GLB fleet | Partial — voxel props; lobby uses shipCatalog GLBs |

## Grudge 6 / RTS

- Scene NPCs: crusader, ranger, knights (placement stand-ins)
- **Player** mesh: fleet character (grudge6 CDN kits) via Lobby fleet select
- Buildings on home pad for deploy / defense tests
- Harvest tools + combat weapons preloaded for dual HUD modes
