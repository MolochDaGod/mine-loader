# Rapier joint constraints — impulse vs multibody

**Official:** https://rapier.rs/docs/user_guides/javascript/joint_constraints  
**Joint kinds / motors:** [RAPIER_JOINTS.md](./RAPIER_JOINTS.md) · https://rapier.rs/docs/user_guides/javascript/joints

Also: [rigid-bodies](./RAPIER_RIGID_BODIES.md) · [colliders](./RAPIER_COLLIDERS.md) · [world physics](./RAPIER_WORLD_PHYSICS.md)

## Code

| Piece | Path |
|-------|------|
| Approach table + decision | `jointPresets.ts` → `JOINT_APPROACH`, `selectJointApproach` |
| Assembly patterns | `ASSEMBLY_PATTERNS` (game / ragdoll / SCARA / necklace / mooring) |
| Loop-closing plan | `planLoopClosingChain(n)` |
| World API | `createJoint` (impulse), `createMultibodyJoint`, `createLoopClosingJoint`, `createJointChain` |

## Two ways to model joints

| | **Constraints-based (impulse)** | **Reduced-coordinates (multibody)** |
|--|----------------------------------|-------------------------------------|
| Rapier set | `ImpulseJointSet` | `MultibodyJointSet` |
| API | `world.createImpulseJoint` | `world.createMultibodyJoint` |
| How DOF work | Body still has 6 DOF; solver adds forces | Free DOF only in equations of motion |
| Joints violated? | **Yes**, if solver under-converges | **Never** |
| Topology | **Any graph** (loops OK) | **Tree only** |
| Add / remove | Fast | Slow |
| Joint forces | **Readable** (breakables) | Not computed explicitly |
| Large assemblies | Need more solver iterations | Stay stable |
| Large timesteps | Can explode | More forgiving |
| **Fleet default** | **Yes (games)** | Robotics / huge tree arms |

> Reduced-coordinates → **accuracy**. Constraints-based → **versatility**.

## Which approach should I use?

From the official guide + fleet policy:

| Situation | Strategy |
|-----------|----------|
| Video game: doors, wheels, small assemblies, frequent add/remove | **impulse** |
| Need breakable weld / force threshold | **impulse** |
| Graph (multiple mooring lines, nets) | **impulse** |
| Robotics / SCARA / control / IK (tree) | **multibody** |
| Very large tree that must not stretch | **multibody** |
| Closed loop (necklace, ring chain) | **hybrid** |

```ts
import { selectJointApproach, ASSEMBLY_PATTERNS } from "./physics";

selectJointApproach({ topology: "tree", frequentAddRemove: true }); // "impulse"
selectJointApproach({ topology: "tree", robotics: true });          // "multibody"
selectJointApproach({ topology: "closed_loop" });                   // "hybrid"

ASSEMBLY_PATTERNS.robot_arm_tree.strategy; // "multibody"
ASSEMBLY_PATTERNS.necklace_loop.strategy;  // "hybrid"
```

## Topology: tree vs graph

**Tree (OK for multibody):** SCARA arm — base → shoulder → elbow → prismatic wrist.  
No path that returns to the root without reusing an edge.

**Graph / closed loop (not pure multibody):** necklace of pearls, each linked to next and the last to the first.  
Multibody alone **cannot** represent that cycle.

## Combining both (loop-closing)

Official recipe for a closed loop of N bodies:

1. Build a **spanning tree** with **multibody** joints → `N − 1` edges.  
2. Add one **impulse** joint on the remaining edge → **loop-closing constraint**.

Necklace of 5 pearls + 5 ball joints:

- Multibody: 0–1, 1–2, 2–3, 3–4  
- Impulse loop-closer: 4–0  

```ts
import { planLoopClosingChain } from "./physics";

planLoopClosingChain(5);
// treeEdges: 4× multibody, loopClosingEdge: { i: 4, j: 0, approach: "impulse" }

// Or one-shot on WorldPhysics:
phys.createJointChain(pearlBodies, "ragdoll_ball", {
  approach: "multibody",
  closeLoop: true, // adds createLoopClosingJoint on last→first
});
```

`createLoopClosingJoint` is the same as `createJoint` (impulse) — the name marks intent for review.

## Fleet assembly patterns

| Pattern | Topology | Strategy | Examples |
|---------|----------|----------|----------|
| `game_small` | tree | impulse | Door, wheel, fan, weld |
| `ragdoll_tree` | tree | impulse | Humanoid limbs |
| `robot_arm_tree` | tree | multibody | Crane, forge arm |
| `necklace_loop` | closed_loop | hybrid | Ring chain, necklace |
| `mooring_graph` | graph | impulse | Multi-line mooring, net |

## WorldPhysics sketch

```ts
// Game door — impulse
phys.createJoint("hinge_door", frame, door, { axis: { x: 0, y: 1, z: 0 } });

// Robot arm tree — multibody
phys.createMultibodyJoint("hinge_motor", base, link1, { axis: AXIS_Y });
phys.createMultibodyJoint("hinge_motor", link1, link2, { axis: AXIS_Y });
phys.createMultibodyJoint("slide_motor", link2, wrist, { axis: AXIS_X });

// Necklace hybrid
phys.createJointChain(pearls, "ragdoll_ball", {
  approach: "multibody",
  closeLoop: true,
});

// Policy only
phys.recommendJointStrategy({ topology: "closed_loop" }); // "hybrid"
```

## Checklist

- `JOINT_CONSTRAINT_RULES` in `jointPresets.ts`  
- Joint kinds / motors: `JOINT_RULES` + [RAPIER_JOINTS.md](./RAPIER_JOINTS.md)
