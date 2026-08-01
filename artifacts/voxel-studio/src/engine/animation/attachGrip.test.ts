import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AnimatedCharacter, type AttachTransform } from "./AnimationSystem";
import type { AssetManager } from "../assets/AssetManager";

/** Locks AttachTransform.grip recentering in the fitWorldSize attach path:
 *  the grip point (a fraction along the prop's longest bbox axis, bbox-center
 *  on the other two) must land exactly on the bone origin + `pos` nudge, even
 *  when the GLB origin sits far OUTSIDE the mesh (the smithy RPG pack bakes
 *  origins up to ~4 units away, which used to float weapons off the hand). */

/** AnimatedCharacter with a hand-built rig instead of a loaded GLB. */
function makeSystem(boneScale = 1): { sys: AnimatedCharacter; bone: THREE.Bone } {
  const assets = {
    // Never resolves — keeps the constructor's load() inert in tests.
    loadGltf: () => new Promise<never>(() => {}),
    loadModel: () => new Promise<never>(() => {}),
    release: () => {},
  } as unknown as AssetManager;
  const sys = new AnimatedCharacter(assets, { url: "test://none.glb" });
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = "handR";
  bone.scale.setScalar(boneScale);
  root.add(bone);
  root.updateMatrixWorld(true);
  // Inject the rig the way load() would have.
  (sys as unknown as { root: THREE.Object3D | null }).root = root;
  return { sys, bone };
}

/** A 1x2x1 box whose bbox spans y in [2, 4] — origin OUTSIDE the mesh. */
function makeOffsetProp(): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1, 2, 1);
  geo.translate(0, 3, 0);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
}

describe("AttachTransform.grip recentering", () => {
  it("lands the grip point on the bone origin despite a far-off GLB origin", () => {
    const { sys, bone } = makeSystem();
    const prop = makeOffsetProp();
    const t: AttachTransform = {
      euler: { x: 0, y: 0, z: -Math.PI / 2 },
      fitWorldSize: 1, // longest axis (y, size 2) -> localScale 0.5
      grip: 0.25, // native grip point (0, 2 + 0.25*2, 0) = (0, 2.5, 0)
    };
    expect(sys.attach(prop, "handR", t)).toBe(true);
    expect(prop.parent).toBe(bone);
    // Grip point scaled (0, 1.25, 0) then rotated by Rz(-90deg) -> (1.25, 0, 0);
    // position must subtract it so the grip point sits at the bone origin.
    expect(prop.position.x).toBeCloseTo(-1.25, 6);
    expect(prop.position.y).toBeCloseTo(0, 6);
    expect(prop.position.z).toBeCloseTo(0, 6);
    // Cross-check in world space: the native grip point maps to the bone origin.
    prop.updateWorldMatrix(true, false);
    const world = prop.localToWorld(new THREE.Vector3(0, 2.5, 0));
    const boneOrigin = bone.getWorldPosition(new THREE.Vector3());
    expect(world.distanceTo(boneOrigin)).toBeCloseTo(0, 6);
  });

  it("still honors the pos nudge and bone-scale division", () => {
    const bs = 4;
    const { sys, bone } = makeSystem(bs);
    const prop = makeOffsetProp();
    const t: AttachTransform = { pos: { x: 0, y: 0, z: 0.08 }, fitWorldSize: 1, grip: 0.5 };
    expect(sys.attach(prop, "handR", t)).toBe(true);
    // grip 0.5 = bbox center (0,3,0); localScale = 1/2/bs; no rotation.
    prop.updateWorldMatrix(true, false);
    const world = prop.localToWorld(new THREE.Vector3(0, 3, 0));
    // Expected world anchor = bone origin + world-space pos nudge (pos/bs then
    // scaled back up by the bone's world scale = pos in world units).
    const expected = bone.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.08));
    expect(world.distanceTo(expected)).toBeCloseTo(0, 6);
  });

  it("without grip, the prop keeps the GLB origin at the bone origin (legacy path)", () => {
    const { sys } = makeSystem();
    const prop = makeOffsetProp();
    expect(sys.attach(prop, "handR", { fitWorldSize: 1 })).toBe(true);
    expect(prop.position.length()).toBeCloseTo(0, 6);
  });
});
