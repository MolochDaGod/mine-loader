---
name: Voxel boss arenas (team-vs-boss)
description: How arena boss fights are built — pillars, staged boss, telegraph, and the one spawn path that actually animates.
---

# Voxel boss arenas (team-vs-boss)

Boss arenas extend the bounded `SceneDoc.map` arena (see `voxel-arena-maps.md`).
The team-vs-boss design rationale + research lives in `docs/team-vs-boss-design.md`.

## The one non-obvious trap: authored NPCs don't animate attacks
`spawnAuthoredNpc` plays an Idle clip and pushes the mixer to `authoredMixers`, but
it **never calls `foeAnim.set`**. So a boss/enemy placed as an authored scene NPC
will move and deal damage but will **NOT animate its attacks** (the foe AI's
`playOnce` no-ops with no animator).

**Therefore arena combatants must spawn through the procedural animated-humanoid
path**, the same one the procedural Hollow Knight uses:
`box_hero` template → `instantiate` → `CharacterAnimator` → push to `humanoids` →
`foeAnim.set(holder,{animator,style})` → push to `patrols` with
`{isBoss,bossName,baseScale}`. `buildFoes()` then turns patrols into staged foes
with working clips. This is what `spawnArenaCombatants` does, driven by
`map.boss` + `map.minions`. `populateModels` early-returns for arenas but calls
`spawnArenaCombatants` first.
**Why:** keeps bosses animated without touching the fragile authored-NPC path.

## MapSpec arena-boss fields
`floorBlock` / `wallBlock` (block-name overrides; pillars use `wallBlock`),
`pillars:{x,z,r,height}[]` (square cover columns, half-extent r), `boss:{x,z,name,
scale?}`, `minions:{x,z,scale?}[]`. `genArena` stamps pillars into the columns and
records footprints in `arenaPillars`; `tryMineBlock` makes pillar cells unbreakable
just like walls/bedrock.

## Boss has THREE stages now (was two)
`damageFoe` sets `stage=2` at ≤50% HP and `stage=3` at ≤25% (both flash + zero
stagger on entry). Stage gates wind-up (×0.7 at 2, ×0.5 at 3 — never instant),
recover (0.9→0.5→0.35) and attackCd (1.7→1.0→0.7); stage 3 also bumps `aoeRadius`.
All three must be edited in lockstep across the windup site, `playFoeAttack`, and
the recover branch, or cadence desyncs.

## Telegraph
`showBossRing` ramps the slam ring **yellow→red** via `setRGB(1,1-progress*0.85,
0.08)` in addition to growing + brightening, so timing is readable, not just zone.

## Co-op scaling is design-only (not wired)
No live peer-count exists at `makeFoe` time, so boss HP is fixed. HP/aggro scaling
for teams is documented as a recommendation in the design doc, not implemented.
