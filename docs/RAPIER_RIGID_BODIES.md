# Rapier rigid-bodies — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/rigid_bodies

Also: [colliders](./RAPIER_COLLIDERS.md) · [joints](./RAPIER_JOINTS.md) · [character controller](./RAPIER_CHARACTER_CONTROLLER.md) · [common mistakes](https://rapier.rs/docs/user_guides/javascript/common_mistakes) · [determinism](https://rapier.rs/docs/user_guides/javascript/determinism)

## Code

| Piece | Path |
|-------|------|
| Presets / roles | `artifacts/voxelcraft/src/lib/physics/rigidBodyPresets.ts` |
| World API | `WorldPhysics` — fixed cuboid, dynamic ball (+CCD), kinematic platform, impulse |
| Island3D | `PhysicsWorld` — fixed / dynamic / kinematic GLB + CCT capsule |

## Four types (use the right one)

| Type | Rapier | Forces / gravity | Fleet |
|------|--------|------------------|--------|
| **Fixed** | `RigidBodyDesc.fixed()` | No (infinite mass) | Ground, walls, authored colliders, island statics |
| **Dynamic** | `.dynamic()` | Yes | Crates, barrels, debris, optional RB projectiles |
| **Kinematic position** | `.kinematicPositionBased()` | No — user sets next pose | **Player (CCT)**, elevators, docks |
| **Kinematic velocity** | `.kinematicVelocityBased()` | No — user sets velocity | Constant-speed platforms |

Rigid-body = **dynamics only**. Attach **colliders** for shape + contacts. A body with no collider never collides.

## Position rules (do not teleport dynamics)

| Body | Correct move |
|------|----------------|
| Dynamic | `setLinvel` / `addForce` / `applyImpulse` (wake `true`) |
| Kinematic position | **`setNextKinematicTranslation`** / `setNextKinematicRotation` |
| Kinematic velocity | **`setLinvel`** — engine integrates pose |
| Fixed | Don't move (or rebuild) |

Raw `setTranslation` on a moving body = **teleport** → odd contacts. Prefer the APIs above.

## Mass & gravity (common mistakes)

- Dynamic with **density 0** / no mass → **won't fall or take forces**.
- Zero mass is treated as **infinite** mass.
- Trimesh colliders: mass **not** auto-computed — set mass/inertia if dynamic + trimesh-only.
- Gravity: `World.gravity`; scale per body with `setGravityScale` (0 = no gravity).
- Fixed / kinematic **ignore** gravity forces.

## Forces vs impulses

| | Affects | Equation |
|--|---------|----------|
| Force | Acceleration | a = F/m (persistent until reset) |
| Impulse | Velocity | Δv = i/m (instant) |

Always pass **`wakeUp = true`** for player/world actions so sleeping bodies respond.

## Fleet presets (`RIGID_BODY_PRESETS`)

| Role | Type | Density | CCD | Notes |
|------|------|---------|-----|--------|
| `fixed_static` | fixed | — | off | Ground / buildings |
| `dynamic_prop` | dynamic | 1.2 | off | Crates |
| `dynamic_projectile` | dynamic | 2.5 | **on** | Fast balls (anti-tunnel) |
| `kinematic_player` | pos kinematic | 1 | off | CCT; friction 0 |
| `kinematic_platform` | pos kinematic | 1 | off | Elevators |
| `kinematic_velocity` | vel kinematic | 1 | off | Conveyors |

## CCD

Enable only on **fast dynamics** (`dynamic_projectile`). Useless on fixed/slow bodies; costs CPU.

## Sleeping

Idle dynamics **sleep**. Wake with `wakeUp()` or method flags. Custom constant gravity: `addForce(f, false)` can allow sleep at equilibrium.

## Dominance (optional)

Groups `[-127, 127]`. Higher dominance acts as infinite mass in contacts (e.g. player that can't be pushed). Non-dynamic always wins over dynamic.

## Determinism

Same body create **order**, same params, fixed 1/60 step, same Rapier version → cross-platform deterministic snapshots.

## API sketch

```ts
const phys = await WorldPhysics.create({ gravity: -30 });

// Fixed pad
phys.addFixedCuboid(new THREE.Vector3(2, 0.25, 2), pos);

// Dynamic crate-like ball
phys.addDynamicBall(0.3, pos, vel, "dynamic_prop");

// Fast CCD ball
phys.addDynamicBall(0.15, muzzle, dir, "dynamic_projectile");

// Elevator — each fixed step:
const { rigidBody } = phys.addKinematicPlatform(half, start);
phys.setPlatformNextTranslation(rigidBody, nextPos);

// Player — see RAPIER_CHARACTER_CONTROLLER.md
phys.createPlayerController(feet);
```

## Checklist

See `RIGID_BODY_RULES` in `rigidBodyPresets.ts`.
