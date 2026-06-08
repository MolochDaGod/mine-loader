---
name: Voxel render performance & view distance
description: How Voxel Realms limits draw cost (view distance, fog, render-loop pausing) and the invariants to keep
---

# Voxel Realms render-performance design

A single `VIEW_DIST` constant in `voxelEngine.ts` governs the whole "play-mode"
draw budget. Keep these in lockstep when changing it:

- `scene.fog` far == `VIEW_DIST`; fog near is a fraction of it. **Fog far must stay
  < camera far** so geometry is fully fogged before the near/far clip plane (no
  hard pop-in). Camera far is `VIEW_DIST + margin`.
- Sun shadow frustum bounds are tied to `±VIEW_DIST` (tight = crisper, cheaper).
- Orbit zoom max and initial radius are capped to ~`VIEW_DIST` so big worlds
  (512/1024) aren't just a wall of fog — the overview camera intentionally only
  shows a `VIEW_DIST` patch; pan/zoom to explore.
- `cullDistant()` hides entityGroup/propGroup holders past `VIEW_DIST` (XZ dist,
  throttled every few frames). Three.js already frustum-culls; this also drops
  things that are in-frustum but behind the fog.

## Render-loop pausing (power saving)
`animate()` early-returns when `paused` OR `tabHidden` (visibilitychange).
`generate()` sets `paused = true` at the start (load screen covers the scene, so
spend that GPU/CPU on world-gen) and resumes.

**Why the resume is a token-aware `finally`:** `generate()` can throw or be
superseded by a newer `generate()` (regenerate). A plain success-path unpause
left the loop stuck paused on error. A blanket `finally` unpause would resume an
*older* run mid-build and unpause while a newer run still wants the scene hidden.
So the `finally` only unpauses if `renderCancelToken.id === myToken` (this run
still owns the scene). Call sites also `.catch` to drop the React load overlay.
