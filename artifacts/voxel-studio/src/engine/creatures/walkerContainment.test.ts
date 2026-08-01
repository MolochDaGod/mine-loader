import { describe, it, expect } from "vitest";
import * as THREE from "three";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { EntityModels } from "../assets/EntityModels";
import { CreatureSystem } from "./CreatureSystem";
import { CreatureRegistry, type CreatureDef } from "./CreatureRegistry";

// ---------------------------------------------------------------------------
// Walker containment — land creatures must never enter water or step off a
// cliff. Regression for the "animals walking on nothing over the ocean" bug:
// the old blocked() check only rejected columns that were too HIGH, so a water
// column (whose ground is the seabed, far below) was always enterable.
// ---------------------------------------------------------------------------

const DT = 1 / 60;
const TICKS = 600; // ~10s of wandering — plenty of chances to cross a bad edge
const SHORE = 8;
const GROUND_TOP = 4; // island surface voxel — feet stand at GROUND_TOP + 1

/** An island world: dry solid ground for |x|,|z| < SHORE, wet water columns
 *  beyond (their "ground" is the seabed at y=0, far below the island top —
 *  exactly the shape that fooled the old height-only check). */
function islandWorld(): ChunkWorld {
  const inland = (x: number, z: number) => Math.abs(x) < SHORE && Math.abs(z) < SHORE;
  return {
    isSolid: (x: number, y: number, z: number) => (inland(x, z) ? y <= GROUND_TOP : y <= 0),
    surfaceTop: (x: number, z: number) => (inland(x, z) ? GROUND_TOP : 0),
    columnTop: (x: number, z: number) => (inland(x, z) ? GROUND_TOP : 0),
    isWet: (x: number, z: number) => !inland(x, z),
    nearestDry: (x: number, z: number) => ({ x, z }),
  } as unknown as ChunkWorld;
}

const stubEffects = (): EffectsSystem => ({ spawn: () => {} }) as unknown as EffectsSystem;
const stubModels = (): EntityModels =>
  ({ buildMergedGeometry: () => null }) as unknown as EntityModels;

const BODY_RADIUS = 0.4;
const BODY_HEIGHT = 1.2;
// Solo capsule meshes are lifted so feet sit at the creature position.
const Y_OFF = BODY_HEIGHT * 0.5 + BODY_RADIUS;

function makeRegistry(): CreatureRegistry {
  const reg = new CreatureRegistry();
  const walker: CreatureDef = {
    id: "roamer",
    label: "Roamer",
    mood: "peaceful",
    touchDamage: 0,
    color: 0x88cc88,
    fleeColor: 0xddee66,
    bodyRadius: BODY_RADIUS,
    bodyHeight: BODY_HEIGHT,
    maxSpeed: 6,
    maxForce: 20,
    sight: 40,
    hp: 5,
    fly: false,
    flock: false,
  };
  reg.register(walker);
  return reg;
}

describe("land walker containment", () => {
  it("wandering walkers never enter water columns or leave the island surface", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    camera.position.set(0, 20, 30);
    camera.lookAt(0, 0, 0);
    const world = islandWorld();
    const sys = new CreatureSystem(scene, stubEffects(), world, makeRegistry(), stubModels());

    // Spawn walkers near the shoreline so wander pressure pushes them toward
    // the water repeatedly over the run.
    const spawns: ReadonlyArray<readonly [number, number]> = [
      [6, 0],
      [-6, 0],
      [0, 6],
      [0, -6],
      [6, 6],
    ];
    for (const [x, z] of spawns) expect(sys.spawn("roamer", x, z)).toBe(true);

    // Positions are read off the live scene graph (capsule meshes), same as
    // aiSimulation.test.ts — meshes are placed from the first update() on.
    const group = scene.getObjectByName("creatures")!;
    const isWet = world.isWet as unknown as (x: number, z: number) => boolean;

    const player = new THREE.Vector3(0, GROUND_TOP + 1, 0); // passive, mid-island
    for (let t = 0; t < TICKS; t++) {
      sys.update(DT, camera, player, null);
      for (const mesh of group.children) {
        const cx = Math.floor(mesh.position.x);
        const cz = Math.floor(mesh.position.z);
        expect(
          isWet(cx, cz),
          `walker entered water at (${mesh.position.x.toFixed(1)}, ${mesh.position.z.toFixed(1)}) tick ${t}`,
        ).toBe(false);
        const feetY = mesh.position.y - Y_OFF;
        expect(
          feetY,
          `walker fell off the island at (${cx}, ${cz}) tick ${t}`,
        ).toBeGreaterThanOrEqual(GROUND_TOP);
      }
    }

    expect(() => sys.dispose()).not.toThrow();
  });
});
