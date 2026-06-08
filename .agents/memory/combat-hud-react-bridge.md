---
name: Combat engine→React bridge (Voxel Realms Play mode)
description: How the engine's combat state reaches React, and the two non-obvious pitfalls in that bridge.
---

# Combat engine→React bridge

Play-mode melee combat lives entirely in the engine (`voxelEngine.ts`). It surfaces to
React through a single throttled `onCombat(CombatState)` callback wired in
`VoxelCanvas` and consumed by `Game.tsx` (renders `CombatHUD`, mirrors health into
`useGame`).

## Throttle must use real dt
The emit throttle accumulator (`combatEmitAcc`) must be incremented with the real
frame `dt` passed from `updatePlay` (`emitCombat(false, dt)`), targeting ~80ms.

**Why:** a hardcoded per-frame step (e.g. `+= 0.016`) ties the emit cadence to frame
rate — over-emitting (extra React churn) at high FPS and lagging the HUD/health sync
at low FPS. Event-driven emits pass `force=true` and bypass the accumulator.

**How to apply:** any new combat emit site that isn't an event should thread the real
dt; never reintroduce a fixed step.

## Health-mirror ref must resync on entering Play
`Game.tsx` mirrors engine combat `health` into the persistent player save only when it
changes, tracked by `lastHealthRef`. On entering Play (`switchMode("play")`) the engine
full-heals, so resync `lastHealthRef.current = player.maxHealth` right there.

**Why:** without the resync, if the stored ref already equals the incoming full-health
value, the first snapshot's `setPlayer` is skipped and the hearts HUD can desync from
the engine on subsequent damage.

**How to apply:** keep the resync co-located with the `setCombatMaxHealth` call in
`switchMode`.
