# Rapier Character Controller — fleet best practices

**Official docs (source of truth):**

| Topic | URL |
|-------|-----|
| Rigid-bodies | https://rapier.rs/docs/user_guides/javascript/rigid_bodies |
| Character controller | https://rapier.rs/docs/user_guides/javascript/character_controller |
| Common mistakes | https://rapier.rs/docs/user_guides/javascript/common_mistakes |
| Determinism | https://rapier.rs/docs/user_guides/javascript/determinism |
| Fleet rigid-body map | [RAPIER_RIGID_BODIES.md](./RAPIER_RIGID_BODIES.md) |

## What we ship

| Package | Path |
|---------|------|
| Config + SI presets | `artifacts/voxelcraft/src/lib/physics/characterControllerConfig.ts` |
| CCT wrapper | `…/RapierCharacterController.ts` |
| World API | `WorldPhysics.createPlayerController` / `movePlayer` |
| Island3D | `GrudgeBuilder/…/PhysicsWorld.addCharacterCapsule` (aligned) |

## Setup (from Rapier guide)

```ts
const phys = await WorldPhysics.create({ gravity: -30 });
const player = phys.createPlayerController(new THREE.Vector3(x, feetY, z));

// each frame: fixed-step world, then CCT
phys.update(dt);
const wish = { x: inputX, z: inputZ }; // camera-relative horizontal
const result = phys.movePlayer(player.id, wish, { sprint, jump });
// result.feet → mesh / camera feet
```

**Position-based kinematic** path:

1. `computeColliderMovement(collider, desiredTranslation)`
2. `computedMovement()` → corrected delta
3. `setNextKinematicTranslation(current + corrected)`

Do **not** apply forces/impulses to the player body (kinematic ignores them).

## Character controller features we enable

| Feature | Value | Why |
|---------|-------|-----|
| offset | 0.01 m | Gap for stability (bump if sticky) |
| up | +Y | Three.js SI |
| max slope climb | 45° | Stop on walls |
| min slope slide | 30° | No slide on gentle floors |
| autostep | 0.5 × 0.2, dyn on | Stairs / curbs |
| snap-to-ground | 0.5 m | Downhill / stairs |
| impulses to dynamics | true | Push crates |
| shape | capsule | Cheapest + stable |

Gravity is added into the **desired** movement vector each step (caller-owned vertical vel).

## Common mistakes — how we avoid them

| Mistake | Avoidance |
|---------|-----------|
| Everything in **slow-mo** (pixels as meters) | SI only: human capsule ~0.3 r × 0.55 half (~1.8 m) |
| Dynamic RB **no gravity** | Gravity vector non-zero; dynamics need **density/mass** |
| Force does nothing | Target is dynamic + density > 0; force magnitude sane |
| Trimesh dynamic no mass | Trimesh mass not auto — set mass if used as dynamic |
| Character falls with physics forces | Character is **kinematic** — we inject gravity in desired move |
| Variable frame dt as physics dt | Fixed **1/60** accumulator |
| Sticky character | Increase CCT offset slightly; zero capsule friction |

## Determinism

Rapier JS/WASM is **cross-platform deterministic** if:

1. Same Rapier version  
2. Same initial conditions  
3. Rigid bodies / colliders / joints created in the **same order**  
4. Init values from deterministic ops — **not** `Math.sin` / `Math.cos` for seeds (not cross-platform deterministic)

We use:

- Fixed `PHYSICS_FIXED_DT = 1/60`
- Ordered `createPlayerController` map
- Constant SI presets (no transcendental seeds)

Snapshot tip: `world.createSnapshot()` + hash after N steps is equal across machines when the above holds.

## SI scale (anti slow-mo)

| Domain | Unit |
|--------|------|
| Position | meters |
| Time | seconds |
| Gravity | ≈ −30 m/s² (play) or −9.81 (sim) |
| Player height | ≈ 1.8 m |
| Block | 1 m (voxel) |

Never: sprite 100px → `cuboid(50,50)` in physics without a scale factor.

## Voxel play note

Default Mine-Loader locomotion still uses `solidAtCell` for classic voxel feel.  
Use `WorldPhysics.createPlayerController` when the world has **authored Rapier colliders** (editor boxes, GLB hulls) and you want CCT stairs/slopes.

```ts
engine.getWorldPhysics()?.createPlayerController(feet);
// optional dual-drive: CCT for horizontal against authored, voxel for dig/place
```

## Checklist (`RAPIER_CCT_CHECKLIST`)

Exported from `characterControllerConfig.ts` — run through on every new 3D controller.

## See also

- `docs/RAPIER_WORLD_PHYSICS.md`  
- skill `threejs-helpers-physics-terrain`
