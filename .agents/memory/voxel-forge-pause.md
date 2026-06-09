---
name: Voxel forge bench + playPaused
description: Invariants for the blacksmith forge Play-mode pause + the runtime asset-base-URL switch.
---

# Forge bench / playPaused pause

When a blocking React modal (the blacksmith forge `CraftingBench`) opens over Play mode, the engine sets a `playPaused` flag and the React `onClose` resumes via `setPlayPaused(false)`.

**Rule:** Play-mode input/sim is spread across MORE than one handler, so a single early-return is not enough to "pause" the game. Every Play input/sim path must honor `playPaused`:
- `updatePlay` (sim loop)
- `onKeyDown` (keyboard actions)
- the canvas `mousedown` Play branch (attack/fire/place-trap)
- `onPointerUp2` (which otherwise re-grabs pointer lock the instant the modal releases it)

**Why:** the architect review caught that gating only `onKeyDown`+`updatePlay` left mouse attacks firing and pointer-lock being re-acquired behind the open modal.

**Rule:** `playPaused` MUST be force-reset to `false` in `enterPlay` and `exitPlay` (and it's never set true except in `openForge`). The only resume path is the React `onClose`; if the player dies/exits/re-enters while the bench is open, a latched `playPaused=true` would lock all input/sim on the next Play session. Resetting on both play transitions makes it self-healing.

# Runtime asset base URL (R2-ready)

`modelLibrary.resolveAssetBase()` → `ASSET_BASE` is built from `VITE_ASSET_BASE_URL` (full assets-root URL, trailing slash enforced), defaulting to `${BASE_URL}assets/`. ALL asset fetches (models, block atlas, crosshairs) must route through this helper so the whole library can be repointed to an R2/CDN host purely via that env var, with bundled local assets as the default. Don't hardcode `/assets/...` paths anywhere.

RPG weapon OBJs (`public/assets/rpg_weapons/`) share one `palette.png` via each WEAPON def's `paletteOverride`; the OBJs keep `usemtl palette` with NO MTL file (textured from the shared palette, not a per-OBJ material).
