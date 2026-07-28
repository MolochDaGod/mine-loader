# Rapier joints — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/joints  
**Constraints / impulse vs multibody:** [RAPIER_JOINT_CONSTRAINTS.md](./RAPIER_JOINT_CONSTRAINTS.md) · https://rapier.rs/docs/user_guides/javascript/joint_constraints

Also: [rigid-bodies](./RAPIER_RIGID_BODIES.md) · [colliders](./RAPIER_COLLIDERS.md) · [character controller](./RAPIER_CHARACTER_CONTROLLER.md) · [world physics](./RAPIER_WORLD_PHYSICS.md)

## Code

| Piece | Path |
|-------|------|
| Presets / DOF / motors | `artifacts/voxelcraft/src/lib/physics/jointPresets.ts` |
| Build helper | `buildJointData(RAPIER.JointData, role, opts)` |
| World API | `WorldPhysics.createJoint` / `removeJoint` / motor helpers |

## What a joint is

A joint **reduces relative DOF** between two rigid-bodies.  
Anchors (and axes) are in each body’s **local** space.

| Joint | Free DOF (3D) | Fleet use |
|-------|---------------|-----------|
| **Fixed** | None | Breakable weld only |
| **Spherical** | 3 rotations | Ragdoll, pendulums |
| **Revolute** | 1 rotation | Doors, wheels, fans |
| **Prismatic** | 1 translation | Drawers, pistons (+ limits) |
| **Spring** | Soft distance | Soft hang |
| **Rope** | Max distance | Mooring / chain |
| **Generic** | Custom mask | Cylindrical / planar / etc. |

## Impulse vs multibody (pick one)

Full decision table, assembly patterns, and necklace **loop-closing** → **[RAPIER_JOINT_CONSTRAINTS.md](./RAPIER_JOINT_CONSTRAINTS.md)**.

| | **Impulse** (`createImpulseJoint`) | **Multibody** (`createMultibodyJoint`) |
|--|------------------------------------|----------------------------------------|
| Model | Full coordinates + constraints | Reduced coordinates |
| Topology | Any graph (loops OK) | **Tree only** |
| Stability | Can stretch if under-solved | Joints never violated |
| Add/remove | Fast | Slow |
| Forces | Readable (breakables) | Not retrieved |
| **Fleet default** | **Yes (games)** | Robotics / huge arms |

Closed loops (necklace): multibody spanning-tree + **loop-closing impulse** joints (`createJointChain(..., { approach: "multibody", closeLoop: true })`).

## Fixed joint vs multi-collider

Official tip: attaching **multiple colliders to one rigid-body** is the same *effect* as fixed joints between separate bodies, but **much cheaper and more stable**.

Use **fixed joint** only when you need:

- Dynamic break (read joint force / remove joint), or  
- Temporary glue that is not a permanent compound.

## Motors (spherical / revolute / prismatic)

PD controller along free DOFs:

```ts
joint.configureMotorVelocity(targetVel, damping);
joint.configureMotorPosition(targetPos, stiffness, damping);
joint.configureMotor(targetPos, targetVel, stiffness, damping);
```

Fleet roles with motors: `hinge_motor` (fans), `slide_motor` (pistons).

## Prismatic limits

```ts
params.limitsEnabled = true;
params.limits = [min, max]; // meters; (anchor2 - anchor1) · axis1
```

## Fleet roles (`JOINT_PRESETS`)

| Role | Kind | Notes |
|------|------|--------|
| `weld_fixed` | fixed | Prefer multi-collider if permanent |
| `ragdoll_ball` | spherical | Limbs / hang |
| `hinge_door` | revolute | ±90° default limits optional |
| `hinge_wheel` | revolute | Free spin |
| `hinge_motor` | revolute + motor | Fans / winches |
| `slide_drawer` | prismatic + limits | 0…0.8 m |
| `slide_motor` | prismatic + motor | Pistons |
| `hang_spring` | spring | Soft hang |
| `tether_rope` | rope | Max length |

## WorldPhysics sketch

```ts
const { id, joint } = phys.createJoint("hinge_door", bodyFrame, bodyDoor, {
  anchor1: { x: 0.5, y: 0, z: 0 },
  anchor2: { x: -0.5, y: 0, z: 0 },
  axis: { x: 0, y: 1, z: 0 },
});

// Powered fan
const fan = phys.createJoint("hinge_motor", mast, blade, { axis: { x: 0, y: 0, z: 1 } });
phys.setJointMotorVelocity(fan.joint, 6, 0.4);

// Breakable weld
const weld = phys.createJoint("weld_fixed", a, b);
// later: phys.removeJoint(weld.id);

// Soft mooring
phys.createJoint("tether_rope", pier, boat, {
  anchor1: { x: 0, y: 1, z: 0 },
  anchor2: { x: 0, y: 0.5, z: 2 },
  ropeLength: 8,
});
```

## Checklist

See `JOINT_RULES` in `jointPresets.ts`.
