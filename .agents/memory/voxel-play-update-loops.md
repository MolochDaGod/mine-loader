---
name: Voxel Realms play-mode dual update loops
description: Why some per-frame play simulations must be invoked from both updatePlay and updateBoat
---

In `artifacts/voxelcraft/src/lib/voxelEngine.ts`, Play mode has two mutually-exclusive
per-frame paths: on-foot `updatePlay` and, while mounted, `updateBoat` (which `updatePlay`
early-returns into). They each separately call the shared simulation steps (`updateFoes`,
`updateMovers`, `updateAuthoredPatrols`, `checkTriggers`, `updatePrompt`, `emitCombat`,
and now `updateProjectiles`).

**Rule:** any system that must keep ticking regardless of whether the player is on foot or
in a boat MUST be called from BOTH loops. Adding it to only one silently freezes that system
in the other mode.

**Why:** ranged projectiles were added with the `updateProjectiles(dt)` call placed only in
`updateBoat`. Because firing is blocked while mounted, shots could be created (on foot) but
never simulated — they hung in the air, never moved/collided/expired. A code review caught it.

**How to apply:** when adding a new continuously-advancing play-mode system (timers, moving
entities, particles), grep for the existing shared step calls and confirm the new call sits in
both `updatePlay` and `updateBoat`.
