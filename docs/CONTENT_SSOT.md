# Content SSOT — create → assign → render → script

Mine-Loader unifies **boxes/blocks, items, armor, weapons, tools, traps, consumables, and cosmetics** under one content pipeline.

**Code:** `artifacts/voxelcraft/src/lib/content/`

| Module | Role |
|--------|------|
| `schema.ts` | `ContentDef` — inventoriable shape + combat/equip/block/script fields |
| `modelMap.ts` | Item id / slug → `modelCatalog` key (iron/mace/spear stand-ins) |
| `registry.ts` | Merge TOOL_ITEMS, recipes, SMART_*, terrain, `cat:*` blocks, ITEM_CATALOG, orphan tools |
| `index.ts` | Public API |

## Pipeline

```
CREATE   createInventoryItem(id) / createItem(id)
   ↓
ASSIGN   assignItemToInventory(inv, id) · useGame.grantContent(id)
   ↓
RENDER   resolveHeldFromContent → modelKey · placeType · first/third person mesh
   ↓
SCRIPT   HeldBehavior: none | melee | ranged | magic | trap | throw | consume | place
```

### Who calls what

| Surface | API |
|---------|-----|
| Play hotbar | `Game.tsx` → `resolveHeldFromContent` → `engine.setHeldItem` |
| Codex Catalog | **Create / Grant** → `grantContent(item.id)` |
| Codex Blocks | **Create / Grant ×16** → `grantContent("cat:"+slug)` |
| Crafting | `recipes.ts` outputs carry `model` via `resolveModelKey` |
| Loot / missions | Prefer `createInventoryItem` so stats/models stay consistent |

### Id space

| Prefix / form | Meaning |
|---------------|---------|
| `sword_iron`, `pickaxe_wood`, … | Playable tools/weapons (recipes + TOOL_ITEMS) |
| `cat:<slug>` | Codex block placeables (250+) |
| `pack/slug` | ITEM_CATALOG browse rows (550); inventoriable when family allows |
| `mc_*`, `knights_*`, `ranger_*`, `wizard_*` | Direct model-catalog weapons |
| `helmet_iron`, `trap_spike`, … | Armor / traps from recipes |

UI-only catalog rows (`ui-action`) stay **browse-only** (`inventoriable: false`).

## Model stand-ins

No dedicated iron pixel GLBs yet. `modelMap` maps:

- `sword_iron` → `mc_sword`
- `mace_*` → `mc_mace`
- `spear_iron` → `mc_iron_spear`
- `dagger_*` → `ranger_dagger`
- iron pick/shovel/axe → stone pixel tools

Every mapped key is unit-tested against `@workspace/asset-catalog`.

## Stats

Run tests:

```bash
pnpm --filter @workspace/voxelcraft test -- src/lib/content/content.test.ts
```

`contentStats()` reports total / inventoriable / creatable / byFamily / withModel.

## Rules

1. **Do not** invent a second inventory item shape — always produce `InventoryItem` via `createInventoryItem`.
2. **Do not** hardcode held meshes in Game/engine for new items — register ContentDef + modelMap.
3. Block place uses `placeType` (`stone`, `cat:…`); weapons never place.
4. Character/auth remains Builder SSOT; this module is **voxel gear + blocks only**.
