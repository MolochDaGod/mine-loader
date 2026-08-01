// ---------------------------------------------------------------------------
// Headless tests for the Character Builder voxelizer quality passes:
// symmetry-aware grid fit + mirror merge, feature-preserving (crisp) color
// resolution, salient-detail survival, and deterministic surface-fair capping.
//
// Uses synthetic THREE geometry with flat material colors (no textures), so
// everything runs in plain node without a DOM/canvas.
// ---------------------------------------------------------------------------

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { LoadedModel } from "./modelImport";
import { detectMirrorPlaneX, mirrorBoneName, voxelizeModel } from "./voxelize";

function makeModel(meshes: THREE.Mesh[]): LoadedModel {
  const root = new THREE.Group();
  for (const m of meshes) root.add(m);
  root.updateMatrixWorld(true);
  return {
    root,
    meshes,
    skinned: [],
    skeleton: null,
    clips: [],
    info: {
      format: "glb",
      meshCount: meshes.length,
      triangleCount: 0,
      boneCount: 0,
      clips: [],
      hasTextures: false,
    },
    dispose() {},
  };
}

function coloredBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: number,
  seg = 6,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  return mesh;
}

/** cells array -> map "x,y,z" -> rgb */
function cellMap(cells: number[]): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i + 3 < cells.length; i += 4) {
    out.set(`${cells[i]},${cells[i + 1]},${cells[i + 2]}`, cells[i + 3]);
  }
  return out;
}

function distinctColors(cells: number[]): number[] {
  const s = new Set<number>();
  for (let i = 3; i < cells.length; i += 4) s.add(cells[i]);
  return [...s];
}

