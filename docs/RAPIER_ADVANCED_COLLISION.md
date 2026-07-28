# Rapier advanced collision detection — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection_js

Also: [colliders](./RAPIER_COLLIDERS.md) · [scene queries](./RAPIER_SCENE_QUERIES.md) · [rigid-bodies](./RAPIER_RIGID_BODIES.md) (CCD) · [world physics](./RAPIER_WORLD_PHYSICS.md)

## Code

| Piece | Path |
|-------|------|
| Presets / hooks factories | `artifacts/voxelcraft/src/lib/physics/advancedCollisionPresets.ts` |
| World API | `WorldPhysics` — EventQueue, listeners, contact/intersection graphs, hooks |

## Pipeline

```
broad-phase → narrow-phase → constraint solver → EventQueue drain
   pairs        contacts /        forces           collision + force events
                intersections
```

## Collision & contact force events

```ts
const eventQueue = new RAPIER.EventQueue(true); // autoDrain recommended
world.step(eventQueue);

eventQueue.drainCollisionEvents((handle1, handle2, started) => {
  // started true = enter, false = exit
});

eventQueue.drainContactForceEvents((event) => {
  const h1 = event.collider1();
  const h2 = event.collider2();
  const mag = event.totalForceMagnitude(); // sum of magnitudes (not |sum|)
});
```

### Hard requirements

| Event | Enable on ≥1 collider |
|-------|------------------------|
| Collision enter/exit | `ActiveEvents.COLLISION_EVENTS` |
| Contact force | `ActiveEvents.CONTACT_FORCE_EVENTS` |

- Collision events fire on **intersecting ↔ not**, not on contact-count changes.  
- Force events only if sum of contact force magnitudes ≥ `setContactForceEventThreshold` (default 0).  
- **Always** `EventQueue(true)` autoDrain; call `free()` on dispose.

## Contact graph vs intersection graph

| Graph | Pair type | API |
|-------|-----------|-----|
| **Contact** | Two **non-sensor** solids | `contactPairsWith`, `contactPair` |
| **Intersection** | **≥1 sensor** | `intersectionPairsWith`, `intersectionPair` |

Two solids never use the intersection graph. Sensors never generate contact forces (only intersection events).

### Contact manifolds

1. One pair may have **multiple manifolds** (trimesh/compound pieces).  
2. Convex–convex → typically one manifold.  
3. **Geometric contacts** = local-space narrow-phase.  
4. **Solver contacts** = world-space subset used for forces.

```ts
world.contactPairsWith(col, (other) => { /* … */ });
world.contactPair(a, b, (manifold, flipped) => { /* points / normals */ });

world.intersectionPairsWith(sensor, (other) => { /* … */ });
const hit = world.intersectionPair(sensor, other); // boolean
```

## Physics hooks

When groups are not enough:

| Hook | ActiveHooks bit | Return |
|------|-----------------|--------|
| `filterContactPair` | `FILTER_CONTACT_PAIRS` | `null` skip pair; `SolverFlags.COMPUTE_IMPULSE` compute forces |
| `filterIntersectionPair` | `FILTER_INTERSECTION_PAIRS` | `true` / `false` |

```ts
world.step(eventQueue, {
  filterContactPair(c1, c2, b1, b2) {
    if (sameTeam(b1, b2)) return null;
    return RAPIER.SolverFlags.COMPUTE_IMPULSE;
  },
  filterIntersectionPair(c1, c2, b1, b2) {
    return !sameTeam(b1, b2);
  },
});
```

≥1 collider in the pair needs the matching `ActiveHooks` flag.

## CCD

Fast movers: enable CCD on the **rigid-body** (see [RAPIER_RIGID_BODIES.md](./RAPIER_RIGID_BODIES.md) `dynamic_projectile`). Prevents tunneling through thin walls.

## Fleet event presets

| Role | Events | Threshold | Use |
|------|--------|-----------|-----|
| `sensor_enter_exit` | COLLISION | — | Loot / water / harvest |
| `projectile_impact` | COLLISION + FORCE | 5 | Hits + heavy VFX |
| `hard_impact_sfx` | FORCE | 50 | Landings / thuds |
| `breakable_prop` | COLLISION + FORCE | 80 | Pinata break |
| `contact_filter_no_player_vs_player` | hooks | — | Soft PvP filter |
| `intersection_filter_team` | COLLISION + hooks | — | Team sensors |

## WorldPhysics sketch

```ts
const phys = await WorldPhysics.create();

// Sensors already set COLLISION_EVENTS via colliderPresets
phys.onCollision((e) => {
  if (e.started) enterZone(e.handle1, e.handle2);
  else leaveZone(e.handle1, e.handle2);
});

// Breakable crate
phys.enableContactForceEvents(crateCollider, 80);
phys.onContactForce((e) => {
  if (e.totalForceMagnitude >= 80) breakCrate(e.handle1, e.handle2);
});

// Optional custom filter
phys.setPhysicsHooks(
  createBodyPairSkipContactHooks((b1, b2) => isPlayer(b1) && isPlayer(b2)),
);
phys.enableContactPairFilter(playerCollider);

// Graphs (after steps)
phys.forEachContactPair(col, (other) => { /* solid contacts */ });
phys.forEachIntersectionPair(sensor, (other) => { /* sensor hits */ });
```

`update(dt)` steps with `EventQueue` when listeners or hooks are active.

## Checklist

See `ADVANCED_COLLISION_RULES` in `advancedCollisionPresets.ts`.
