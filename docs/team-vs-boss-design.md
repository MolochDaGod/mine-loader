# Team vs. Boss — the ally / party system

A "team" is the player plus a handful of **friendly NPC allies** that fight at
your side. Each ally's combat behaviour is decided by an AI "brain" that reads
its **loadout** (weapon + skills) and derives a **combat role**. The first real
use is **The Hollow Arena**, which now ships a tank + ranged + support party so
the boss fight is a genuine team-vs-boss encounter.

## The role brain (`src/lib/allyRoles.ts`)

Pure, headless-testable. No engine or THREE imports, so it runs under vitest.

`roleFromLoadout(weapon, skills) -> AllyRole` maps a loadout to one of four roles
by keyword matching (checked in priority order so the most specialised wins):

1. **support** — `heal`, `staff`, `wand`, `bless`, `mend`, `cleric`, …
2. **ranged** — `bow`, `crossbow`, `gun`, `snipe`, `archer`, `volley`, …
3. **tank** — `shield`, `guard`, `taunt`, `hammer`, `mace`, `bulwark`, …
4. **melee** — the default (sword / axe / unknown).

`roleStats(role)` / `loadoutToStats(loadout)` resolve the role's combat profile —
`hp`, `dmg`, `reach`, `speed`, `aggro`, `windup`, the behaviour flags
(`ranged` / `heals` / `taunts`), the `followDist` leash, and the friendly `tint`.
This is the single source of truth the engine reads when building an ally.

## Data model (`MapSpec.allies`)

Allies ride the scene the same way the boss + minions do, so they flow through
solo localStorage saves and multiplayer snapshots for free. Each entry is
`{ x, z, name?, weapon?, skills?, scale? }`. `normalizeMap` sanitises untrusted
input: finite/clamped coords, capped array length, sanitised skill strings, and a
clamped scale — malformed scenes can't crash the engine.

## Runtime agent (`src/lib/voxelEngine.ts`)

Allies reuse the **proven animated-humanoid path** (`box_hero` + `CharacterAnimator`
+ the `foeAnim` map) and a state machine that **mirrors the Foe state machine**,
but with friendly intent:

- `spawnArenaCombatants` spawns each `map.allies` entry as a humanoid tinted by
  role, and flags its patrol with `ally` so it becomes an ally (not a foe).
- `buildAllies` (on `enterPlay`) turns ally patrols into live `Ally` agents;
  `buildFoes` skips ally patrols. `clearAllies` (on `exitPlay`) restores holders.
- `updateAllies(dt)` runs the team AI: acquire the nearest living foe, engage by
  role (melee/tank chase + strike, ranged kite + fire a visible bolt, support
  heal the team + poke), and **leash back to the player** when no foe is in range.
- `collectFoeTargets` now includes allies (with an `allyRef`), so **foes can
  target and damage allies** — the team genuinely soaks damage and a taunting
  tank pulls a foe's aggro off the player. Foe strikes route to `damageAlly`.

### Invariants / gotchas

- `updateAllies` is called from **both** the on-foot and boating update paths
  (same rule as `updateFoes`).
- `coopIsPeer` guard: only the host/solo client simulates allies; **peers render
  allies idle** — allies are not networked yet (a bounded, documented limitation).
- Lifecycle reset lives in three places that must stay in lockstep:
  `clearWorldModels` (`this.allies = []`), `buildAllies` (enterPlay), `clearAllies`
  (exitPlay). Allies **reference** shared holders — never dispose them.

## HUD (`src/components/CombatHUD.tsx`)

`CombatState.allies[]` (filled by `emitCombat`) drives **ally frames** top-right:
per-ally role icon, name, health bar, and **F1–F3 quick keys** (`ally1`/`ally2`/
`ally3` bindings). Downed allies grey out. Pre-fight shows **Team holding**;
after `bossFightActive`, **Engage**.

## Pre-fight hold

Until the boss leaves idle, the player fires (gun/combat), or an F-key command
fires, allies **only hold staggered posts behind the player** — they do not
aggro. This keeps the approach readable and the rendered boss encounter paced.

## The Hollow Arena party

`buildHollowArena` (`src/lib/mapTemplates.ts`) spawns three allies near the player
spawn whose loadouts resolve to the classic trinity:

- **Bastion** — Greatsword + guard/taunt/shield → **tank** (soaks, pulls aggro)
- **Sable** — Crossbow + marksman/snipe → **ranged** (fires bolts from range)
- **Wren** — Staff + heal/blessing/mend → **support** (heals the team)
