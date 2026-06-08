---
name: Voxel Realms third-person camera + honest aim
description: How over-the-shoulder offset and crosshair-honest aiming are kept consistent
---

In `artifacts/voxelcraft/src/lib/voxelEngine.ts` Play mode:

- **Over-the-shoulder offset** (`CAM_SHOULDER`): the lateral `right * CAM_SHOULDER` shift is added
  to BOTH the camera position AND the `lookAt` target. Adding it to both makes the offset cancel
  along the forward axis, so the avatar sits off-center but the camera forward ray stays parallel
  to the look direction (no aim skew).
- **Honest aim:** melee cone + ranged shots must aim at what's under the screen-center crosshair,
  not the player's body yaw. Use `aimPoint()` (= camera.position + `getWorldDirection()*dist`) and
  `aimForward()` (horizontal player→aimPoint) instead of raw `playYaw` in `computeAiming`,
  `applyMeleeHit`, and `fireProjectile`. This is what keeps the reticle truthful across first- and
  third-person.

**Why:** with a shoulder offset, a yaw-based aim direction no longer matches the visible crosshair,
so you'd miss what you're pointing at. Routing aim through the camera ray fixes both views with one
code path.

**How to apply:** any new player-originated targeting (new weapon, interaction ray) should reuse
`aimForward()`/`aimPoint()` rather than reconstructing a direction from `playYaw`/`playPitch`.
