---
name: Voxel instanced scatter props
description: Rules for the InstancedMesh batching path for bulk static scatter props in voxelEngine.
---

# Instanced scatter props (voxelEngine)

Bulk *static* scatter props (palms + several rocks) are batched into one `InstancedMesh`
per template submesh instead of being cloned per instance. Animated entities
(critters/humanoids/foes on the box_hero rig) and movable props (rowboat/chest/dungeon_chest)
are NOT instanceable and stay on the clone path.

**Rule: instanced batches must set `frustumCulled = false`.**
**Why:** the batch's bounding sphere is derived from the single source submesh centered at
origin, so THREE's per-object frustum cull would wrongly hide the entire spread of instances
the moment the origin leaves the frustum. Each batch is a single draw call, so skipping
frustum culling is cheap and correct here. They are also intentionally exempt from the
distance `cullDistant` pass (that only toggles `entityGroup`/`propGroup` child `.visible`).

**Rule: per-instance matrix must reproduce the clone path exactly.**
The clone path was "instantiate (model at template.offset/scale) then overwrite holder yaw
with the spawn yaw". The instanced path reproduces this with a neutral reference holder
(`rotation = 0`, `updateWorldMatrix`) to harvest shared geometry/material + each submesh's
local matrix, then composes `T(pos) * R(spawnYaw) * S(scale) * jitter * localSubmesh` into
`setMatrixAt`. Reset the ref rotation to 0 or the spawn yaw gets double-applied.

**Rule: world-gen rng() must be fully consumed before any instancing-only rng() use.**
Per-instance color variation (`setColorAt`) consumes `rng()` — do it AFTER all placement so
it can't shift deterministic world-gen positions.

**Cleanup:** instanced batches share cached template geometry/material (never dispose those).
`clearWorldModels()` disposes only the instance buffers via `InstancedMesh.dispose()` then
clears the group — shared templates stay intact.

**Test note:** the dev-only stats overlay reads `renderer.info.render` every frame, so the
headless test `FakeRenderer` mock must expose `info = { render: { calls, triangles } }` or the
animate loop throws every frame in jsdom.
