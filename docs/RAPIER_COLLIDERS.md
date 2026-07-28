# Rapier colliders — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/colliders

Also: [rigid-bodies](./RAPIER_RIGID_BODIES.md) · [joints](./RAPIER_JOINTS.md) · [scene queries](./RAPIER_SCENE_QUERIES.md) · [advanced collision](./RAPIER_ADVANCED_COLLISION.md) · [character controller](./RAPIER_CHARACTER_CONTROLLER.md) · [world physics](./RAPIER_WORLD_PHYSICS.md) · [common mistakes](https://rapier.rs/docs/user_guides/javascript/common_mistakes)

## Code

| Piece | Path |
|-------|------|
| Presets / groups / materials | `artifacts/voxelcraft/src/lib/physics/colliderPresets.ts` |
| Apply helper | `applyColliderMaterial(desc, role, rapierBits?)` |
| World API | `WorldPhysics` — fixed/dynamic/sensor helpers use presets |
| Rigid-body roles | `rigidBodyPresets.ts` (motion only) |

**Rule:** rigid-body = dynamics; **collider** = shape + friction/restitution/density/sensors/groups.

## Solid vs sensor

| Type | Contacts | Events | Fleet use |
|------|----------|--------|-----------|
| **Solid** (default) | Contact forces (no interpenetration) | Optional | Ground, props, player capsule |
| **Sensor** | None | Intersection start/stop | Loot zones, harvest, water, hitboxes |

```ts
RAPIER.ColliderDesc.ball(0.5).setSensor(true);
// or
collider.setSensor(true);
```

Sensors **do** contribute mass if density > 0. Fleet pure triggers use **density 0**.

## Shapes (3D)

| Shape | Factory | Prefer for |
|-------|---------|------------|
| Ball | `ball(r)` | Projectiles, round debris |
| Cuboid | `cuboid(hx,hy,hz)` | Crates, walls, editor boxes |
| Capsule | `capsule(halfH, r)` | **Characters / CCT** |
| Cylinder / cone | `cylinder` / `cone` | Columns, props |
| Convex hull | `convexHull(points)` | Approximate mesh props |
| Convex mesh | `convexMesh(v,i)` | Already-convex authored mesh |
| **Trimesh** | `trimesh(v,i)` | **Fixed** terrain/buildings only |
| Heightfield | `heightfield(nrow,ncol,h,scale)` | Large regular terrain |

### Hard shape rules

- **Do not** put trimesh/polyline on **dynamic** bodies (no interior → stuck).  
  Use **convex decomposition** / compound of convex shapes instead.
- Avoid long thin triangles on trimeshes.
- Round shapes (`roundCuboid`, …) add `borderRadius`; some are faster, round-cuboid is slower than plain cuboid.

## Mass properties

Collider mass is added to the parent rigid-body:

1. **`setDensity(d)`** (default 1.0) — auto mass + inertia from shape ✅ preferred  
2. **`setMass(m)`** — auto inertia from shape  
3. **`setMassProperties(...)`** — fully manual (only if you know real CoM/inertia)

Wrong angular inertia / CoM → odd spinning. Dynamic + density **0** → won't move under forces (common mistake).

## Position

- Free collider: `setTranslation` / `setRotation` in world space.  
- **Attached** to a rigid-body: pose is **relative**.  
  - Create-time translation becomes offset vs parent.  
  - After create: `setTranslationWrtParent` — raw `setTranslation` has **no lasting effect**.

## Friction & restitution

| | 0 | 1 |
|--|---|---|
| Friction | Ice slide | Strong grip (≥1 allowed) |
| Restitution | No bounce | Fully elastic ideal |

**Combine rules** (`CoefficientCombineRule`): Average (default), Min, Multiply, Max.  
When colliders disagree, precedence: **Max > Multiply > Min > Average**.

## Collision groups & solver groups

Packed `u32`: **high 16 = membership**, **low 16 = filter**.

```ts
import { packCollisionGroups, COLLISION_MEMBER, FILTER_SOLIDS } from "./colliderPresets";

const groups = packCollisionGroups(
  COLLISION_MEMBER.PLAYER,
  FILTER_SOLIDS & ~COLLISION_MEMBER.PLAYER,
);
desc.setCollisionGroups(groups);
```

| Mask | When computed | Use |
|------|---------------|-----|
| `collision_groups` | After broad-phase (narrow-phase) | Skip contacts **and** events |
| `solver_groups` | After contacts | Keep contacts/events, skip **forces** |

Prefer **collision_groups** for gameplay filters (cheaper).

### Fleet membership bits

| Bit | Name | Typical |
|-----|------|---------|
| 0 | `STATIC` | Ground, walls, trimesh |
| 1 | `PLAYER` | CCT capsule |
| 2 | `PROP` | Crates, debris |
| 3 | `PROJECTILE` | Cannonballs |
| 4 | `SENSOR` | Triggers |
| 5 | `NPC` | Enemies |
| 6 | `VEHICLE` | Ships, elevators |
| 7 | `HITBOX` | Damage sensors |

Interaction requires mutual membership ∩ filter (both directions).

**Sensors:** the *other* collider’s filter must include `SENSOR` (or `HITBOX`), or the mutual check fails and you get no events. Fleet `player_capsule` / props include `SENSOR` in **collision** filter; **solver** filter stays solids-only so sensors never produce contact forces.

## Active collision types

By default, **non-dynamic pairs** (e.g. kinematic↔fixed) do **not** compute collisions. Enable when needed:

```ts
desc.setActiveCollisionTypes(
  RAPIER.ActiveCollisionTypes.DEFAULT |
  RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED,
);
```

Fleet presets with `kinematicFixedContacts: true`: `player_capsule`, `platform`, sensors/hitboxes.

## Active events

No events by default. Enable on **at least one** collider of the pair:

```ts
desc.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
```

Required for sensor enter/exit and projectile hit hooks.

## Fleet material presets (`COLLIDER_PRESETS`)

| Role | Sensor | Density | Friction | Events | Notes |
|------|--------|---------|----------|--------|-------|
| `ground` | no | 0 | 0.8 | no | Static floors |
| `wall` | no | 0 | 0.75 | no | Buildings |
| `wood_prop` | no | 1.2 | 0.55 | no | Crates |
| `stone_prop` | no | 2.4 | 0.7 | no | Ore chunks |
| `metal_projectile` | no | 2.5 | 0.2 | **yes** | + CCD on RB |
| `player_capsule` | no | 1 | **0** | no | CCT |
| `platform` | no | 1 | 0.9 | no | Elevators |
| `ice` | no | 0 | 0.05 | no | Slip pads |
| `bouncy` | no | 0 | 0.4 | no | Restitution 0.9 |
| `sensor_trigger` | **yes** | 0 | 0 | **yes** | Zones |
| `hitbox_sensor` | **yes** | 0 | 0 | **yes** | Damage |

## WorldPhysics API sketch

```ts
const phys = await WorldPhysics.create({ gravity: -30 });

// Fixed pad with ground material + groups
phys.addFixedCuboid(half, pos, "ground");

// Dynamic crate ball
phys.addDynamicBall(0.3, pos, vel, "dynamic_prop"); // wood_prop material

// Sensor harvest volume (no contact forces)
phys.addSensorCuboid(half, pos, "sensor_trigger");

// Player — CCT capsule uses player_capsule material
phys.createPlayerController(feet);
```

## Checklist

See `COLLIDER_RULES` in `colliderPresets.ts`.
