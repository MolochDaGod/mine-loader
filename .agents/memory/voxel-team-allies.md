---
name: Voxel team / ally system
description: Player-allied combat NPCs ("the team") — role brain, runtime agent rules, and the foe-vs-ally wiring.
---

# Team / allies (friendly combat agents)

Players can fight alongside **NPC allies**. Each ally's behaviour comes from an
AI "brain" that derives a **combat role** (tank / melee / ranged / support) from
its loadout (weapon + skills). First real use: The Hollow Arena team-vs-boss.

## Design rules (don't regress)

- **The brain is pure** (`src/lib/allyRoles.ts`) — no THREE/engine imports, so it
  is headless vitest-testable. `roleFromLoadout` checks roles in priority order
  (support → ranged → tank → melee) so the most specialised keyword wins;
  `loadoutToStats` is the single source of truth for an ally's combat profile +
  friendly tint. **Why:** keeps the decision logic testable and one-place.

- **Allies reuse the foe path.** They are built on the animated-humanoid path
  (`box_hero` + `CharacterAnimator` + the `foeAnim` map) and a state machine that
  mirrors `Foe`, but target the nearest hostile foe and **leash to the player**
  (`followDist`). They **reference shared holders — never dispose** them.

- **Allies ride `MapSpec.allies`** (like boss/minions), so they flow through solo
  saves + multiplayer snapshots for free. `normalizeMap` sanitises the array
  (finite/clamped coords, capped length, sanitised skills, clamped scale).

## Engine wiring (the lockstep points)

- `spawnArenaCombatants` spawns ally patrols (role tint, `ally` flag on patrol).
- `buildFoes` **skips** ally patrols; `buildAllies` turns them into `Ally` agents.
- Lifecycle reset must stay in lockstep across **three** places: `clearWorldModels`
  (`this.allies = []`), `buildAllies` (enterPlay), `clearAllies` (exitPlay).
- `updateAllies(dt)` must be called from **both** the on-foot and boating update
  paths (same rule as `updateFoes`).
- `collectFoeTargets` includes allies with an `allyRef`; foe strike handlers route
  `tgt.id === null && tgt.allyRef` to `damageAlly` (else it's the player). A
  taunting tank bumps the foe's `lastSeen*`/`alert` to peel aggro off the player.
- **Co-op:** `updateAllies` early-returns when `coopIsPeer` — only host/solo
  simulates allies; peers render them idle. Allies are **not networked yet**
  (bounded, documented limitation).

## HUD

`CombatState.allies[]` (filled by `emitCombat`) drives the compact **Party** widget
in `CombatHUD.tsx` (role icon + name + health bar; downed allies grey out).

Full writeup: `docs/team-vs-boss-design.md`.
