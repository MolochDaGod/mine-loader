---
name: Voxel world sites layer
description: Procedural surface sites (camps, dens, cave mouths, dungeon entrances, ocean) — ordering, carve semantics, and cavern-protection rules.
---

# World sites generation layer

Pure planner `worldSites.ts` (site picking + stamp planning) + engine application in `genWorld`; deterministic from world seed only (multiplayer-safe).

**Ordering matters (later mutations win):** caverns are carved first, then site stamps are applied to `colMap` via `removeCell`/`setCell` (last write wins), then villages/enemy zones plan around claimed `siteCells`. Any new deep-carving site kind MUST keep extra Manhattan distance from cavern anchors via `avoidUnderground` (cave mouths +14, dungeon entrances +22 beyond `minSep`) — otherwise stamps silently overwrite the guaranteed cavern rooms/shafts.

**Why:** an architect review caught cave-mouth/dungeon stamps intersecting carved caverns; avoidance-at-pick is cheaper and more deterministic than clip-at-carve.

**How to apply:**
- New site kinds that carve below the surface → add to the `avoidUnderground` gating in `pickWorldSites` with a margin = max horizontal reach of the stamp + cavern room radius (~7).
- Engine application loop skips `y <= WORLD_FLOOR` defensively — keep that guard.
- Within a stamp, order carves rooms → stairs → corridors so floor rebuilds don't clobber steps; tests mirror last-write-wins with a map-based harness and BFS walk-connectivity checks (`worldSites.test.ts`).
- Ocean shaping (`oceanHeight`) only lowers heights, never raises, and is gated on `CHUNK >= OCEAN_MIN_CHUNK` (128); village picking still requires `h > WATER+1` so villages can't land on the sea floor.
