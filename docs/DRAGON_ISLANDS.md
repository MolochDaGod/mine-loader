# Dragon roost islands — mountain bowls for god-aspect fights

**Code:** `artifacts/voxelcraft/src/lib/dragonIslands.ts`  
**Lobby:** Map group **boss** → Solar Spire, Winter Veil, Void Caldera, …  
**Playtest:** https://mine-loader.vercel.app/#/play?boss=usurper  
**Sector pins:** `DRAGON_ISLAND_SECTOR_META` (promote to GrudgeBuilder `worldMapSectors`)

---

## Concept

Each god-aspect dragon (and **Namma**) owns a **deployable island**:

| Layer | What |
|-------|------|
| **Terrain** | Finite arena + **blockEdits** carving a **mountain rim** with a **flat bowl roost** in the center |
| **Assets** | Torches on the approach, campfire/chest/weapon rack at camp, rocks/trees on slopes |
| **Harvestables** | Mid-slope ring (ore, crystal, rock, trees) with stable `hrvl_` location IDs |
| **Boss** | `map.boss` + god-dragon danger-room spawn at roost; Hollow-style minions |
| **Party** | 4-man: **you** + **Bulwark** (tank taunt/block) + **Marksman** (ranged) + **Mender** (healer); all can **dodge** |

This is the **same WorldFile** format used for lobby maps and sector shells — not a one-off sandbox mesh.

```
        ████ mountain rim (peakHeight)
      ██      ██
     █   bowl   █   ← harvest band 0.35–0.75 radius
     █  ○ roost █   ← dragon + map.boss
      ██      ██
        ████ wall
   spawn · camp · torches → approach
```

Height function: `mountainBowlHeight(d, peak)` — flat pad for `d < 0.14`, ring peak ~`0.62`.  
South **approach ramp** (`approachRampHeight`) carves a walkable corridor from camp → bowl so the ring does not wall players out.

---

## Themes

| Aspect | Island name | Sector id | Notes |
|--------|-------------|-----------|--------|
| usurper | Solar Spire | `dragon_usurper_spire` | Lava hazard, fire ore |
| nightmare | Winter Veil | `dragon_nightmare_veil` | Snow peaks, water pool |
| soul_eater | Void Caldera | `dragon_soul_eater_void` | Deep stone, rare ore |
| boar | World-Spine | `dragon_boar_spine` | Heavy rock / trees |
| terror_bringer | True Sky Peak | `dragon_terror_true_sky` | 256 map, gold peaks |
| namma | Ethereal Falls Roost | **`ethereal_falls`** | Sand floor, water — Warlords sector |

---

## How to test (Mine-Loader)

```
#/play?boss=usurper
#/play?boss=namma
#/play?island=dragon-soul-eater
#/play?boss=terror_bringer
```

1. Loads mountain-bowl `WorldFile` (terrain + harvest + props).  
2. Enters **Play** — fleet character avatar (grudge6 / voxel).  
3. Spawns **god-dragon** at roost (`map.boss`) + **3 AI crew** (F1–F3).  
4. **LMB** MM combo · **R** hot zones · **short RMB** focus.  
5. Crew AI: tank **taunts/blocks**, archer **kites**, healer **mends**; all **dodge** telegraphs.

Or lobby → **Boss** maps → pick Solar Spire / Winter Veil / …

---

## Sector deploy (later)

```ts
import { DRAGON_ISLAND_SECTOR_META, buildDragonIslandWorldFile } from "@/lib/dragonIslands";

// Export WorldFile JSON for each pin, or generate at sector load from seed.
// GrudgeBuilder: worldMapSectors.worldBoss + sectorId from meta.
```

| Field | Use |
|-------|-----|
| `sectorId` | Open-world pin id |
| `seed` | Deterministic bowl + scatter |
| `mapTemplateId` | Lobby `dragon-*` |

---

## API

```ts
buildDragonIslandWorldFile("usurper")
mountainBowlHeight(d, peakHeight)
getDragonIslandTheme(aspect)
listDragonIslandThemes()
DRAGON_ISLAND_SECTOR_META
dragonRoostFromWorldFile(file)
```

---

## Tuning

| Want | Edit |
|------|------|
| Steeper mountains | `peakHeight` / `mountainBowlHeight` in theme |
| More ore | `harvestPool` + scatter count |
| Larger fight | `chunkIdx: 5` (256) like terror_bringer |
| Different floor | `floorBlock` / `roostBlock` |

Three.js path: VoxelEngine **meshing** of arena + blockEdits (not a separate heightmap mesh). Optional later: studio heightfield bake → blockEdits export.
