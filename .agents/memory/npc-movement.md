---
name: NPC / critter movement on terrain
description: How wandering enemies and animals follow the voxel terrain without clipping.
---

# Moving things must follow the terrain surface

Anything that moves itself across the procedural world (enemy patrols,
wildlife critters) must, every frame it moves, snap its Y to
`surfaceY(round(x), round(z)) + 1` AND gate the step through `canWalkTo()`.

**Why:** the original enemy "patrol" was a rigid `cos/sin` circle with a frozen
`baseY` captured at spawn. On any non-flat terrain that means the enemy visibly
walks in a perfect circle and clips straight through hills — exactly the
"walking in circles / meshing through terrain" bug. Critters already terrain-
followed but could still teleport up cliff faces.

**How to apply:**
- `canWalkTo(fromX,fromZ,toX,toZ)` rejects a step that leaves the map, lands on
  a cell whose surface is `<= waterLevel` (don't wade into the sea), or whose
  surface height differs from the current cell by more than 1 voxel (a cliff).
  `waterLevel` is captured from `result.WATER` at `generate()` time.
- When a step is blocked, turn (`dir += ~90–135°`) instead of moving — this is
  the lightweight "pathfinding": creatures veer around cliffs/shorelines rather
  than needing a real navmesh/A*.
- There is no skeletal walk for the FBX enemies, so all of this is transform-
  only (position + rotation.y). The GLB critters additionally cross-fade
  Walk/Idle clips.
- Editor-authored NPCs with `behavior:"patrol"` are deliberately left on a
  configured circle at their authored Y — that path is set by the scene author,
  so do NOT terrain-snap it.
