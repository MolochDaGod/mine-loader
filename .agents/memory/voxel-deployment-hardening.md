---
name: Voxel Realms deployment hardening & physics direction
description: Durable decisions from the deployment-readiness review — physics stays custom, context-loss strategy, API error-handling baseline.
---

## Physics: keep the custom system — do NOT migrate to Rapier
The game uses a hand-built AABB collision + movement system (swimming, boats, parachute,
melee/ranged combat) inside the custom THREE.js voxel engine. The user explicitly chose to
**keep the custom physics and just harden/review it**, not migrate to Rapier.
**Why:** it works and is deeply integrated; a Rapier swap is a large, risky rewrite of all
movement + combat. **How to apply:** do not propose or start a Rapier migration unless the
user explicitly asks again; treat "rapier" mentions as aspirational, confirm first.

## WebGL context-loss: reload, don't rebuild in place
On `webglcontextlost` the engine halts the RAF loop and signals React to show a reload
overlay. **Why:** rebuilding every GPU buffer/texture mid-session for an engine this large
is fragile; a clean remount is safer and matches the project's graceful-failure philosophy.

## API production baseline
api-server must keep a JSON 404 handler + a global Express error-handler AFTER the `/api`
router so errors never leak HTML stack traces. Rate limiting is in-memory (fine for the
current single-instance autoscale deploy; revisit only if it scales to multiple instances).

## Planned larger rework (deferred, user-requested follow-up)
User wants a future ground-up rework planned separately (do review/fixes first, then rework).
Belongs in Plan mode as project tasks. Likely scope: split the ~8.5k-line voxelEngine.ts into
modules (terrain/meshing, combat, play-controller, models, FX), formalize an entity/system
boundary, and wire the 550-item catalog into real blocks/recipes/inventory + per-item voxel
models (the user's stated next phase). Not started.
