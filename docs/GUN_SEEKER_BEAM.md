# Seeker bomb gun + charged beams

**Mesh:** `C:\Users\nugye\Documents\projectilebomb.glb`  
**SPA asset:** `/assets/models/projectilebomb.glb`  
**CDN:** `https://assets.grudge-studio.com/models/vfx/projectilebomb.glb`

## Abilities

| Mode | Input | Behavior |
|------|--------|----------|
| **Seeker bomb** | LMB tap / short hold | Small projectilebomb clone from **barrel**; strong homing (`SEEKER_HOMING` ≫ spline); **low damage**, **high physical push** unless blocked |
| **Charged beam** | Hold LMB **1s** (orb grows on muzzle), release | Colored beam along aim path; palette from explorer / class (`beamColorForCharacter`) |

Item: `seeker_gun` in inventory / Codex grant. Code: `lib/gunCombat.ts`, `lib/projectileBombVfx.ts`, `voxelEngine` gun path.

## Boss fight flow (`#/play`)

- Allies **hold formation behind the player** until `bossFightActive`.
- Fight starts when: boss leaves idle, player fires gun, or **F1–F3** ally command.
- Boss remains a full rendered humanoid (box_hero + scale) with stage HUD.
- Ally frames on the right show **F1–F3** quick keys.

## Locomotion

- Jump power default **+0.5 m** apex (`DEFAULT_MOVEMENT.jumpPower ≈ 9.86`).
- **Double jump**: second Space while airborne (1 air charge).
- **Swim**: Space up / C down (unchanged buoyant path + Swim clip).
- **Climb**: jump into a wall face / hold jump to pull up.
- **Edge assist**: sprint toward a cliff &gt;1.6 blocks damps speed.

## Block break → inventory

Broken blocks spawn **world item cubes**; auto-absorbed when within **4** blocks (`blockItemDrops.ts`).

## Skeleton / anim retarget

`lib/animRetarget.ts` + `CharacterAnimator` resolve Mixamo **and** Grudge **Bip001** clip/bone aliases so explorer, player, allies, and AI share one animation library.
