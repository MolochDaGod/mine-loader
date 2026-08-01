import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { InstancedRenderer, type KindDef } from "./InstancedRenderer";

// ---------------------------------------------------------------------------
// InstancedRenderer sanity check — the generic capacity-growing, culling, LOD
// instanced renderer used by Engine.ts to draw repeated props/entities.
// ---------------------------------------------------------------------------
// Runs headless (no WebGL): the renderer only *writes* InstancedMesh CPU-side
// buffers (instanceMatrix / instanceColor) and never needs a GL context, so we
// can drive real update(camera) passes against a plain THREE.Scene +
// PerspectiveCamera (same pattern as aiSimulation.test.ts) and read the packed
// results straight off the meshes.
//
// Covered:
//   1. growTier — adding more instances than the initial capacity forces the
//      tier's InstancedMesh to double its buffer; after update() the grown mesh
//      must hold *every* visible instance with no throw and no dropped slots.
//   2. culling — instances past cullDistance or outside the camera frustum are
//      excluded (visible count drops), and their throttle band + shouldTick
//      reflect that (band 3 = culled, never ticks).
//   3. LOD — the distance-appropriate tier is chosen per instance.
// ---------------------------------------------------------------------------

/** A unit-box kind with a single LOD tier (maxDistance Infinity). */
function boxKind(id: string, capacity: number, cullDistance = 120): KindDef {
  return {
    id,
    capacity,
    cullDistance,
    tiers: [
      {
        geometry: new THREE.BoxGeometry(1, 1, 1),
        material: new THREE.MeshBasicMaterial(),
        maxDistance: Infinity,
      },
    ],
  };
}

/** Collect the live InstancedMesh children of the renderer's group (growTier
 *  swaps the mesh object, so always re-read it rather than caching). */
function instancedMeshes(r: InstancedRenderer): THREE.InstancedMesh[] {
  return r.group.children.filter(
    (o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh,
  );
}

/** A camera at the origin looking down -Z; instances at negative Z are in front
 *  (and within the frustum), positive Z is behind the camera. */
function frontingCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
  cam.position.set(0, 0, 0);
  cam.lookAt(0, 0, -1);
  cam.updateMatrixWorld(true);
  return cam;
}

