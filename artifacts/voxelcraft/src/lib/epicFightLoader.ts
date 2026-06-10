import * as THREE from "three";

/* =====================================================
   EPIC FIGHT JSON LOADER
   Loads the JSON model/animation format produced by the
   "Epic Fight Blender Exporter" addon
   (github.com/Antikythera-Studios/blender-json-addon).

   The format (single-file export) is:
     {
       "vertices": {                       // mesh (optional)
         "positions": {stride:3, count, array:[x,y,z,...]},
         "uvs":       {stride:2, count, array:[u,v,...]},   // v already flipped
         "normals":   {stride:3, count, array:[nx,ny,nz,...]},
         "vcounts":   {stride:1, count, array:[influences-per-vertex,...]},
         "weights":   {stride:1, count, array:[deduped weight values,...]},
         "vindices":  {stride:1, count, array:[boneIdx, weightIdx, ...]},
         "parts":     { "<part>": {stride:3, count, array:[vIdx,uvIdx,nIdx, ...]} }
       },
       "armature": {                       // skeleton (optional)
         "joints":    [boneName, ...],     // flat, ORDER == skin-index order
         "hierarchy": [{name, transform, children:[...]}]
       },
       "armature_format": "attributes"?,   // present => transforms are {loc,rot,sca}
       "animation": [{name, time:[s,...], transform:[...]}],  // one clip (optional)
       "format": "attributes"?,            // present => anim transforms are {loc,rot,sca}
       "fps": number
     }

   Transforms are either a 16-float ROW-MAJOR matrix (default "MAT" export) or,
   when the matching *_format is "attributes", an object
   {loc:[x,y,z], rot:[w,x,y,z], sca:[x,y,z]} (Blender quaternion order w,x,y,z).
   All transforms are bone-LOCAL (relative to the deform parent), so they map
   straight onto THREE bone local TRS / keyframe tracks.

   Blender is Z-up; THREE is Y-up. By default we wrap the result in a group
   rotated -90deg about X so the figure stands upright. NOTE: exact facing/up
   handling could not be verified against a real asset in a headless test —
   re-check in a browser and flip `upAxisConvert`/yaw if a model lies down or
   faces backwards.
===================================================== */

interface ArrayDict {
  stride: number;
  count: number;
  array: number[];
}

interface AttrTransform {
  loc: [number, number, number];
  rot: [number, number, number, number];
  sca: [number, number, number];
}

type EFTransform = number[] | AttrTransform;

interface BoneNode {
  name: string;
  transform: EFTransform;
  children?: BoneNode[];
}

export interface EpicFightJSON {
  vertices?: {
    positions: ArrayDict;
    uvs?: ArrayDict;
    normals?: ArrayDict;
    vcounts?: ArrayDict;
    weights?: ArrayDict;
    vindices?: ArrayDict;
    parts: Record<string, ArrayDict>;
  };
  armature?: {
    joints: string[];
    hierarchy: BoneNode[];
  };
  armature_format?: string;
  animation?: { name: string; time: number[]; transform: EFTransform[] }[];
  format?: string;
  fps?: number;
}

export interface EpicFightParsed {
  object: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export interface EpicFightOptions {
  /** name for the clip built from the file's own `animation` block */
  clipName?: string;
  /** texture mapped onto the figure (the JSON references no embedded image) */
  texture?: THREE.Texture | null;
  /** flat colour used when no texture is supplied */
  color?: number;
  /** rotate -90deg about X to convert Blender Z-up to THREE Y-up (default true) */
  upAxisConvert?: boolean;
}

const MAX_INFLUENCES = 4;

function isAttr(t: EFTransform): t is AttrTransform {
  return !Array.isArray(t);
}

/** Build a THREE.Matrix4 from either a 16-float row-major array or {loc,rot,sca}. */
function transformToMatrix(t: EFTransform): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  if (isAttr(t)) {
    const pos = new THREE.Vector3(t.loc[0], t.loc[1], t.loc[2]);
    // Blender quaternion order is (w,x,y,z); THREE is (x,y,z,w).
    const quat = new THREE.Quaternion(t.rot[1], t.rot[2], t.rot[3], t.rot[0]);
    const scl = new THREE.Vector3(t.sca[0], t.sca[1], t.sca[2]);
    m.compose(pos, quat, scl);
  } else {
    // exporter writes row-major; THREE.Matrix4.set takes row-major args.
    m.set(
      t[0], t[1], t[2], t[3],
      t[4], t[5], t[6], t[7],
      t[8], t[9], t[10], t[11],
      t[12], t[13], t[14], t[15],
    );
  }
  return m;
}

