---
name: Voxel site prep & modular building kit
description: Durable rules for structure placement (level pad, door-aware yaw, scatter suppression) shared by procedural villages and the editor, plus the kit-piece grid snap.
---

# Site preparation & building kit

**One pure planner, two consumers.** Site-prep planning (footprint, pad level, door-aware yaw, per-cell changes) lives in an engine/THREE-free module consumed by BOTH the procedural village placer and the editor's Prepare-site flow.
**Why:** duplicated placement logic drifts; the pure module is the only headlessly-testable place for this math.
**How to apply:** any new placement path (missions, creator content) must call the shared planner + existing engine apply helpers — never reimplement leveling.

**Rules that bit us / must hold:**
- **Procedural site prep mutates terrain data directly during generation — NOT via blockEdits.** Editor placement is the opposite: player-diff edits with a single undo entry.
  **Why:** blockEdits are the player's persistent diff; baking procedural terrain into them bloats saves and breaks regeneration determinism.
- **Footprint rect ↔ prop position inversion is centre-based.** Placed structures store the rect's TRUE centre (fractional for odd sizes, integer for even). Reconstruct with the centre-based inverse (`x0 = round(px - w/2)`) — flooring the position onto a cell first shifts even footprints by one cell and misaligns occupancy.
- **Clearing must cover the door approach corridor, not just the footprint** — the corridor is outside the building rect; clearing only the rect leaves trees blocking the door (caught in review).
- Scatter props/NPCs/animals skip site-occupied cells; authored structure footprints are claimed too so regeneration can't respawn vegetation inside placed buildings.
- Kit pieces snap in the editor to a 3-block module grid; their catalog target heights equal the real GLB bbox heights so normalization scale is exactly 1 (world-scale authoring). Kit GLBs are baked offline (scripts convention), never transformed at runtime.
- Prop-clearing in the world obeys the detach/zero-scale rules — never dispose (template-cache invariant).
