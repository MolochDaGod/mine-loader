# HUD + Craftpix UI (MMO UI 4 + RPG Game UI 896711)

## Production play HUD (part_3.psd)

**Source:** `C:\Users\nugye\Desktop\MouseWithoutBorders\craftpix-896711-rpg-game-ui (1)\part_3.psd`  
**Slices:** `public/assets/ui/rpg-game-ui/Part_3/`  
**Component:** `src/components/play/PlayModeHud.tsx`

### Harvest / Build mode

| Region | Art | Behavior |
|--------|-----|----------|
| Left plate | `MOBA - Items & Stats/mis_main_frame` | Avatar, **6 harvest tools**, gold, profession levels |
| Bottom-right cluster | `MOBA - Action Bar/mab_frame` | **1** equipped tool · **2–5** abilities/passives/auto-harvest · **3** consumables · HP + stamina bars |

### Combat mode

| Region | Art | Behavior |
|--------|-----|----------|
| Bottom | `Action Bar 3/ab3_main_bar` | **12 slots** (hotbar 1–9 + class wings), XP under bar |
| Center wings | `ab3_stat_fill_red/blue` | HP left · Mana right |
| Top-left | slot frames | Class / weapon skills |
| Top-right | potion frames + coin | Consumables / use items / gold |

Toggle: **Harvest / Build** ↔ **Combat** at top center in Play.

## Class skill tree (part_5.psd)

**Source:** `...\part_5.psd`  
**Slices:** `public/assets/ui/rpg-game-ui/Part_5/`  
**Component:** `src/components/mmo/SkillTreePanel.tsx` (Skills tab in main side panel)

Weapon-family skill rows (sword/axe/bow/staff/…) with ranks, ribbons, talent nodes — matches the part_5 spell book / talent layout.

## Older chrome (still used)

| Pack | Path | Use |
|------|------|-----|
| Custom HUD | `asset-src/hud/*.psd`, `public/assets/ui/hud/` | Reference / chrome piece |
| MMO UI 4 | `public/assets/ui/mmo-ui-4/` | Inventory, settings, quests, character card, panel tabs |

## Code map

| Module | Role |
|--------|------|
| `lib/rpgGameUi.ts` | Part_3 / Part_5 / Part_1 asset URLs |
| `lib/harvestLoadout.ts` | Tool rack, consumables, gold, professions, combat 12-bar |
| `components/play/PlayModeHud.tsx` | Live play overlay |
| `components/mmo/SkillTreePanel.tsx` | Class skills main panel |
| `lib/mmoUi.ts` | MMO UI 4 helpers |

## License

Craftpix packs — commercial license as purchased. Do not re-upload as free assets.
