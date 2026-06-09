---
name: Voxel audio + impact FX
description: How Play-mode sound and particle/flash effects are wired in voxelEngine.ts
---

# Voxel audio + impact FX (Play mode)

All in `artifacts/voxelcraft/src/lib/voxelEngine.ts`. No audio asset files — SFX are synthesized.

## Audio
- Lazy `AudioContext` + master gain + one shared white-noise buffer, built in `ensureAudio()`.
- **Must** be created/resumed inside a user gesture — done in `enterPlay()`. Browsers block autoplay otherwise.
- Primitives: `tone(freq,dur,opts)` (oscillator + AD envelope) and `noise(dur,opts)` (noise buffer through biquad filters). Reuse these for any new SFX rather than adding files.
- `playTrapSfx(type)` = per-type trap sound; `playHitSfx(power 0..1)` = weapon impact, meatier with damage.
- Context is `close()`d in `dispose()`. All audio is wrapped/guarded so a failed context never breaks the game.

## Impact FX (visual)
- `fxBits` (particle debris, shared box geo + per-color cached MeshBasicMaterials) and `fxFlashes` (expanding fade-out spheres, per-flash transparent mat disposed on expire).
- Spawn helpers: `spawnBurst`, `spawnFlash`, composed by `spawnTrapFx(type,...)` and `spawnHitFx(...,power)`.
- Ticked from `animate()` via `updateFx(dt)` (runs regardless of foot/boat). Cleared in `exitPlay()` (`clearFx()`) and disposed in `dispose()`.

## Foe hit reaction
- `damageFoe()` is the single central hook for ALL damage (melee/ranged/traps) → it sets a damage-scaled scale "punch" (`hitT`/`hitMag`) + decaying knockback (`kbX`/`kbZ`, reduced for bosses) and spawns sparks.
- Punch/knockback are applied + decayed each frame in `updateFoes()`; `updateFoes` now sets foe scale every frame (back to `baseScale` when not punching) — don't add another per-frame scale writer that fights it.
- **Why central:** keeps feel consistent and avoids double-sounds — trap sounds fire once per trigger in `updateTraps`, not once per damaged foe; `playHitSfx` is called by melee/ranged callers, not inside `damageFoe`.
