# Team-vs-Boss Arena Design (Voxel Realms)

A research-backed playbook for the boss-arena maps, and how the engine implements
it. Pairs with the first shipped arena, **The Hollow Arena**
(`src/lib/mapTemplates.ts` → `buildHollowArena`).

---

## 1. What a good boss arena does

Distilled from action-game / co-op encounter design (Dark Souls / Elden Ring boss
arenas, MMO raid design, Hades/roguelite arenas, fighting-game stage theory):

- **Bounded, legible space.** A clearly walled bowl with no fall-off. The player
  should always be able to see the whole fight; the space teaches its own limits.
  A roughly square footprint reads better than a long corridor for a single boss.
- **A readable grid + cover.** A small number of evenly-placed **columns/pillars**
  give melee players cover, break line-of-sight for ranged kiting, and turn a flat
  plane into a space with *decisions* (which side to circle, where to break LoS).
  Too many pillars = clutter that hides the boss; the sweet spot is ~6–8 in a
  symmetric ring so the layout reads at a glance and stays fair from any angle.
- **Telegraph readability.** Every dangerous move needs a *tell* the player can
  read and react to. The industry-standard slam telegraph is a ground ring that
  **grows and ramps yellow → orange → red** as the strike approaches, so the
  player reads both *where* (the zone) and *when* (the color/opacity timing).
- **Phases, not a single HP bar.** 2–3 phases is the sweet spot: enough escalation
  to feel like a journey, not so many that it drags. Each phase should change the
  boss's *behaviour* (faster wind-ups, bigger/again slams), not just its numbers,
  and the transition should be **announced** (a flash / flinch) so the player
  feels they earned it.
- **Fairness contract.** Faster attacks must still keep a *minimum* readable
  wind-up; every attack needs a recovery window the player can punish; punishing
  greed is fine, but the player must always have an *out* (dodge, break LoS, kite
  to a pillar).
- **Co-op scaling.** With a team, a boss should gain **HP** (so it doesn't melt)
  and ideally spread **aggro** so it isn't permanently glued to one player. Adds
  ("minions") give a team target-priority decisions and stop a pure tank-and-spank.

---

## 2. How Voxel Realms implements it

All of this rides on `SceneDoc.map` (a `MapSpec`), so an arena flows through solo
localStorage saves *and* multiplayer snapshots for free (see
`.agents/memory/voxel-arena-maps.md`).

### Space, grid & cover — `MapSpec` + `genArena` (`voxelEngine.ts`)
- The bounded box (bedrock floor + stone/ore lining + perimeter walls) is built by
  `genArena`. Two new overrides theme it: **`floorBlock`** (interior surface cap,
  e.g. `stone`) and **`wallBlock`** (perimeter + pillars, e.g. `brickGrey`).
- **`pillars: {x,z,r,height}[]`** are the cover grid. Each is a square column of
  half-extent `r` rising `height` blocks above the floor. `genArena` stamps them
  into the column data and records their footprints in `arenaPillars`;
  `tryMineBlock` treats those cells (like the walls + bedrock) as **unbreakable**,
  so cover can't be dug away mid-fight.

### Combatants — `spawnArenaCombatants` (`voxelEngine.ts`)
- **`boss: {x,z,name,scale?}`** and **`minions: {x,z,scale?}[]`** declare the
  fighters. Critically, they are spawned through the **proven animated-humanoid
  path** (`box_hero` + `CharacterAnimator` + `foeAnim` + `patrols`), *not*
  `spawnAuthoredNpc` — the authored-NPC path never wires `foeAnim`, so authored
  humanoids don't animate their attacks. Pushing into `patrols` lets `buildFoes()`
  convert them into staged combat foes with real idle/attack/death clips when Play
  mode starts. The boss uses the `magic` attack style + boss tint; adds use
  `sword`.
- `populateModels` still early-returns for arenas (no procedural scatter), but now
  calls `spawnArenaCombatants` first so the only combatants are the authored boss +
  adds.

### Telegraph — `showBossRing` (`voxelEngine.ts`)
- The ground-slam ring now **ramps color yellow → red** (`setRGB(1, 1-p*0.85,
  0.08)`) as well as growing + brightening with the wind-up progress, so the slam's
  timing is readable, not just its footprint.

### Phases — `damageFoe` + the foe state machine (`voxelEngine.ts`)
The boss has **three** escalating stages (was two):
- **Stage 1 (100–50% HP):** baseline. Telegraphed melee, no AOE.
- **Stage 2 (≤50% HP):** enrage — unleashes the telegraphed ground-slam AOE,
  wind-ups shorten to ×0.7, recovery/cooldown tighten. Entry flashes + flinches.
- **Stage 3 (≤25% HP):** final enrage — wind-ups ×0.5 (still readable, never
  instant), shortest recovery/cooldown, and a slightly larger slam radius. Entry
  flashes + flinches again so the player feels the threshold.

The stage value is surfaced to the HUD via `onCombat` (`CombatBossInfo.stage`).

---

## 3. Tuning levers (per arena, in `mapTemplates.ts`)

| Lever | Field | Effect |
| --- | --- | --- |
| Arena size | `world.chunkIdx` | bigger index = larger square (more kiting room) |
| Floor / wall look | `map.floorBlock` / `map.wallBlock` | theming + contrast |
| Cover | `map.pillars[]` | count / spacing / height of columns |
| Boss | `map.boss` | position, name (HUD), scale (presence) |
| Adds | `map.minions[]` | target-priority pressure for teams |
| Water element | `map.water` | hazard / movement option off the main lanes |
| Mood | `world.tod` | time-of-day lighting (18 = dramatic dusk) |

## 4. Recommended next steps (not yet wired)

- **Co-op HP/aggro scaling.** The engine has no live peer-count input at foe-build
  time today, so boss HP is fixed (`makeFoe`). When a peer-count signal is
  available, scale boss `maxHp` (e.g. ×(1 + 0.5·(players−1))) and round-robin
  aggro target selection in the foe AI. Until then, balance is tuned for solo /
  small groups and the three-stage escalation carries the difficulty.
- **Per-arena boss stats.** `map.boss` could carry optional `hp`/`dmg` overrides
  once `makeFoe` reads them, for distinct bosses without code changes.