function colorDist(a: number, b: number): number {
  const dr = ((a >> 16) & 0xff) - ((b >> 16) & 0xff);
  const dg = ((a >> 8) & 0xff) - ((b >> 8) & 0xff);
  const db = (a & 0xff) - (b & 0xff);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Simple symmetric biped-ish figure centered on x=0, single arm/leg colors. */
function bipedMeshes(): THREE.Mesh[] {
  return [
    coloredBox(2, 3, 1, 0, 3, 0, 0x3355cc), // torso
    coloredBox(1.2, 1.2, 1.2, 0, 5.3, 0, 0xddbb99), // head
    coloredBox(0.8, 2.5, 0.8, -1.6, 3.2, 0, 0xcc3333), // left arm
    coloredBox(0.8, 2.5, 0.8, 1.6, 3.2, 0, 0xcc3333), // right arm
    coloredBox(0.8, 1.5, 0.8, -0.5, 0.75, 0, 0x226622), // left leg
    coloredBox(0.8, 1.5, 0.8, 0.5, 0.75, 0, 0x226622), // right leg
  ];
}

function assertMirrorSymmetric(cells: number[], dim: number): void {
  const map = cellMap(cells);
  for (const [key, rgb] of map) {
    const [x, y, z] = key.split(",").map(Number);
    const mkey = `${dim - 1 - x},${y},${z}`;
    expect(map.has(mkey), `mirror cell missing for ${key}`).toBe(true);
    expect(map.get(mkey), `mirror color differs for ${key}`).toBe(rgb);
  }
}

describe("voxelizeModel symmetry", () => {
  it("produces an exactly mirror-symmetric result for a symmetric biped", () => {
    const model = makeModel(bipedMeshes());
    const res = voxelizeModel(model, 16);
    expect(res.voxelCount).toBeGreaterThan(50);
    assertMirrorSymmetric(res.cells, res.dim);
  });

  it("detects the body's mirror plane even when an accessory skews the AABB", () => {
    const meshes = bipedMeshes();
    // Thin rod sticking out of the right arm — shifts the AABB center off the
    // true body plane (x=0). Low-poly so it stays a small occupancy minority.
    meshes.push(coloredBox(0.9, 0.18, 0.18, 2.45, 3.2, 0, 0xaaaaaa, 1));
    const model = makeModel(meshes);

    // Direct plane detection: should recover ~x=0, not the AABB center.
    const box = new THREE.Box3().setFromObject(model.root);
    const size = box.getSize(new THREE.Vector3());
    const aabbCenter = (box.min.x + box.max.x) / 2;
    expect(Math.abs(aabbCenter)).toBeGreaterThan(0.15); // AABB really is skewed
    const plane = detectMirrorPlaneX(model.meshes, box, size);
    expect(plane).not.toBeNull();
    expect(Math.abs(plane!)).toBeLessThan(0.12);

    // End to end: the body comes out balanced (mirror-fill symmetrizes).
    const res = voxelizeModel(model, 16);
    assertMirrorSymmetric(res.cells, res.dim);
  });

  it("does NOT color-mirror a shape-symmetric but color-asymmetric model", () => {
    // One slab: left half red, right half blue, split OFF the mirror plane so
    // a boundary cell genuinely contains both colors.
    const red = coloredBox(1.3, 1, 0.2, -0.35, 0.5, 0, 0xcc2222, 8);
    const blue = coloredBox(0.7, 1, 0.2, 0.65, 0.5, 0, 0x2233cc, 8);
    const res = voxelizeModel(makeModel([red, blue]), 16);

    const colors = distinctColors(res.cells);
    // Crisp: exactly the two source-region colors, no muddy blends.
    expect(colors.length).toBe(2);
    expect(colorDist(colors[0], colors[1])).toBeGreaterThan(100);
    // Both regions survive with substance (not averaged into one side).
    const counts = new Map<number, number>();
    for (let i = 3; i < res.cells.length; i += 4) {
      counts.set(res.cells[i], (counts.get(res.cells[i]) ?? 0) + 1);
    }
    for (const c of colors) expect(counts.get(c)!).toBeGreaterThan(10);
  });
});

describe("voxelizeModel feature preservation", () => {
  it("keeps a small high-contrast feature (eye) as a distinct voxel", () => {
    // Big green wall + two tiny black "eye" cubes embedded in its front face
    // (symmetric, like a real face). Each black region is far smaller than a
    // cell yet must survive resolution instead of averaging into the green.
    const wall = coloredBox(4, 4, 0.2, 0, 2, 0, 0x66ff66, 24);
    const eyeL = coloredBox(0.14, 0.14, 0.14, -0.7, 2.3, 0.1, 0x000000, 1);
    const eyeR = coloredBox(0.14, 0.14, 0.14, 0.7, 2.3, 0.1, 0x000000, 1);
    const res = voxelizeModel(makeModel([wall, eyeL, eyeR]), 12);

    let sawBlack = false;
    let sawGreen = false;
    for (let i = 3; i < res.cells.length; i += 4) {
      const rgb = res.cells[i];
      const r = (rgb >> 16) & 0xff;
      const g = (rgb >> 8) & 0xff;
      const b = rgb & 0xff;
      if (r < 70 && g < 70 && b < 70) sawBlack = true;
      if (g > 90 && g > r && g > b) sawGreen = true;
    }
    expect(sawBlack, "black feature voxel survived").toBe(true);
    expect(sawGreen, "green background kept").toBe(true);
  });
});

describe("voxelizeModel capping", () => {
  function denseMeshes(): THREE.Mesh[] {
    // Hollow 10-world shell + internal walls: > 8000 surface cells at dim 32.
    const meshes = [coloredBox(10, 10, 10, 0, 5, 0, 0x888888, 4)];
    for (const z of [-2.5, 0, 2.5]) {
      meshes.push(coloredBox(9.6, 9.6, 0.05, 0, 5, z, 0xbb7744, 4));
    }
    return meshes;
  }

  it("caps deterministically with even surface coverage", () => {
    const a = voxelizeModel(makeModel(denseMeshes()), 32);
    expect(a.capped).toBe(true);
    expect(a.voxelCount).toBeLessThanOrEqual(8000);
    expect(a.voxelCount).toBeGreaterThan(7800);

    // Even coverage: every octant of the grid keeps cells (no missing limbs).
    const half = a.dim / 2;
    const octants = new Set<number>();
    for (let i = 0; i + 3 < a.cells.length; i += 4) {
      const ox = a.cells[i] < half ? 0 : 1;
      const oy = a.cells[i + 1] < half ? 0 : 2;
      const oz = a.cells[i + 2] < half ? 0 : 4;
      octants.add(ox + oy + oz);
    }
    expect(octants.size).toBe(8);

    // Deterministic: a second conversion is byte-identical.
    const b = voxelizeModel(makeModel(denseMeshes()), 32);
    expect(b.cells).toEqual(a.cells);
    expect(b.voxelCount).toBe(a.voxelCount);
  });
});

describe("mirrorBoneName", () => {
  it("maps lateral bone names to their counterparts", () => {
    expect(mirrorBoneName("LeftArm")).toBe("RightArm");
    expect(mirrorBoneName("mixamorig:RightHand")).toBe("mixamorig:LeftHand");
    expect(mirrorBoneName("hand_l")).toBe("hand_r");
    expect(mirrorBoneName("arm.R")).toBe("arm.L");
    expect(mirrorBoneName("armL")).toBe("armR");
    expect(mirrorBoneName("L_hand")).toBe("R_hand");
  });

  it("returns null for central / non-lateral names", () => {
    expect(mirrorBoneName("spine")).toBeNull();
    expect(mirrorBoneName("skull")).toBeNull();
    expect(mirrorBoneName("root")).toBeNull();
    expect(mirrorBoneName("head")).toBeNull();
  });
});
