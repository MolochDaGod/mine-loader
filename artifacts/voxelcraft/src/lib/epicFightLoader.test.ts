import { describe, it, expect, vi, afterEach } from "vitest";
import * as THREE from "three";
import {
  parseEpicFightModel,
  parseEpicFightAnimation,
  type EpicFightJSON,
} from "./epicFightLoader";
import { getTemplate, instantiate, type ModelDef } from "./modelLibrary";

const dict = (stride: number, array: number[]) => ({
  stride,
  count: array.length / stride,
  array,
});

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// row-major translate by (0, ty, 0): ty sits at index 7
const translateY = (ty: number) => [1, 0, 0, 0, 0, 1, 0, ty, 0, 0, 1, 0, 0, 0, 0, 1];

/** A unit quad (2 tris) skinned to two bones, with a 2-key animation. */
function sampleFigure(): EpicFightJSON {
  return {
    vertices: {
      positions: dict(3, [
        0, 0, 0, // v0
        1, 0, 0, // v1
        1, 2, 0, // v2
        0, 2, 0, // v3
      ]),
      uvs: dict(2, [0, 0, 1, 0, 1, 1, 0, 1]),
      normals: dict(3, [0, 0, 1]), // single shared normal
      vcounts: dict(1, [1, 1, 1, 1]),
      weights: dict(1, [1.0]),
      // [boneIdx, weightIdx] per vertex: lower two -> Root(0), upper two -> Bone1(1)
      vindices: dict(1, [0, 0, 0, 0, 1, 0, 1, 0]),
      parts: {
        // 2 triangles, each corner = [vIdx, uvIdx, nIdx]
        body: dict(3, [
          0, 0, 0, 1, 1, 0, 2, 2, 0, // tri A
          0, 0, 0, 2, 2, 0, 3, 3, 0, // tri B
        ]),
      },
    },
    armature: {
      joints: ["Root", "Bone1"],
      hierarchy: [
        {
          name: "Root",
          transform: IDENTITY,
          children: [{ name: "Bone1", transform: translateY(1), children: [] }],
        },
      ],
    },
    animation: [
      { name: "Root", time: [0, 0.5], transform: [IDENTITY, IDENTITY] },
      { name: "Bone1", time: [0, 0.5], transform: [translateY(1), translateY(2)] },
    ],
    fps: 20,
  };
}

function findSkinned(o: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  o.traverse((c) => {
    if ((c as THREE.SkinnedMesh).isSkinnedMesh) found = c as THREE.SkinnedMesh;
  });
  return found;
}

describe("epicFightLoader.parseEpicFightModel", () => {
  it("de-indexes parts into a non-indexed geometry (one vertex per triangle corner)", () => {
    const { object } = parseEpicFightModel(sampleFigure(), { clipName: "fig" });
    const sk = findSkinned(object)!;
    expect(sk).toBeTruthy();
    const pos = sk.geometry.getAttribute("position");
    expect(pos.count).toBe(6); // 2 tris * 3 corners
    expect(sk.geometry.getAttribute("uv").count).toBe(6);
    expect(sk.geometry.getAttribute("normal").count).toBe(6);
  });

  it("wraps the figure in a Z-up -> Y-up group by default", () => {
    const { object } = parseEpicFightModel(sampleFigure());
    expect(object.rotation.x).toBeCloseTo(-Math.PI / 2, 5);
    const { object: noConv } = parseEpicFightModel(sampleFigure(), { upAxisConvert: false });
    expect(noConv.rotation.x).toBeCloseTo(0, 5);
  });

  it("builds normalised 4-influence skin attributes following the position index", () => {
    const { object } = parseEpicFightModel(sampleFigure());
    const sk = findSkinned(object)!;
    const idx = sk.geometry.getAttribute("skinIndex");
    const w = sk.geometry.getAttribute("skinWeight");
    expect(idx.itemSize).toBe(4);
    expect(w.itemSize).toBe(4);
    expect(idx.count).toBe(6);
    // every corner's weights sum to ~1
    for (let i = 0; i < w.count; i++) {
      const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
      expect(sum).toBeCloseTo(1, 5);
    }
    // first corner came from v0 -> bone 0 (Root)
    expect(idx.getX(0)).toBe(0);
  });

  it("builds a parented skeleton in joints order", () => {
    const { object } = parseEpicFightModel(sampleFigure());
    const sk = findSkinned(object)!;
    expect(sk.skeleton.bones.map((b) => b.name)).toEqual(["Root", "Bone1"]);
    const bone1 = sk.skeleton.bones[1];
    expect(bone1.parent?.name).toBe("Root");
    // Bone1 local translate(0,1,0) preserved
    expect(bone1.position.y).toBeCloseTo(1, 5);
  });

  it("turns the embedded animation block into a named clip with TRS tracks", () => {
    const { animations } = parseEpicFightModel(sampleFigure(), { clipName: "walk" });
    expect(animations).toHaveLength(1);
    const clip = animations[0];
    expect(clip.name).toBe("walk");
    expect(clip.duration).toBeCloseTo(0.5, 5);
    const names = clip.tracks.map((t) => t.name).sort();
    expect(names).toContain("Bone1.position");
    expect(names).toContain("Bone1.quaternion");
    expect(names).toContain("Root.scale");
  });
});

