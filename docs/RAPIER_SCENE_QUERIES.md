# Rapier scene queries — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/scene_queries

Also: [colliders](./RAPIER_COLLIDERS.md) · [advanced collision](./RAPIER_ADVANCED_COLLISION.md) · [character controller](./RAPIER_CHARACTER_CONTROLLER.md) · [rigid-bodies](./RAPIER_RIGID_BODIES.md) · [world physics](./RAPIER_WORLD_PHYSICS.md)

## Code

| Piece | Path |
|-------|------|
| Presets / filters / rules | `artifacts/voxelcraft/src/lib/physics/sceneQueryPresets.ts` |
| World API | `WorldPhysics` — castRay*, castShapeCuboid, projectPoint, intersections*, AABB |
| Groups | same packed masks as colliders (`packCollisionGroups`) |

Scene queries are **geometric** (all world colliders). They do not apply forces.

## Query kinds

| API | Result | Fleet use |
|-----|--------|-----------|
| `castRay` | First hit TOI | Bullets, ground, pick |
| `castRayAndGetNormal` | Hit + normal | Decals, slide |
| `intersectionsWithRay` | All hits (callback) | Pierce, multi-hit |
| `castShape` | Sweep shape | Dash / bumper / CCT probe |
| `projectPoint` | Closest point + `isInside` | Snap, containment |
| `intersectionsWithPoint` | Colliders containing point | Water / zone |
| `intersectionsWithShape` | Exact overlaps | AoE, harvest radius |
| `collidersWithAabbIntersectingAabb` | Broad-phase only | Cull before exact |

## Ray-casting details

```ts
const ray = new RAPIER.Ray(origin, dir);
const maxToi = 4;   // segment = origin → origin + dir * maxToi
const solid = true;

world.castRay(ray, maxToi, solid, flags?, groups?, excludeCol?, excludeRb?, predicate?);
world.castRayAndGetNormal(...);
world.intersectionsWithRay(ray, maxToi, solid, (hit) => true); // false = stop
```

| Param | Meaning |
|-------|---------|
| **maxToi** | Max “time of impact”; ray as point moving with velocity `dir` |
| **solid** | `true` = filled interior (origin inside → toi 0); `false` = hollow boundary |

Hit point: `ray.pointAt(hit.timeOfImpact)` ≡ `origin + dir * toi`.

## Shape-casting

Sweep a full shape (not a point):

```ts
world.castShape(
  shapePos, shapeRot, shapeVel, shape,
  targetDistance, maxToi, stopAtPenetration,
  flags, groups, excludeCol, excludeRb, predicate,
);
```

| Field | Meaning |
|-------|---------|
| `toi` | Travel `shapeVel * toi` until touch; `0` = already penetrating |
| `witness1/2` | Contact points (local spaces) |
| `normal1/2` | Contact normals (local spaces) |

Prefer **rays** for bullets; **shape cast** when volume matters (CCT, dash).

## Point projection

```ts
world.projectPoint(point, solid);           // closest + isInside
world.intersectionsWithPoint(point, cb);    // all containers
```

## Intersection tests

```ts
world.intersectionsWithShape(pos, rot, shape, cb);  // exact
world.collidersWithAabbIntersectingAabb(center, halfExtents, cb); // AABB only
```

AABB query is **approximate** — follow with exact shape tests when needed.

## Query filters

| Arg | Role |
|-----|------|
| `flags` | `QueryFilterFlags` — exclude sensors / dynamics / etc. |
| `groups` | Packed collision groups (same as colliders) |
| `excludeCollider` | Skip one collider |
| `excludeRigidBody` | Skip all colliders on one body (**player self**) |
| `predicate` | Custom `(collider) => boolean` |

### Flag values (Rapier)

| Flag | Value |
|------|-------|
| `EXCLUDE_FIXED` | 1 |
| `EXCLUDE_KINEMATIC` | 2 |
| `EXCLUDE_DYNAMIC` | 4 |
| `EXCLUDE_SENSORS` | 8 |
| `EXCLUDE_SOLIDS` | 16 |
| `ONLY_DYNAMIC` | 3 |
| `ONLY_KINEMATIC` | 5 |
| `ONLY_FIXED` | 6 |

## Fleet presets (`SCENE_QUERY_PRESETS`)

| Role | Flags | Groups | Default maxToi |
|------|-------|--------|----------------|
| `aim_bullet` | exclude sensors | projectile → static/prop/npc/… | 200 |
| `ground_probe` | exclude sensors+dynamic | player → static/vehicle | 500 |
| `los_static` | sensors+dyn+kin | npc → static | 120 |
| `player_cct_probe` | exclude sensors | player → solids | 4 |
| `aoe_damage` | exclude sensors | hitbox → npc/player/prop | 8 |
| `loot_zone` | **exclude solids** | player → sensor | 4 |
| `editor_pick` | exclude sensors | all | 1000 |
| `broad_cull` | none | all | — |

## WorldPhysics sketch

```ts
// Ground height
const y = phys.groundCheck(x, z);

// Hitscan (exclude shooter body)
const hit = phys.castRay(muzzle, dir, {
  role: "aim_bullet",
  excludeRigidBody: playerBody,
});
if (hit) {
  // hit.point, hit.toi, hit.normal?
}

// All pierce hits
phys.castRayAll(origin, dir, {
  role: "aim_bullet",
  onHit: (h) => { hits.push(h); return true; },
});

// AoE ball
phys.intersectionsWithBall(center, radius, {
  role: "aoe_damage",
  onHit: (collider) => { damage(collider); return true; },
});

// Sensor zone test
phys.pointInsideAny(playerPos, { role: "loot_zone" });
```

## Checklist

See `SCENE_QUERY_RULES` in `sceneQueryPresets.ts`.
