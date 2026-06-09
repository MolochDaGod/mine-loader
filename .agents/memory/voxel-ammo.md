---
name: Voxel crossbow ammo / bolt inventory
description: How crossbow bolts tie the engine combat ammo to the React inventory (authority + sync rules)
---

# Crossbow bolts = real inventory resource

Bolts are a stackable inventory item; the crossbow consumes one per shot, fire is
blocked at zero, and there is **no passive ammo regen**. Restock is by recovering
spent bolts (a shot that hits terrain/a foe drops a recoverable mesh; walking over
it adds a bolt back) **or by opening world chests** (loot includes bolts).

**Chest loot path (a second restock source):** the engine tracks chest holders
(village `chest` + `dungeon_chest`), `interact()` (E key) opens the nearest one
once, rolls `rollChestLoot(dungeon)` from `items.ts`, and emits the stacks via the
`onLoot` callback. React folds non-bolt stacks straight into the inventory; for the
bolt stacks it ALSO re-syncs the engine via `setAmmo(lastAmmoRef + bolts)` and bumps
`lastAmmoRef` so the `onCombat` mirror doesn't fight the grant (don't also add bolts
to `playAmmo` inside the engine, or they'd double-count).

**Authority / sync model (mirror of the health pattern):**
- The React inventory is the source of truth between sessions; during Play the
  engine's `playAmmo` is the live authority.
- On entering Play, `Game.switchMode` seeds the engine via `eng.setAmmo(countBolts(inventory))`
  **before** `eng.setMode("play")`, and sets `lastAmmoRef`.
- The engine mirrors `playAmmo` back into the inventory through the throttled
  `onCombat` snapshot (`s.ammo`) + `lastAmmoRef` + `withBoltCount()`, guarded on
  `s.active`.

**Why / constraints (don't regress):**
- `enterPlay` and `respawnPlayer` deliberately do **not** reset `playAmmo` (no free
  quiver). That's why `setAmmo` must be called from React after seeding — if you
  re-add an ammo reset in enterPlay it will clobber the synced inventory value.
- The ammo write-back must stay guarded on `s.active`, or non-play `onCombat`
  emits would overwrite the inventory bolt count.
- Bolt recovery runs in `updateBoltDrops`, ticked in **both** `updatePlay` and
  `updateBoat` (same dual-path rule as `updateProjectiles`).
- `countBolts` / `withBoltCount` (in `items.ts`) are the only safe way to read/set
  the bolt count — `withBoltCount` collapses duplicate bolt slots and keeps an
  empty quiver slot at zero.

**Crafting restock (the only way to *grow* the stock):**
- Bolts can be crafted from materials (`craftBolts`/`canCraftBolts`/`BOLT_RECIPE`
  in `items.ts`) via a button in `InventoryPanel`. Crafting mutates the React
  inventory only — no engine call is needed because the InventoryPanel renders
  *only outside Play mode*, so the new count is picked up by the existing
  `setAmmo(countBolts(inventory))` seeding on the next enterPlay. Don't try to
  craft during Play (panel isn't shown there); if that ever changes, the engine's
  `playAmmo` is the live authority and would clobber a React-side craft.
