# Rapier serialization — fleet map

**Official:** https://rapier.rs/docs/user_guides/javascript/serialization

Also: [determinism](https://rapier.rs/docs/user_guides/javascript/determinism) · [world physics](./RAPIER_WORLD_PHYSICS.md) · [rigid-bodies](./RAPIER_RIGID_BODIES.md) · [advanced collision](./RAPIER_ADVANCED_COLLISION.md)

## Code

| Piece | Path |
|-------|------|
| Presets / encode / ring buffer | `artifacts/voxelcraft/src/lib/physics/serializationPresets.ts` |
| World API | `WorldPhysics.takeSnapshot` / `restoreSnapshot` / `takeFleetSnapshot` |

## Official API (entire guide)

```ts
const snapshot: Uint8Array = world.takeSnapshot();
// save to disk, network, IndexedDB, R2…

const world2 = RAPIER.World.restoreSnapshot(snapshot);
// identical physics state to the moment of takeSnapshot
```

That is the whole JS guide — two methods. Fleet adds packaging + restore policy.

## What is in the blob

| Included | Excluded (fleet must rebuild) |
|----------|-------------------------------|
| Gravity, integration params | Three.js scene / meshes |
| Bodies, colliders, joints | `WorldPhysics` id→handle maps |
| Broad/narrow phase state | Player **CCT** controllers |
| Solver/island state | EventQueue + PhysicsHooks |
| | Game inventory / entity IDs |

## Fleet envelope

```ts
type FleetPhysicsSnapshotV1 = {
  v: 1;
  rapier: Uint8Array;      // world.takeSnapshot()
  meta?: {
    nextDyn?: number;
    gravityY?: number;
    fixedDt?: number;      // 1/60
    rapierVersion?: string;
    tags?: Record<string, string | number | boolean>;
  };
};
```

JSON saves: `fleetSnapshotToJson` → `{ v, rapierBase64, meta }`.

## WorldPhysics sketch

```ts
const phys = await WorldPhysics.create({ gravity: -30 });

// Binary checkpoint
const bytes = phys.takeSnapshot();

// Envelope for save API / R2
const fleet = phys.takeFleetSnapshot({ tags: { zone: "haven_shore" } });
await saveJson(fleetSnapshotToJson(fleet));

// Load — replaces world; clears authored/player/joint maps
await phys.restoreSnapshot(bytes);
// Re-sync editor colliders / re-create CCT from game state:
phys.syncAuthoredColliders(scene.colliders);
phys.createPlayerController(savedFeet);

// Rollback ring
const ring = new SnapshotRingBuffer(120);
// each fixed step: ring.push(phys.takeSnapshot());
// on rewind: phys.restoreSnapshot(ring.ago(n)!);
```

## Restore policy (hard)

1. **Same Rapier version** as the snapshot was taken with.  
2. `restoreSnapshot` returns a **new** `World` — free the old one (WorldPhysics does this).  
3. All previous collider/body **handles are invalid** for JS maps.  
4. Re-attach **EventQueue listeners** and **PhysicsHooks**.  
5. Re-create **CCT** from gameplay feet poses (not in blob).  
6. Prefer **rebuild from SceneDoc** for static islands when the blob is only dynamics.

## Use cases

| Role | Cadence | Notes |
|------|---------|--------|
| `checkpoint_save` | On save | Full blob + character bag SSOT elsewhere |
| `multiplayer_resync` | Rare | Prefer entity deltas for ticks |
| `rollback_rewind` | Every N steps | Ring buffer ~2s @ 60Hz |
| `editor_undo` | Before ops | Often SceneDoc rebuild is enough |
| `replay_seed` | Start of demo | + input log; follow determinism |

## Determinism link

Snapshots only reproduce state if both sides obey:

- Fixed `1/60` step  
- Same body/joint **create order**  
- Same Rapier build  
- No non-deterministic seeds in physics (`Math.sin` etc.)

See official [determinism](https://rapier.rs/docs/user_guides/javascript/determinism) guide.

## Checklist

See `SERIALIZATION_RULES` in `serializationPresets.ts`.
