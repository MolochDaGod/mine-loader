---
name: Custom content in multiplayer
description: Rules for keeping SceneDoc.custom (bosses/missions/movement) working across the multiplayer relay and mid-Play scene adoption.
---

# Custom content (SceneDoc.custom) in multiplayer

## Rule 1 — applyRemoteScene must mirror enterPlay's custom application
Anything Play mode derives from `scene_.custom` at `enterPlay` (movement preset via `resolveMovement`, authored foes via the authored-foe spawn loop) MUST also be re-applied in `applyRemoteScene` when `mode === "play"`.
**Why:** joiners receive host scene edits mid-Play via `applyRemoteScene`; it rebuilds authored holders (`respawnAuthored`) but nothing else, so authored foes stayed stale in `this.foes` and movement presets never reached joiners until they re-entered Play.
**How to apply:** when adding a new play-time behavior driven by `custom`, wire it in BOTH `enterPlay` and the `mode==="play"` branch of `applyRemoteScene` (which calls `spawnAuthoredFoes()` after filtering authored foes out). Keep foe ordering: patrol foes are a stable prefix, authored foes are the tail — index-based foe snapshots (`t:"foes"`, `i`) depend on it.

## Rule 2 — adopting a remote scene must prime the relay signature
Every adoption handler (coop + worldNet, `onAdoptScene` AND `onAdoptWorld`) must set `lastSceneSig.current = sceneSigOf(scene)` before applying, using the exact (normalized) object the engine will receive.
**Why:** the engine's `commitScene` after adoption fires `onSceneChange`, and a stale signature made joiners echo the identical scene back to the network → redundant authored rebuilds on every peer.
**How to apply:** use the shared module-level `sceneSigOf` (Game.tsx) for both the relay-decision and the priming; never hand-roll a second serialization (key-order equality matters).

## Verification pattern that works
Scripted two-client WS session against the REAL built api-server: mock Grudge identity HTTP server + `GRUDGE_API_BASE` env override, throwaway public `persistent_worlds` row, real `ws` clients on `/api/world?token=..&world=..`. Covers relay, late-join snapshot, per-player progress isolation across reconnect, and Postgres flush. Harness: `.local/e2e_world_custom.mjs` (self-cleaning). Engine side can't run headless (WebGL) — cover via typecheck + unit tests + browser smoke.

Mission progress is client-local (each client's GameSave; server `prog` keyed by playerId) — per-player tracking is inherent, don't "fix" it server-side.
