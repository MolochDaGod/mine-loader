# Harvest system — colliders, UUIDs, professions, anims, respawn

**Fleet bag / camp / lockpick SSOT (Open MMO):** gameopen `docs/LOCATION_INVENTORY_LOCKPICK_SSOT.md` — this file is voxel harvest + chests only.

**Fixed:** Auto Harvest HUD → `setPlayerAutoHarvest`; unit `auto_harvest` ticks; `registerChest` + starter chests; deck `move_item` places held on deck.

Production contract for Mine-Loader harvestables (trees, ore, herbs, scrap, fauna, fishing).

## Identity (Grudge UUID)

| Prefix | Kind | Example |
|--------|------|---------|
| `hrvl_` | **Location** (stable map pin) | `hrvl_a1b2c3d4-…` |
| `hrvi_` | **Instance** (live node) | `hrvi_…` |
| `hrvd_` | **Definition** (template) | `hrvd_oak_tree` |
| `hrva_` | Animal instance | |
| `hrvs_` | Scrap / wash-up | |

Locations are **deterministic** from `worldSeed + floor(x,y,z) + defSlug` so co-op peers agree on the same pin without a server round-trip.

```ts
import { locationIdForCell, newInstanceId } from "@/lib/harvest";
locationIdForCell(seed, x, y, z, "oak_tree");
```

## Layers / colliders

Bitmask in `lib/harvest/layers.ts` (Three `userData.harvestLayer` + future Rapier):

| Layer | Use |
|-------|-----|
| `WORLD` | Terrain / authored boxes |
| `HARVESTABLE` | Trees, ore, herbs |
| `TOOL` | Swing volume |
| `ANIMAL` | Fauna |
| `SCRAP` | Beach wash-up |
| `DEBRIS` | Post-break chunks |
| `PLAYER` | Capsule (AI) |
| `TRIGGER` | Fishing spots / zones |

Tool swings use `TOOL_HIT_MASK`. AABB half-extents live on each def’s `collider` (+ optional mesh prefer).

## Definitions

`lib/harvest/defs.ts` — health, required tool family, profession + skill level, drops, respawn, regrow stages, anim clips, break FX, time gates.

Block voxels map via `BLOCK_TO_HARVEST` (`log` → oak, `stone` → rock_chunk, …). Beach island: `palm_tree` (PalmTree), `rock_chunk` (Rock_4).

## Professions

Persisted on `GameSave.professions`:

- mining, woodcutting, farming, herbalism, fishing, hunting, scavenging, building  
- XP from successful harvest; under-level → **skill_gate** (no damage)  
- Over-level → loot multiplier (cap 2×) + bonus drop chance  

## Runtime

`HarvestWorld` (`lib/harvest/world.ts`):

1. `seedDefaultField` / authored `scene.harvestables`  
2. `applySwing` — ray+cone vs colliders, profession + tool gate, damage, loot, anim intent  
3. `resolveBlockMine` — voxel break profession path  
4. `update(dt)` — **respawn**, **regrow stages**, **scrap wash-up** (~3 min), **animal soft respawn**  

Engine (`voxelEngine.ts`):

- `ensureHarvestField` on enter Play  
- `tryHarvestNodeSwing` before `tryMineBlock` on attack  
- `onHarvest` + `onLoot` to React  
- Player swing one-shot from anim intent clip list  

## Animations / IK / destruction

`lib/harvest/animation.ts` → `HarvestAnimIntent`:

- phases: idle / strike / hit_react / destroy / regrow / flee  
- **IK hand** target = strike point, weight + blend in/out  
- **Chunk burst** count/impulse/life for InstancedMesh debris  
- **Post-process hints**: shake, bloom pulse, particles (leaf/spark/dust/splash/bone)  

Best practices (`HARVEST_PP_BEST_PRACTICES`): instanced debris, short shakes, crossfade ≤0.15s, disable collider on break, re-enable at final regrow stage.

## Scene authoring

```ts
scene.harvestables = [{
  id: "hrvi_…",           // optional instance id
  kind: "harvestable",
  defId: "oak_tree",      // or hrvd_oak_tree
  locationId: "hrvl_…",   // optional; derived if omitted
  pos: { x, y, z },
  yaw: 0,
  scale: 1,
}];
```

## Play HUD

Profession levels surface on **Harvest / Build** plate (`PlayModeHud` + `professionLevels` until bag is fully mirrored into the plate).

### Player Auto Harvest (production)

| Piece | Role |
|-------|------|
| `PlayModeHud` ability **Auto** | Toggles React state + `onAutoHarvestChange` |
| `VoxelEngine.setPlayerAutoHarvest(on)` | Engine flag |
| `tickPlayerAutoHarvest` in `updatePlay` | Nearest node swing / `tryMineBlock` while **Harvest** HUD mode |

Combat HUD mode does **not** auto-harvest (player is in fight mode). Manual LMB still uses `tryHarvestNodeSwing` + `tryMineBlock`.

### Unit auto-harvest (allies)

| Piece | Role |
|-------|------|
| RMB context `assign_auto_harvest` | `orderAutoHarvest(allyUnitId(i, name), …)` |
| `updateAllies` | Orders **before** combat hold — walk + `tryHarvestToward` |
| Loot | Same `onLoot` path as the player |

Unit ids: `allyUnitId(index, name)` → `ally_${index}_${name}` (SSOT in `lib/interact/unitOrders.ts`).

### Chests (deployable element)

| Path | Behavior |
|------|----------|
| Prop `chest` / `dungeon_chest` | Registered on spawn → E / `open_chest` |
| Raft modules with chest | `attachChestToRaft` → `registerChest` |
| Deck `build_chest_on_deck` | Storage bag chest |
| Bare maps | `ensureStarterChests` on `enterPlay` if zero chests |
| API | `registerChest(holder, { dungeon?, mixer?, open? })` · `getOpenableChestCount()` |

Open: walk within `CHEST_OPEN_RANGE` (~2.6 m) + **E**, or harvest RMB → Open chest. Loot via `rollChestLoot` → container UI.

## Tests

```
pnpm exec vitest run src/lib/harvest/harvest.test.ts src/lib/interact/interact.test.ts --pool=forks
```

## Done: TwoBone IK + debris colliders

### Two-bone IK (`lib/harvest/twoBoneIk.ts`)

- Analytic shoulder → elbow → hand after `CharacterAnimator.update`
- Mixamo: `RightArm` / `RightForeArm` / `RightHand`
- Envelope from hit `IkHandHint` (blendIn / hold / blendOut / peak)
- First-person held-tool nudge toward strike
- Wired in `updatePlayerAvatar` → `updateHarvestIk`

### Debris pool (`lib/harvest/debrisPool.ts`)

- InstancedMesh (≤256), vertex colors by break FX palette  
- **Sphere colliders** per chunk, layer `DEBRIS`, query via `colliders()`  
- 4 substeps, bounce, friction, angular damp, sleep  
- Terrain height via `getBlockFn` (anti-tunnel)  
- Spawned on harvest **break** from `anim.chunks`

## Review later (do after)

### 4 — Minimap `hrvl_` pins

- Source: `HarvestWorld.all()` + `scene.harvestables`  
- Stable key = `locationId`; color by def.kind; dim when broken/respawning  
- Optional: compass ping on select  

### 5 — Co-op harvest HP authority

- Host owns HP/timers; peers send hit requests; host validates tool/profession  
- Broadcast compact delta `{ instanceId, health, state, respawnIn }`  
- Locations stay deterministic; only runtime state needs authority  

### Still open

- Visual GLB spawn per harvest instance (`modelKey`)
