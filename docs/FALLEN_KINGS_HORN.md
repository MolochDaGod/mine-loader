# Fallen Kings Horn — Survival realm loop

## Asset

| Path | Role |
|------|------|
| `artifacts/voxelcraft/public/assets/props/the_fallen_kings_horn.glb` | Mesh |
| Catalog key `the_fallen_kings_horn` | `modelCatalog` PROPS |
| Item id `fallen_kings_horn` | Codex inventoriable consumable |

## Loop

```
Find Horn (chest / dungeon / rare drop)
    │
    ▼
Use (one-time) ──► permanent portal prop + AOE pull (8m)
    │
    ▼
Boss arena: The Fallen King
    │
    ├─ Die ─────────────► return to home portal (status: boss_pending, retry)
    │
    └─ Kill boss + chest ► portal status: realm_linked
                              │
                              ▼
                         New land chunk (biome cycle)
                         Return portal links home
                         Exactly one Horn to find again
```

## Code

| Module | Role |
|--------|------|
| `lib/fallenKingsHorn.ts` | Progress, AOE, activate/complete/fail, world builders |
| `lib/heldItemState.ts` | `SMART_CONSUME` + held model for horn |
| `lib/items.ts` | Dungeon loot + chest chance |
| `lib/mapTemplates.ts` | `fallen-king-arena` template |
| `pages/Game.tsx` | Use → arena; boss kill; chest → link; death → fail |

## Progress storage

`localStorage` key `ml:fallen-kings:v1`

## Codex

Grant from Codex Create using id `fallen_kings_horn` (registered via smart tables).
