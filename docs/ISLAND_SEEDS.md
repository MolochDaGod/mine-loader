# Island seed system — generative islands for world map play

**Code:** `artifacts/voxelcraft/src/lib/islandSeeds.ts`  
**Shells:** `worldFleet.ts` + `public/assets/islands/**` + R2 `models/islands/world-fleet/**`  
**Lobby:** Map group **Island Seed Prefabs** (`mapTemplates.ts` → `ISLAND_SEED_TEMPLATES`)

## What we solved

Islands are **not** one giant unique GLB per pin. They are:

| Layer | What | Who owns it |
|-------|------|-------------|
| **1. Shell** | Terrain / art GLB | Bake → local + **cdnKey** on R2 |
| **2. Archetype kit** | Harvest, animals, NPCs, props, floor | Data in `ISLAND_BIOME_KITS` |
| **3. Seed** | Deterministic scatter positions | `mulberry32(seed)` in `buildIslandWorldFile` |
| **4. Prefab** | Fixed seed for map pins | `ISLAND_PREFABS` |

Same **archetype + seed** ⇒ same layout (tests enforce this).

## Archetypes (product types)

| Archetype | Shell (default) | Content focus |
|-----------|-----------------|---------------|
| **home** | `pirate_test_island` / sector reef | Dock, raft, stations, animals, always on map |
| **mountain** | `mountain_cave` / low_poly | Ore, rock, ivy, explorers |
| **volcanic** | `chicken_gun_islands` | Rare ore, siege heat, boss-scale optional |
| **tropical** | `tropical_island` | Palms, beach, raft, sail |
| **plains** | `low_poly_island` / `islands_pack` | Grass, farms, redwoods |
| **boss** | `arena3` | Combat pad + boss NPC |
| **event** | tropical / event GLBs | Landmarks, richer loot |

## Prefabs (bake a few of each for placement)

Listed in `ISLAND_PREFABS` — includes **alwaysInWorld** anchors (home pirate, reef, tropical alpha, mountain spire, volcanic ash, plains meadow, boss arena3, event tavern).

Lobby → **Island Seed Prefabs** → Play (harvest kit except boss).

## Editor → test → intelligent bake

### A. Editor (content)

1. **Pick archetype** + **seed** (UI later; API ready now):

```ts
import { buildIslandForEditor } from "@/lib/islandSeeds";
const file = buildIslandForEditor("tropical", 202406, "My Atoll");
// flushWorld(file.world, file.scene); navigate("/play");
```

2. **Studio heightfield** (grudge-studio-editor `IslandGenerator`) is a *separate* terrain path for pure procedural heightmaps. Mine-Loader play uses **shell GLB + arena map + seed scatter**. Bridge later: export studio MapProject → harvest/NPC lists, keep shell from fleet.

3. **Tweak kits** in `ISLAND_BIOME_KITS` (add harvest def ids, animal models, landmarks) — no re-bake of shells unless art changes.

### B. Testing

```bash
cd artifacts/voxelcraft
pnpm exec vitest run src/lib/islandSeeds.test.ts
```

- Determinism (same seed)
- Prefab has shell + spawn
- Always-in-world coverage

**Playtest:** Lobby → Island Seed Prefabs → each archetype (home, tropical, mountain, volcanic, plains, boss, event).

**CDN smoke:** after upload, load with local GLB deleted — `modelLibrary` falls back to `cdnKey`.

### C. Intelligent bake (shells only)

Shells are **visual**; content is **data**.

```bash
# 1) Optimize GLBs from source packs
cd artifacts/voxelcraft
pnpm process-world-fleet

# 2) Upload to R2 + optional D1 seed
pnpm upload-world-fleet
# dry-run: pnpm upload-world-fleet:dry

# 3) Catalog already has cdnKey on sector/home/event keys
#    (lib/asset-catalog modelCatalog.ts)
```

**When to re-bake a shell**

| Change | Bake shell? | Change data? |
|--------|-------------|--------------|
| New palm layout on tropical GLB | Yes | No |
| More iron nodes on mountain | No | `harvestPool` / seed |
| New volcano art | Yes + cdnKey | Maybe boss kit |
| New world-map pin | No | Add `ISLAND_PREFABS` entry |

**Meshopt / size:** keep shells under ~6 MB; strip trees from “home shell” art when harvest system places trees (pirate strip pipeline).

## World map placement (game design)

```
Always-in-world prefabs  →  fixed ocean pins (player home, boss pad, …)
Archetype + random seed  →  sector fill / sail discovery (future)
Shell from FLEET_SECTORS  →  sail graph nodes
buildIslandWorldFile()     →  enter play from pin
```

Future world map component:

```ts
import { alwaysInWorldPrefabs, buildPrefabIsland } from "@/lib/islandSeeds";

for (const pin of alwaysInWorldPrefabs()) {
  // place pin on 2D/3D map at authored lat/lon
  // on enter: buildPrefabIsland(pin) → play
}
```

## CDN key convention

```
local:  public/assets/islands/sectors/sector_02_tropical.glb
cdnKey: models/islands/world-fleet/sectors/sector_02_tropical.glb
url:    https://assets.grudge-studio.com/models/islands/world-fleet/sectors/sector_02_tropical.glb
```

`fleetCdnKey(rel)` and `FleetShell.cdnKey` stay aligned with `upload_world_fleet_r2.mjs` (`R2_PREFIX`).

## Checklist for a new island type / pin

1. [ ] Add/adjust `ISLAND_BIOME_KITS` entry (or reuse archetype)
2. [ ] Ensure shell in `modelCatalog` with **local path + cdnKey**
3. [ ] Bake/upload shell if new GLB
4. [ ] Add `ISLAND_PREFABS` row(s) with fixed seed
5. [ ] `vitest` islandSeeds + lobby play
6. [ ] Mark `alwaysInWorld` if permanent map pin

## Related

- `docs/WORLD_FLEET.md` — process/upload fleet
- `docs/THREE_RENDERING.md` — loaders + Meshopt/DRACO
- Studio generator skill — heightfield editor (optional bridge)
