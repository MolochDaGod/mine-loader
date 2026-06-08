---
name: Voxel Realms World Editor + Play mode
description: How the in-app world editor and first-person play/test mode are wired into the engine, and the two non-obvious persistence/lifecycle invariants.
---

# World Editor + Play mode

The editor and play mode live **inside the same hand-ported engine class** as the
renderer (`EngineMode = "view" | "editor" | "play"`, switched via `setMode`).
Authored content is a `SceneDoc` (props/npcs/colliders/triggers/paths/blockEdits/
spawn) applied on top of the procedural world. Block edits are baked during
`generate()`; props/npcs go in a separate authored group; gizmos
(colliders/triggers/paths/spawn) render **only** in editor mode. The engine raises
`onSceneChange/onSelect/onTrigger/onModeChange` callbacks to React.

Play mode is a pointer-lock first-person controller (WASD + look + jump) with
gravity and per-axis AABB collision vs terrain blocks **and** authored box
colliders. Triggers fire on entry; path-bound objects move. Mover/trigger state
resets each time play mode is entered.

## Editor↔Play preserves context (no regen on mode switch)
**Rule:** Switching modes never calls `generate()` — the world is built once and
modes just toggle. `enterPlay` snapshots the editor orbit camera + selectedId;
`exitPlay` restores them so returning to the editor lands exactly where you left
(camera, selection, reopened inspector via re-emitted `onSelect`). Play moves the
camera imperatively without touching `this.orb`, so the orbit is preserved by
default — the snapshot/restore is the explicit guarantee.
**Why:** A full regen on every play↔edit toggle reset the camera/selection and
made iterating frustrating.
**How to apply:** `exitPlay` only runs `respawnAuthored()` when `playDirty` is set
— i.e. play actually moved authored nodes (path movers / patrol NPCs) or a spawn
trigger added a clone. When nothing moved, skip the rebuild so re-entry is instant.
Any new play-time mutation of authored objects must set `playDirty = true`.

## Invariant 1 — dispose() must remove ALL global listeners
**Rule:** The engine registers keydown/keyup/pointerlockchange/pointerup/
pointermove (window/document) in addition to mouse/visibility. `dispose()` must
remove every one and call `exitPointerLock()` if the canvas owns the lock.
**Why:** VoxelCanvas constructs/disposes the engine on mount/unmount. Listeners
left attached on a disposed instance keep firing after remount (e.g. mode
switches), corrupting input and leaking memory.
**How to apply:** Any new `addEventListener` in the constructor/attachControls
needs a matching `removeEventListener` in `dispose()`.

## Invariant 2 — persist editor scene with flushScene(), not setScene()
**Rule:** On Exit / page unmount, persist the live scene with `flushScene()`
(synchronous: updates `saveRef.current` AND writes localStorage immediately), not
`setScene()`.
**Why:** `setScene` is async React state; the Exit handler then calls
`logout()`/`saveGame()` synchronously, which read the stale `saveRef` and drop the
latest edits. `flushScene` writes through the ref so the same-tick logout sees it.
**How to apply:** Game.tsx Exit button + the unmount cleanup effect both use
`flushScene(liveScene.current)`.
