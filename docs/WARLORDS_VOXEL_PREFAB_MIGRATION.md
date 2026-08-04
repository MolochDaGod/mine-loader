# Warlords → Voxel prefab migration (Mine-Loader / GRUDOX)

## Law

**Never** put these on voxel prefabs / drops / default equip:

| Type | Role |
|------|------|
| `WAND` | Mage class kit |
| `GRIMOIRE` | Worge class kit |
| `RANGER_LOG` | Ranger class kit |
| `BATTLE_DUAL` | Warrior dual kit |

Those stay on **Warlords** `client.grudge-studio.com/arsenal` (product catalog).

## What *is* migrated

Non-class arsenal meshes already attached as MagicaVoxel `rpg_weapons` + forge book:

- knight_sword, saber, scimitar, falchion, battle_axe, flail, war_maul, rondel_dagger, longbow, runed_staff, …

**Code SSOT:** `lib/arsenal/src/warlordsVoxelMigration.ts`  
Exported from `@workspace/arsenal`.

## Wired for real use

| Layer | Where |
|-------|--------|
| **3D attach** | `asset-catalog` WEAPONS + `modelMap` + `characterEquipment` grips |
| **Icons** | `public/assets/item-icons/**` (+ `iconUrl` on forge outputs) |
| **Codex / Defs** | `content/registry.ts` → `registerWarlordsMigratedPrefabs()` (tags: `warlords-migrate`, `codex-weapon`, `grudox-ready`) |
| **Combat** | `@workspace/arsenal` ARSENAL_SPEC melee + inventory `damage` / `model` |
| **Craft** | `voxelcraft` forge recipes (`forgedRecipes`) |
| **Drops** | `items.ts` `DUNGEON_LOOT` includes migrated forged weapons |
| **Play** | GRUDOX hub → Mine-Loader voxelcraft with fleet auth |

Not in auto-generated `itemCatalogData.ts` (icon-sheet packs only). Codex registration is explicit via migration SSOT.

## Icon generation (mesh → PNG)

Prefer pack art under `item-icons/`. To bake from mesh:

```bash
# Author machine — render each WEAPONS key to item-icons/generated/{id}.png
# then set iconPath in warlordsVoxelMigration.ts
```

## Validation

```ts
import { assertNoClassKitsInMigration } from "@workspace/arsenal";
assertNoClassKitsInMigration(); // throws if class kit sneaks in
```