describe("epicFightLoader transform decoding", () => {
  it("decodes the 'attributes' transform format (loc/rot/sca, Blender w,x,y,z quat)", () => {
    const json: EpicFightJSON = {
      armature_format: "attributes",
      armature: {
        joints: ["Root"],
        hierarchy: [
          {
            name: "Root",
            transform: { loc: [3, 4, 5], rot: [1, 0, 0, 0], sca: [1, 1, 1] },
            children: [],
          },
        ],
      },
      vertices: {
        positions: dict(3, [0, 0, 0, 1, 0, 0, 0, 1, 0]),
        uvs: dict(2, [0, 0, 1, 0, 0, 1]),
        normals: dict(3, [0, 0, 1]),
        vcounts: dict(1, [1, 1, 1]),
        weights: dict(1, [1]),
        vindices: dict(1, [0, 0, 0, 0, 0, 0]),
        parts: { body: dict(3, [0, 0, 0, 1, 1, 0, 2, 2, 0]) },
      },
    };
    const { object } = parseEpicFightModel(json);
    const sk = findSkinned(object)!;
    const root = sk.skeleton.bones[0];
    expect(root.position.x).toBeCloseTo(3, 5);
    expect(root.position.y).toBeCloseTo(4, 5);
    expect(root.position.z).toBeCloseTo(5, 5);
    // identity quaternion
    expect(root.quaternion.w).toBeCloseTo(1, 5);
  });
});

describe("epicFightLoader skin influence capping", () => {
  it("keeps the top-4 influences by weight and renormalises (>4 influences)", () => {
    const json: EpicFightJSON = {
      armature: {
        joints: ["B0", "B1", "B2", "B3", "B4"],
        hierarchy: [
          { name: "B0", transform: IDENTITY },
          { name: "B1", transform: IDENTITY },
          { name: "B2", transform: IDENTITY },
          { name: "B3", transform: IDENTITY },
          { name: "B4", transform: IDENTITY },
        ],
      },
      vertices: {
        positions: dict(3, [0, 0, 0, 1, 0, 0, 0, 1, 0]),
        normals: dict(3, [0, 0, 1]),
        // vertex 0 has 5 influences; the others 1 each
        vcounts: dict(1, [5, 1, 1]),
        weights: dict(1, [0.05, 0.1, 0.2, 0.25, 0.4, 1.0]),
        vindices: dict(1, [
          0, 0, 1, 1, 2, 2, 3, 3, 4, 4, // v0: B0..B4 with rising weights
          0, 5, // v1
          1, 5, // v2
        ]),
        parts: { body: dict(3, [0, 0, 0, 1, 0, 0, 2, 0, 0]) },
      },
    };
    const { object } = parseEpicFightModel(json);
    const sk = findSkinned(object)!;
    const w = sk.geometry.getAttribute("skinWeight");
    const idx = sk.geometry.getAttribute("skinIndex");
    // corner 0 == v0: weakest influence (B0, 0.05) must be dropped
    const sum = w.getX(0) + w.getY(0) + w.getZ(0) + w.getW(0);
    expect(sum).toBeCloseTo(1, 5);
    const bones = [idx.getX(0), idx.getY(0), idx.getZ(0), idx.getW(0)];
    expect(bones).not.toContain(0); // B0 (0.05) dropped as the smallest of five
    expect(bones).toContain(4); // B4 (0.4) kept
  });
});

describe("modelLibrary efjson integration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads + instantiates an efjson model with a working mixer + named clip", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => sampleFigure(),
      })),
    );
    const def: ModelDef = {
      key: "ef_test_figure",
      kind: "character",
      format: "efjson",
      dir: "efjson",
      file: "figure.json",
      targetHeight: 2.4,
    };
    const template = await getTemplate(def);
    expect(template).not.toBeNull();
    expect(template!.animations).toHaveLength(1);

    const inst = instantiate(def, template!);
    expect(inst.holder).toBeInstanceOf(THREE.Group);
    expect(inst.mixer).toBeDefined();
    expect(inst.actions && "ef_test_figure" in inst.actions).toBe(true);
  });
});

describe("epicFightLoader.parseEpicFightAnimation", () => {
  it("parses an animation-only document into a named clip", () => {
    const json: EpicFightJSON = {
      animation: [
        { name: "Root", time: [0, 1], transform: [IDENTITY, translateY(3)] },
      ],
      fps: 20,
    };
    const clip = parseEpicFightAnimation(json, "Run");
    expect(clip).toBeTruthy();
    expect(clip!.name).toBe("Run");
    expect(clip!.duration).toBeCloseTo(1, 5);
    expect(clip!.tracks.some((t) => t.name === "Root.position")).toBe(true);
  });

  it("returns null when there is no animation block", () => {
    expect(parseEpicFightAnimation({ fps: 20 }, "x")).toBeNull();
  });
});
