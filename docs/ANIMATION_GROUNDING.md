# Animation grounding & weapon skill clips (SSOT)

**Scope: BIPED characters only.**  
Flyers (dragons, birds, flying mounts) → see `LOCOMOTION_BIPED_FLYER.md` and `flightLocomotion.ts`.  
Ground animals/mounts keep own skeletons; only share terrain feet snap, not biped clip packs.

Implements **grudge-character-correctness** for:

- Guest Explorer (`box_hero` Mixamo)
- grudge6 race kits (when clips exist, or Explorer combat body + identity tint)
- TVS voxel **humanoids**
- Biped NPCs / foes / allies / remote peers
- Future fleet bipeds sharing clip **names**, **bones**, and **terrain feet** scripts

## Hard rule: biped feet on terrain

| Layer | Responsibility | Code |
|-------|----------------|------|
| **Bones / mesh** | Local feet at `Y = 0` (skinned body **min.y**, never pelvis) | `groundFeetLocal` / `deployGroundHumanoid` |
| **Clips** | No hip/root **position** tracks on grounded kits | `stripPositionTracks` |
| **Terrain** | Holder world `Y = terrainFeetY(x,z)` (block top) | `placeFeetOnTerrain` + `terrainFeetY` |
| **Capsule** | Player `playPos.y` = feet on terrain | same Y as holder |
| **One-shots** | Re-ground local feet after skill/attack | `CharacterAnimator` + `reGroundAfterAnimSample` |

**Do not** set feet from `Bip001 Pelvis` / `mixamorigHips` world Y — that is hip height (classic float).

## Why characters float / look at the ground

| Symptom | Cause | Fix in code |
|---------|--------|-------------|
| Float at hip height | Hip/root **position** tracks in attack packs | `stripPositionTracks` / `prepareClipsForGroundedKit` |
| Feet through terrain | Grounded using pelvis.y≈0 | `groundFeetLocal` from **skinned body min.y** |
| Look at ground after skill | Hip pitch + unstripped Y motion | strip tracks + re-ground after one-shot |
| Wrong attack clip | Name mismatch | `CLIP_ALIASES` (sword_shield, longbow, magic, …) |
| NPC float vs player | Different Y rules | All use `placeFeetOnTerrain` + `terrainFeetY` |

## Pipeline (mandatory order)

```
1. Load template (local SPA or CDN)
2. For kind===character: prepareClipsForGroundedKit (strip hip position)
3. instantiate → scale + bind-pose offset (feet ≈ 0)
4. deployGroundHumanoid(holder) — local feet at Y=0
5. CharacterAnimator(..., { groundHolder, groundY: 0 })
6. forceBase("Idle") → re-ground local once
7. Weapon skill / attack playOnce → sample → re-ground on end
8. Every frame / step: placeFeetOnTerrain(holder, terrainY)
   - player: terrainY = playPos.y
   - foe/npc: terrainY = terrainFeetY(x,z) [= surfaceY+1]
```

## Code SSOT

| Module | Role |
|--------|------|
| `src/lib/animGrounding.ts` | strip, ground, diagnose |
| `src/lib/animRetarget.ts` | shared clip + bone aliases |
| `src/lib/characterAnimator.ts` | loco + one-shot + re-ground |
| `src/lib/modelLibrary.ts` | character clip prep at load |
| `src/lib/weaponSkills.ts` | logical skill → clip names |
| `src/lib/voxelEngine.ts` | `makeGroundedAnimator` for all humanoids |

## Shared clip vocabulary

Players, NPCs, and bosses request **logical** names:

`Idle` · `Walk` · `Run` · `SwordAttack` · `GreatSword` · `MagicCast` · `BowDraw` · `Hit` · `Death` · …

Aliases map grudge6 pack names (`sword_shield_attack`, `SS_Attack`, …) onto the same keys so packs are interchangeable.

## Forbidden

- ❌ Ground with pelvis world Y = 0  
- ❌ Play weapon packs **with** hip position tracks on a grounded kit  
- ❌ Re-ground every walk frame (destroys foot bob)  
- ❌ Fit character height onto weapons/projectiles  
- ❌ Different anim systems per race without alias SSOT  

## Confirmation

```
[ ] Idle: |feet minY| < 0.12
[ ] SwordAttack one-shot: no permanent float after end
[ ] Foe + player same Idle/Attack names resolve
[ ] animGrounding tests green
```
