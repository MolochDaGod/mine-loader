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
| `lib/itemInfo.ts` | Item / skill / recipe tip formatters (SSOT) |
| `components/ui/HudTip.tsx` | Hover tip bubble for play slots |
| `components/play/PlayModeHud.tsx` | Live play overlay |
| `components/play/play-hud.css` | Slot/bar/unit-frame alignment |
| `components/InventoryPanel.tsx` | Bag, hotbar, quick craft, item inspect |
| `components/mmo/SkillTreePanel.tsx` | Class skills main panel |
| `lib/mmoUi.ts` | MMO UI 4 helpers |
| `lib/uiIcons.ts` + `GameIcon` | Sliced RPG icons (prefer over raw emoji when key exists) |

## UI best practices (slots · bars · frames · icons)

### Layout (1920 ref)

| Region | Content | Rule |
|--------|---------|------|
| Top-center | Harvest / Combat toggle | Hold Q radial mirrors engine |
| Top-left (combat) | Class F + ult R | Small strip; strip label |
| Top-right (combat) | Pots + gold | Gold after pots, left rule |
| Below toggle-left | **Unit frame** (Part_1) | Name, race/class, HP bar |
| Bottom-center (combat) | AB3 12 slots + HP/MP wings + XP | Slots evenly centered; wings aligned to art recesses |
| Bottom-left (harvest) | MAB action bar | Large tool slot first; meters under |
| Bottom-right (harvest) | MOBA rack | Avatar · 6 tools · gold; profts → **I** |

### Slots

1. **Square** frames; icon ~68–75% of slot, centered, drop-shadow.  
2. **Index** top-left (1–9); **count** bottom-right; **bind** (F/R) top-right when not indexed.  
3. **Active** = gold outline + soft glow (held tool / hotbar).  
4. **Tip** always multi-line: name · kind · dmg/def · ammo · key (`itemInfo.ts`).  
5. Empty slots still show frame + tip “Empty · purpose”.

### Bars & unit frames

1. HP red / green fills use craftpix art (`mab_fill_*`, `ab3_stat_fill_*`, `uf_fill_*`).  
2. Labels **centered on fill**, high-contrast shadow, tabular numbers.  
3. XP under combat bar: level + current/next.  
4. Stamina on harvest meters; mana on combat wing (right).

### Icons

| Preference | Source |
|------------|--------|
| 1st | 3D model snapshot (`useModelIcon` / `model`) |
| 2nd | Sliced RPG key (`GameIcon` + `uiIcons`) |
| 3rd | Item `emoji` |

Never invent second icon paths; use `ASSET_BASE` / `gameIconUrl`.

### Inventory · crafting · skills

| Surface | Practice |
|---------|----------|
| **Item info strip** | Click bag/hotbar → inspect name, kind, dmg/def, qty |
| **Quick craft** | Bolt recipe with have/need (green/red); full book at forge **E** |
| **Recipe book** | Undiscovered = `???`; blueprints unlock premium |
| **Weapon skills 1–5** | Empty combat slots show kit emoji + tip (STA/MP/CD/key) |
| **F / R** | Class + ultimate from `skillKitForStyle` |

### Alignment checklist

```
[ ] Mode toggle centered; unit frame not overlapping it
[ ] Combat slots equal size; wings slightly smaller
[ ] HP/MP numbers sit inside wing art, not on slots
[ ] Gold coin 16px + tabular count
[ ] Tooltips open above slots (bottom bar) / left of right rack
[ ] Mobile: harvest rack rises above bar; unit frame shrinks
```

## License

Craftpix packs — commercial license as purchased. Do not re-upload as free assets.
