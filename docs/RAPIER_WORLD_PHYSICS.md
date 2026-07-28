# Rapier world physics — Mine-Loader + fleet 3D

## Goal

Every 3D world we deploy (Mine-Loader worlds, Island3D zones, warcamp arena, Danger Room) has:

1. **Rapier world physics** (one sim per client engine)
2. **Helpers** — wireframe colliders for editor / debug (not forced on in production)
3. **SI meters** — gravity ~−30, 60 Hz step

## Mine-Loader (voxelcraft)

| Piece | Path |
|-------|------|
| WorldPhysics | `artifacts/voxelcraft/src/lib/physics/WorldPhysics.ts` |
| RapierHelper | `artifacts/voxelcraft/src/lib/physics/RapierHelper.ts` |
| Wired in | `voxelEngine.ts` — init, step, applyScene sync, dispose |

**Authored editor colliders** (SceneDoc `colliders[]`) are mirrored as **fixed Rapier cuboids**.

Voxel `solidAtCell` remains the primary play locomotion filter; Rapier is world SSOT for authored boxes, debug, and future dynamic bodies.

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
