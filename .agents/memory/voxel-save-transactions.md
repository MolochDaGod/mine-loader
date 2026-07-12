---
name: Voxel save-state transactions
description: How useGame persists save mutations and the one-event multi-mutation hazard.
---

# useGame save mutation model

`useGame` keeps the canonical save in a `saveRef` (mutable ref) AND React state
(`setSave`), and writes to localStorage via `persist`. There are TWO write styles:

- **Functional**: `setInventory((inv) => …)` → schedules `setSave((s) => …)`. Defers
  to React, reads the latest state at flush time.
- **Synchronous-from-ref**: helpers like `craftItem`/`discoverRecipe`/`craftGrid`/
  `takeContainerLoot` read `saveRef.current`, compute a `merged` object, then do
  `saveRef.current = merged; setSave(merged); persist(merged)` in one shot.

## The hazard (rule)
**Never mix a functional `setInventory` update with a from-ref object write (e.g.
`discoverRecipe`) in the same event handler.** The from-ref write computes `merged`
from `saveRef.current` *before* the queued functional update has applied, then
`setSave(merged)` overwrites it → the functional update's changes are silently lost.

**Why:** chest "Take All" once folded normal stacks via `setInventory` but learned a
blueprint via `discoverRecipe` in the same click; because dungeon blueprint loot is
appended last, the discovery write clobbered the queued inventory adds and dropped
the loot.

**How to apply:** when one event mutates several parts of the save, route it through a
SINGLE from-ref helper that folds every change into one `merged` (see
`takeContainerLoot`). Don't reintroduce direct `setInventory` + discovery combos for
container/loot flows.

## Bolt ammo re-sync
Bolts are real inventory but the engine is the play-time ammo authority. After a
from-ref helper adds bolts, re-sync once: bump `lastAmmoRef` + `engine.setAmmo(total)`
(`syncAmmo` in Game.tsx). The `onCombat` mirror compares `s.ammo` vs `lastAmmoRef`, so
after syncing they match and no double-count occurs.

## Event-driven progress counters (missions)
When several progress events can fire in one render cycle (multi-stack loot, rapid
kills), the update payload must carry a **delta**, and accumulation must happen
inside a functional `setSave` updater against the live state. Precomputing an
absolute progress value from a snapshot (props/ref) drops increments — two events
computed from the same stale snapshot both write "progress = 1". Rewards must be
granted on the not-completed → completed transition *inside* the updater so they
can't double-grant. Completion side effects (toasts) should watch actual quest
state in an effect, not predict from the snapshot.
