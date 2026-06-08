---
name: Voxel Realms character animator
description: How in-world humanoids are skeletally animated (CharacterAnimator + box_hero GLB), the one-shot hold rule, and the view↔play handoff that prevents leaked poses.
---

# Voxel Realms humanoid animation

In-world humanoids (villagers, patrolling zombies, the boss, procedural enemy foes) are skeletally animated on ONE rigged GLB (`box_hero`, baked via `.local/bake_character.mjs`). The static character FBX are no longer placed — they can't animate (no skeleton). The role key only picks a tint + attack style; every role shares the one rig.

`CharacterAnimator` (`src/lib/characterAnimator.ts`) wraps a THREE.AnimationMixer: a looping `setBase` (Idle/Walk/Run/SwordRun) plus clamped `playOnce` one-shot overlays that fade back to base on the mixer "finished" event. `forceBase` hard-resets.

## The `hold` one-shot rule (this was a real bug)
`playOnce(..., { hold:true })` (Death) must keep its clamped final pose. The fix lives in `handleFinished`: when the finished one-shot was `hold`, do NOT fade the base back in and do NOT fade the finished clip out — leave it clamped (weight 1, base faded out) until `forceBase()` clears it.
**Why:** the original code always faded the base back in regardless of `hold`, so dead foes popped back to standing.
**How to apply:** any future "stay in final pose" clip (KO, sit, sleep) uses `hold:true` and relies on this branch; don't "simplify" handleFinished back to an unconditional base fade-in.

## View↔play handoff (don't leak poses)
Foe state lives in two places: view-mode patrol wander sets Walk; play-mode `updateFoes` drives combat clips. The bridge MUST reset the rig on both edges or a clamped Death pose from one Play session leaks into the next (or into the wandering world):
- `buildFoes` → `forceBase("Idle")` per procedural foe on enter Play.
- `clearFoes` → `forceBase("Idle")` per foe on exit Play.
**How to apply:** every transform-based combat pose (rotation.x lean/topple/stagger) is guarded `if (!f.animator)` so animated foes use clips and static/authored foes keep the transform fallback. Keep that guard when adding foe states.

## Facing
`HUMANOID_FACE_YAW` (engine const, currently `Math.PI`) corrects box_hero's default facing vs the engine's `rotation.y = -dir + PI/2`. Set by reasoning, NOT visually verified — the headless test harness can't make a WebGL context, so verify facing in a real browser and adjust by ±PI/2 if needed.

## Tinting
box_hero is flat gray; `tintHumanoid` CLONES each source material before recoloring (never mutates shared template materials) and caches clones per `(role, source-material.uuid)` in `tintCache`, disposed in `disposeAssets()`.
