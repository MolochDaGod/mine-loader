---
name: Epic Fight JSON model/animation loader
description: How the voxel game loads the Antikythera Epic Fight Blender JSON export format, and the conversion gotchas.
---

# Epic Fight JSON loader (`efjson`)

Runtime loader for the JSON format produced by the Epic Fight Blender exporter
(`github.com/Antikythera-Studios/blender-json-addon`). Lives in
`epicFightLoader.ts`; registered as `format: "efjson"` in `modelLibrary`, so a
figure flows through the same template-cache + `instantiate()` (mixer/actions)
path as GLB animals.

## Format shape (so you don't have to re-read the Python)
Top-level keys: `vertices`, `armature`, optional `armature_format`, `animation`,
optional `format`, `fps`. Every numeric block is `{stride, count, array}`.
- `vertices.positions/uvs/normals`: separate dedup pools (OBJ-style). UV `v` is
  ALREADY flipped by the exporter — don't flip again.
- Skin: `vcounts` (influences per vertex) + `weights` (deduped value pool) +
  `vindices` (interleaved `[boneIdx, weightPoolIdx, ...]`, `vcounts[v]` pairs).
- `vertices.parts`: `{partName: {stride:3, array:[vIdx,uvIdx,nIdx, ...]}}` —
  triangle corners. We merge all parts into ONE mesh and de-index.
- `armature.joints`: flat name list — **this is the skin-index order**, so the
  THREE skeleton bone array MUST be built in this order.
- `armature.hierarchy`: nested `{name, transform, children}`, transforms are
  **bone-local** (relative to deform parent).
- `animation`: per-bone `{name, time:[seconds], transform:[per-keyframe]}`. Times
  are already seconds (`frame/fps`). Transforms are the bone's local pose → map
  straight onto `${bone}.position/.quaternion/.scale` tracks.

## Transform encodings (two of them — check the `*_format` flags)
- Default ("MAT"): a **16-float ROW-MAJOR** matrix. Use `Matrix4.set(...)` (which
  takes row-major), NOT `fromArray` (column-major).
- When `armature_format`/`format` === `"attributes"`: `{loc:[x,y,z],
  rot:[w,x,y,z], sca:[x,y,z]}`. Blender quaternion order is **w,x,y,z**; THREE is
  x,y,z,w — reorder.

## Gotchas / decisions
- **Axis + facing are reasoned, not verified.** We rotate the wrapper group -90°
  about X (Blender Z-up → THREE Y-up). Headless tests can't open WebGL, so on the
  FIRST real asset, eyeball it: lying on its back → flip `upAxisConvert`; facing
  backwards → set `ModelDef.yaw`. Same class of caveat as `HUMANOID_FACE_YAW`.
- **4-influence cap.** THREE skinning supports max 4 bones/vertex; we keep the
  top-4 by weight and renormalise. Meshes authored with >4 weights lose the
  smallest influences (usually invisible).
- Texture is NOT embedded in the JSON (Minecraft refs an external PNG). Pass it
  via `ModelDef.paletteOverride`; otherwise the figure renders flat-shaded grey.
- The pure parse fns (`parseEpicFightModel`/`parseEpicFightAnimation`) are I/O-free
  on purpose so they're unit-testable headlessly with synthetic JSON.