describe("InstancedRenderer (headless)", () => {
  it("grows a tier's buffer to hold more instances than the initial capacity", () => {
    const scene = new THREE.Scene();
    const camera = frontingCamera();
    const renderer = new InstancedRenderer(scene);
    renderer.registerKind(boxKind("box", 4)); // initial capacity 4

    // Add 10 instances — more than capacity — all clustered in front of the
    // camera (within the frustum and well inside cullDistance) so all are
    // visible and every one must land in a grown slot.
    const COUNT = 10;
    for (let i = 0; i < COUNT; i++) {
      renderer.add("box", { position: new THREE.Vector3(i * 0.5 - 2, 0, -10) });
    }

    // The growth happens inside update(): Pass A tallies need=10 > capacity=4,
    // growTier doubles 4 -> 8 -> 16 BEFORE any matrix is written.
    expect(() => renderer.update(camera)).not.toThrow();

    const meshes = instancedMeshes(renderer);
    expect(meshes.length).toBe(1); // one tier
    const mesh = meshes[0];

    // The grown InstancedMesh holds every visible instance: draw count == 10,
    // and its backing buffer grew past the original 4 (to the next pow-2, 16).
    expect(mesh.count).toBe(COUNT);
    expect(mesh.instanceMatrix.count).toBe(16);
    expect(mesh.instanceMatrix.count).toBeGreaterThanOrEqual(COUNT);
    expect(renderer.getStats().visible).toBe(COUNT);
    expect(renderer.getStats().drawCalls).toBe(1);

    // The matrices actually got written (buffer flagged for GPU upload).
    expect(mesh.instanceMatrix.version).toBeGreaterThan(0);

    renderer.dispose();
  });

  it("culls instances past cullDistance or outside the frustum, and bands by distance", () => {
    const scene = new THREE.Scene();
    const camera = frontingCamera();
    const renderer = new InstancedRenderer(scene);
    renderer.registerKind(boxKind("box", 256, 120)); // cullDistance 120

    // Bands are fractions of cullDistance (120): NEAR <=0.35 (42), MID <=0.65
    // (78), else band 2; >cullDistance or off-frustum => band 3 (culled).
    const nearH = renderer.add("box", { position: new THREE.Vector3(0, 0, -10) }); // frac .08 -> 0
    const midH = renderer.add("box", { position: new THREE.Vector3(0, 0, -60) }); // frac .50 -> 1
    const farH = renderer.add("box", { position: new THREE.Vector3(0, 0, -100) }); // frac .83 -> 2
    const culledH = renderer.add("box", { position: new THREE.Vector3(0, 0, -300) }); // past cull
    const behindH = renderer.add("box", { position: new THREE.Vector3(0, 0, 80) }); // behind camera

    renderer.update(camera);

    // Only the three in-range, in-frustum instances survive; count drops from 5.
    expect(renderer.getStats().total).toBe(5);
    expect(renderer.getStats().visible).toBe(3);
    expect(instancedMeshes(renderer)[0].count).toBe(3);

    // Throttle bands reflect distance.
    expect(renderer.band(nearH)).toBe(0);
    expect(renderer.band(midH)).toBe(1);
    expect(renderer.band(farH)).toBe(2);
    expect(renderer.band(culledH)).toBe(3); // beyond cullDistance
    expect(renderer.band(behindH)).toBe(3); // outside frustum

    // shouldTick honours the band intervals (0 every frame, 2 every 4th, 3 never).
    expect(renderer.shouldTick(nearH, 1)).toBe(true);
    expect(renderer.shouldTick(nearH, 7)).toBe(true);
    expect(renderer.shouldTick(farH, 1)).toBe(false);
    expect(renderer.shouldTick(farH, 4)).toBe(true);
    expect(renderer.shouldTick(culledH, 0)).toBe(false); // band 3 -> never
    expect(renderer.shouldTick(behindH, 0)).toBe(false);

    // Moving a culled instance back into view re-includes it next frame.
    renderer.setTransform(culledH, new THREE.Vector3(0, 0, -20));
    renderer.update(camera);
    expect(renderer.getStats().visible).toBe(4);
    expect(renderer.band(culledH)).toBe(0);

    renderer.dispose();
  });

  it("selects the distance-appropriate LOD tier", () => {
    const scene = new THREE.Scene();
    const camera = frontingCamera();
    const renderer = new InstancedRenderer(scene);

    // Two tiers: near (<=50) and far (Infinity). cullDistance 120.
    renderer.registerKind({
      id: "lod",
      capacity: 16,
      cullDistance: 120,
      tiers: [
        {
          geometry: new THREE.BoxGeometry(1, 1, 1),
          material: new THREE.MeshBasicMaterial(),
          maxDistance: 50,
        },
        {
          geometry: new THREE.BoxGeometry(2, 2, 2),
          material: new THREE.MeshBasicMaterial(),
          maxDistance: Infinity,
        },
      ],
    });

    renderer.add("lod", { position: new THREE.Vector3(0, 0, -10) }); // dist 10 -> tier 0
    renderer.add("lod", { position: new THREE.Vector3(0, 0, -90) }); // dist 90 -> tier 1

    renderer.update(camera);

    const meshes = instancedMeshes(renderer);
    expect(meshes.length).toBe(2); // one InstancedMesh per tier
    // group order matches tier order (near tier added first in registerKind).
    expect(meshes[0].count).toBe(1); // near tier holds the close instance
    expect(meshes[1].count).toBe(1); // far tier holds the distant instance
    expect(renderer.getStats().visible).toBe(2);
    expect(renderer.getStats().drawCalls).toBe(2);

    renderer.dispose();
  });

  it("preserves per-instance colors when a huge swarm forces the tier to grow", () => {
    const scene = new THREE.Scene();
    const camera = frontingCamera();
    const renderer = new InstancedRenderer(scene);
    renderer.registerKind(boxKind("swarm", 4)); // initial capacity 4

    // enableColor is lazy: the InstancedMesh starts with NO instanceColor
    // buffer at all — it's only allocated once the first colored instance lands.
    expect(instancedMeshes(renderer)[0].instanceColor).toBeNull();

    // Distinct colors so each instance can be checked individually. Mix the two
    // colouring paths: even indices set the color up-front via add({color}),
    // odd indices add plain then setColor() after the fact — both must survive.
    const hexes = [
      0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xff8800,
      0x8800ff, 0x00ff88, 0x123456,
    ];
    const COUNT = hexes.length; // 10 > capacity 4 -> growTier
    const expected = hexes.map((h) => new THREE.Color(h));

    for (let i = 0; i < COUNT; i++) {
      // All clustered in front of the camera, within frustum + cullDistance, so
      // every instance is visible and packed into the single (grown) tier.
      const position = new THREE.Vector3(i * 0.5 - 2, 0, -10);
      if (i % 2 === 0) {
        renderer.add("swarm", { position, color: hexes[i] });
      } else {
        const h = renderer.add("swarm", { position });
        renderer.setColor(h, hexes[i]);
      }

      // The very first colored instance lazily allocates instanceColor.
      if (i === 0) {
        expect(instancedMeshes(renderer)[0].instanceColor).not.toBeNull();
      }
    }

    // Pass A tallies need=10 > capacity=4, so growTier swaps in a bigger mesh
    // (4 -> 8 -> 16) BEFORE any color/matrix write, re-allocating instanceColor.
    expect(() => renderer.update(camera)).not.toThrow();

    const mesh = instancedMeshes(renderer)[0]; // re-read: growTier swapped it
    expect(mesh.count).toBe(COUNT);
    expect(renderer.getStats().visible).toBe(COUNT);

    // Color survived the grow: the new mesh carries an instanceColor sized to
    // the grown capacity (16), not the original 4.
    expect(mesh.instanceColor).not.toBeNull();
    expect(mesh.instanceColor!.count).toBe(16);
    expect(mesh.instanceColor!.array.length).toBe(16 * 3);

    // Every visible instance kept its assigned tint in the grown buffer. Slots
    // are packed in add() order (single tier, all visible), so slot i == hex i.
    const read = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      mesh.getColorAt(i, read);
      expect(read.r).toBeCloseTo(expected[i].r, 5);
      expect(read.g).toBeCloseTo(expected[i].g, 5);
      expect(read.b).toBeCloseTo(expected[i].b, 5);
    }

    // The color buffer was flagged for GPU upload.
    expect(mesh.instanceColor!.version).toBeGreaterThan(0);

    renderer.dispose();
  });
});