/** Per-vertex skin influences (sorted desc, capped to 4, renormalised). */
function buildVertexSkin(
  vertexCount: number,
  vcounts: number[],
  weightsLUT: number[],
  vindices: number[],
): { index: number[]; weight: number[] } {
  const index: number[] = [];
  const weight: number[] = [];
  let cursor = 0;
  for (let v = 0; v < vertexCount; v++) {
    const cnt = vcounts[v] ?? 0;
    const infl: { b: number; w: number }[] = [];
    for (let k = 0; k < cnt; k++) {
      const bone = vindices[cursor++] ?? 0;
      const wIdx = vindices[cursor++] ?? 0;
      infl.push({ b: bone, w: weightsLUT[wIdx] ?? 0 });
    }
    infl.sort((a, b) => b.w - a.w);
    infl.length = Math.min(infl.length, MAX_INFLUENCES);
    let total = 0;
    for (const i of infl) total += i.w;
    if (total <= 0) {
      infl.length = 0;
      infl.push({ b: 0, w: 1 });
      total = 1;
    }
    for (let k = 0; k < MAX_INFLUENCES; k++) {
      const i = infl[k];
      index.push(i ? i.b : 0);
      weight.push(i ? i.w / total : 0);
    }
  }
  return { index, weight };
}

/** De-index the OBJ-style part corner triples into a flat, non-indexed geometry. */
function buildGeometry(
  v: NonNullable<EpicFightJSON["vertices"]>,
  skin: { index: number[]; weight: number[] } | null,
): THREE.BufferGeometry {
  const positions = v.positions.array;
  const uvs = v.uvs?.array;
  const normals = v.normals?.array;

  const outPos: number[] = [];
  const outUv: number[] = [];
  const outNorm: number[] = [];
  const outSkinIdx: number[] = [];
  const outSkinW: number[] = [];

  for (const part of Object.values(v.parts)) {
    const arr = part.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const vi = arr[i];
      const uvi = arr[i + 1];
      const ni = arr[i + 2];

      outPos.push(positions[vi * 3], positions[vi * 3 + 1], positions[vi * 3 + 2]);

      if (uvs) outUv.push(uvs[uvi * 2], uvs[uvi * 2 + 1]);
      if (normals) outNorm.push(normals[ni * 3], normals[ni * 3 + 1], normals[ni * 3 + 2]);

      if (skin) {
        outSkinIdx.push(
          skin.index[vi * MAX_INFLUENCES],
          skin.index[vi * MAX_INFLUENCES + 1],
          skin.index[vi * MAX_INFLUENCES + 2],
          skin.index[vi * MAX_INFLUENCES + 3],
        );
        outSkinW.push(
          skin.weight[vi * MAX_INFLUENCES],
          skin.weight[vi * MAX_INFLUENCES + 1],
          skin.weight[vi * MAX_INFLUENCES + 2],
          skin.weight[vi * MAX_INFLUENCES + 3],
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  if (outUv.length) geo.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
  if (outNorm.length) geo.setAttribute("normal", new THREE.Float32BufferAttribute(outNorm, 3));
  else geo.computeVertexNormals();
  if (skin) {
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(outSkinIdx, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(outSkinW, 4));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Build the bone tree (local TRS + parenting) and a skin-index-ordered array. */
function buildSkeleton(arm: NonNullable<EpicFightJSON["armature"]>): {
  roots: THREE.Bone[];
  bones: THREE.Bone[];
} {
  const byName = new Map<string, THREE.Bone>();
  for (const name of arm.joints) {
    const bone = new THREE.Bone();
    bone.name = name;
    byName.set(name, bone);
  }

  const roots: THREE.Bone[] = [];
  const walk = (node: BoneNode, parent: THREE.Bone | null) => {
    let bone = byName.get(node.name);
    if (!bone) {
      // a hierarchy node not present in joints (non-deform) — still honour it
      bone = new THREE.Bone();
      bone.name = node.name;
      byName.set(node.name, bone);
    }
    const m = transformToMatrix(node.transform);
    m.decompose(bone.position, bone.quaternion, bone.scale);
    if (parent) parent.add(bone);
    else roots.push(bone);
    for (const child of node.children ?? []) walk(child, bone);
  };
  for (const root of arm.hierarchy) walk(root, null);

  // skeleton bone order MUST match the `joints` order (skin indices reference it)
  const bones = arm.joints.map((n) => byName.get(n)!).filter(Boolean);
  return { roots, bones };
}

/** Build one AnimationClip from a per-bone keyframe block. */
function buildClip(
  anim: NonNullable<EpicFightJSON["animation"]>,
  name: string,
): THREE.AnimationClip | null {
  const tracks: THREE.KeyframeTrack[] = [];
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  for (const bone of anim) {
    const times = bone.time;
    if (!times || times.length === 0) continue;
    const posVals: number[] = [];
    const quatVals: number[] = [];
    const sclVals: number[] = [];
    for (const t of bone.transform) {
      transformToMatrix(t).decompose(pos, quat, scl);
      posVals.push(pos.x, pos.y, pos.z);
      quatVals.push(quat.x, quat.y, quat.z, quat.w);
      sclVals.push(scl.x, scl.y, scl.z);
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.position`, times, posVals));
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, quatVals));
    tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.scale`, times, sclVals));
  }

  if (tracks.length === 0) return null;
  return new THREE.AnimationClip(name, -1, tracks);
}

/**
 * Parse an Epic Fight JSON document into a THREE object (+ optional clip).
 * Pure (no I/O) so it can be unit-tested without a WebGL context.
 */
export function parseEpicFightModel(
  json: EpicFightJSON,
  opts: EpicFightOptions = {},
): EpicFightParsed {
  const animations: THREE.AnimationClip[] = [];

  let mesh: THREE.Object3D;
  if (json.vertices) {
    const v = json.vertices;
    const hasSkin = !!(v.vcounts && v.weights && v.vindices && json.armature);
    const skin = hasSkin
      ? buildVertexSkin(
          v.positions.count,
          v.vcounts!.array,
          v.weights!.array,
          v.vindices!.array,
        )
      : null;
    const geo = buildGeometry(v, skin);
    const material = new THREE.MeshStandardMaterial({
      map: opts.texture ?? null,
      color: opts.texture ? 0xffffff : (opts.color ?? 0xb0b0b8),
      roughness: 0.9,
      metalness: 0.0,
    });

    if (skin && json.armature) {
      const { roots, bones } = buildSkeleton(json.armature);
      const skinned = new THREE.SkinnedMesh(geo, material);
      for (const r of roots) skinned.add(r);
      skinned.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);
      skinned.bind(skeleton, skinned.matrixWorld);
      mesh = skinned;
    } else {
      mesh = new THREE.Mesh(geo, material);
    }
  } else {
    mesh = new THREE.Group();
  }

  mesh.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (mm.isMesh) {
      mm.castShadow = true;
      mm.receiveShadow = true;
    }
  });

  // file's own embedded animation -> a clip
  if (json.animation && json.animation.length) {
    const clip = buildClip(json.animation, opts.clipName ?? "Action");
    if (clip) animations.push(clip);
  }

  const root = new THREE.Group();
  root.add(mesh);
  if (opts.upAxisConvert !== false) root.rotation.x = -Math.PI / 2;

  return { object: root, animations };
}

/** Parse an animation-only Epic Fight JSON into a named clip. */
export function parseEpicFightAnimation(
  json: EpicFightJSON,
  name: string,
): THREE.AnimationClip | null {
  if (!json.animation || !json.animation.length) return null;
  return buildClip(json.animation, name);
}

/**
 * Fetch + parse an Epic Fight model, optionally merging extra animation-only
 * JSON files in as additional named clips.
 */
export async function loadEpicFight(
  modelUrl: string,
  opts: EpicFightOptions & {
    animationUrls?: { name: string; url: string }[];
  } = {},
): Promise<EpicFightParsed> {
  const res = await fetch(modelUrl);
  if (!res.ok) throw new Error(`Epic Fight model fetch failed: HTTP ${res.status} (${modelUrl})`);
  const json = (await res.json()) as EpicFightJSON;
  const parsed = parseEpicFightModel(json, opts);

  for (const a of opts.animationUrls ?? []) {
    try {
      const r = await fetch(a.url);
      if (!r.ok) continue;
      const clip = parseEpicFightAnimation((await r.json()) as EpicFightJSON, a.name);
      if (clip) parsed.animations.push(clip);
    } catch {
      /* skip a bad animation file rather than failing the whole model */
    }
  }
  return parsed;
}
