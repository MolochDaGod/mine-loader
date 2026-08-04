# Rapier world physics — Mine-Loader + fleet 3D

## Goal

Every 3D world we deploy (Mine-Loader worlds, Island3D zones, warcamp arena, Danger Room) has:

1. **Rapier world physics** (one sim per client engine)
2. **Helpers** — wireframe colliders for editor / debug (not forced on in production)
3. **SI meters** — gravity ~−30, 60 Hz step
4. **Character controller** — Rapier CCT when using kinematic capsules (see [RAPIER_CHARACTER_CONTROLLER.md](./RAPIER_CHARACTER_CONTROLLER.md))

**Official Rapier guides we follow:**

- [Rigid-bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies) — fixed / dynamic / kinematic types ([fleet map](./RAPIER_RIGID_BODIES.md))
- [Colliders](https://rapier.rs/docs/user_guides/javascript/colliders) — shapes, sensors, density, groups ([fleet map](./RAPIER_COLLIDERS.md))
- [Joints](https://rapier.rs/docs/user_guides/javascript/joints) — fixed / spherical / revolute / prismatic / motors ([fleet map](./RAPIER_JOINTS.md))
- [Joint constraints](https://rapier.rs/docs/user_guides/javascript/joint_constraints) — impulse vs multibody / loop-closing ([fleet map](./RAPIER_JOINT_CONSTRAINTS.md))
- [Scene queries](https://rapier.rs/docs/user_guides/javascript/scene_queries) — rays, shape casts, points, filters ([fleet map](./RAPIER_SCENE_QUERIES.md))
- [Advanced collision](https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection_js) — events, graphs, hooks ([fleet map](./RAPIER_ADVANCED_COLLISION.md))
- [Serialization](https://rapier.rs/docs/user_guides/javascript/serialization) — takeSnapshot / restoreSnapshot ([fleet map](./RAPIER_SERIALIZATION.md))
- [Character controller](https://rapier.rs/docs/user_guides/javascript/character_controller)
- [Common mistakes](https://rapier.rs/docs/user_guides/javascript/common_mistakes) (SI units, mass/density, no pixel physics)
- [Determinism](https://rapier.rs/docs/user_guides/javascript/determinism) (fixed step, same create order, no Math.sin seeds)

## Mine-Loader (voxelcraft)

| Piece | Path |
|-------|------|
| WorldPhysics | `artifacts/voxelcraft/src/lib/physics/WorldPhysics.ts` |
| CCT config | `…/characterControllerConfig.ts` |
| CCT wrapper | `…/RapierCharacterController.ts` |
| Rigid-body presets | `…/rigidBodyPresets.ts` |
| Collider presets | `…/colliderPresets.ts` (sensors, groups, materials) |
| Joint presets | `…/jointPresets.ts` (hinges, slides, ragdoll, rope) |
| Scene query presets | `…/sceneQueryPresets.ts` (rays, filters, AoE) |
| Advanced collision | `…/advancedCollisionPresets.ts` (events, hooks, graphs) |
| Serialization | `…/serializationPresets.ts` (snapshot envelope, ring buffer) |
| RapierHelper | `artifacts/voxelcraft/src/lib/physics/RapierHelper.ts` |
| Wired in | `voxelEngine.ts` — init, step, applyScene sync, dispose |

**Authored editor colliders** (SceneDoc `colliders[]`) are mirrored as **fixed Rapier cuboids**.

**Voxel surface heightfield:** after `genWorld`, `heights[iz*CHUNK+ix]` is uploaded as a Rapier heightfield (same pattern as [three.js physics_rapier_terrain](https://threejs.org/examples/#physics_rapier_terrain) → `addHeightfield`). API: `WorldPhysics.setVoxelSurfaceHeightfield(chunk, heights)` / `setTerrainHeightfield({ nrows, ncols, heights, scale, origin })`. Flat `groundY: 0` is off when the heightfield owns the ground.

**Mesh wrap (buildings / harvest / NPC / boss / player):** after spawn, `WorldPhysics.wrapObject(id, object3D, role)` builds colliders from world AABB (or capsule / optional trimesh) — same “visual → physics shape” idea as the terrain demo. Helpers: `meshColliderWrap.ts` (`measureWorldAabb`, `looksLikeBuilding`). Roles:

| Role | Default shape | Material |
|------|---------------|----------|
| building | cuboid (trimesh optional) | wall |
| prop | cuboid | wood_prop |
| harvestable | sensor cuboid | sensor_trigger |
| npc / boss | kinematic capsule | wall / NPC |
| player | kinematic capsule | player_capsule |

`voxelEngine.syncMeshWrappedColliders()` runs after populate + enterPlay + harvest seed. Includes:

- Capsules on player / humanoids / patrols (kinematic follow each frame)
- Harvest sensors from `HarvestDef.collider` half-extents at instance pose
- Authored buildings/props + scene NPCs
- Cap **96** wraps per pass for frame budget

Debug: `?physicsDebug=1` (wires). API: `wrapObject`, `wrapAabb`, `followWrappedCapsule`.

**Player CCT:** `worldPhysics.createPlayerController(feet)` → `movePlayer(id, wishXZ, { jump, sprint })`.

Voxel `solidAtCell` remains the default play locomotion filter; enable CCT for authored-collider / heightfield platforming worlds.

### Toggle helpers

```
?physicsDebug=1
# or
localStorage.setItem('grudge_physics_debug','1')
```

Editor mode shows helper wires by default.  
API: `engine.setPhysicsDebug(true)` / `engine.getWorldPhysics()`.

### Install dep

```bash
# in mine-loader monorepo
pnpm --filter @workspace/voxelcraft add @dimforge/rapier3d-compat@^0.19.3
```

## GrudgeBuilder Island3D (client.grudge-studio.com)

| Piece | Path |
|-------|------|
| PhysicsWorld | `client/src/island3d/physics/PhysicsWorld.ts` |
| RapierHelper | `client/src/island3d/physics/RapierHelper.ts` |
| Wire | `Island3DEngine.ensurePhysicsWorld` + `setPhysicsDebug` |

Terrain: BVH feet sampler + Rapier trimesh/heightfield.

## warlord-genesis (R3F)

`<Physics debug={…}>` when `?physicsDebug=1` — heightfield arena + capsule hero.

## Fleet checklist (every new 3D deploy)

- [ ] `@dimforge/rapier3d-compat` or `@react-three/rapier` in package.json  
- [ ] Single physics world; fixed 1/60 step  
- [ ] Ground = heightfield **or** trimesh **or** authored cuboids — not a thin infinite plane alone for playable mesh islands  
- [ ] `RapierHelper` or R3F `debug` gated  
- [ ] Document in game README: how to open physics debug  

## See also

`@grudge-studio/engine` → `physics.ts` · skills: `threejs-helpers-physics-terrain`, `threejs-production-best-practices`
