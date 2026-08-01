// ---------------------------------------------------------------------------
// Model import layer for the Character Builder.
//
// Loads external 3D assets (GLB/GLTF, FBX, OBJ) into a normalized in-memory
// form the voxelizer can consume: a root Group, the flattened mesh list, any
// skinned meshes + skeleton, the animation clips, and a per-material color
// sampler that reads the asset's textures so voxel colors match the source.
//
// Deliberately independent of the world Engine — must NEVER import Engine.ts.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";

export type ModelFormat = "glb" | "gltf" | "fbx" | "obj";

/** Accepted upload extensions (used by the file input + detection). */
export const MODEL_ACCEPT = ".glb,.gltf,.fbx,.obj";

export interface LoadedModelInfo {
  format: ModelFormat;
  meshCount: number;
  triangleCount: number;
  boneCount: number;
  clips: { name: string; duration: number }[];
  hasTextures: boolean;
}

export interface LoadedModel {
  /** Raw model root (unscaled). The voxelizer fits it into the grid itself. */
  root: THREE.Object3D;
  meshes: THREE.Mesh[];
  skinned: THREE.SkinnedMesh[];
  skeleton: THREE.Skeleton | null;
  clips: THREE.AnimationClip[];
  info: LoadedModelInfo;
  dispose(): void;
}

/** Returns a sampler `(u,v) -> 0xRRGGBB` for a material, reading its texture. */
export type ColorSampler = (u: number, v: number) => number;

function extOf(name: string): ModelFormat | null {
  const m = name.toLowerCase().match(/\.(glb|gltf|fbx|obj)$/);
  return m ? (m[1] as ModelFormat) : null;
}

function readAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}

function readAsText(file: File): Promise<string> {
  return file.text();
}

/** Load a user-selected model file into the normalized {@link LoadedModel}. */
export async function loadModelFromFile(file: File): Promise<LoadedModel> {
  const format = extOf(file.name);
  if (!format) {
    throw new Error("Unsupported file. Use .glb, .gltf, .fbx or .obj");
  }

  let root: THREE.Object3D;
  let clips: THREE.AnimationClip[] = [];

  if (format === "glb" || format === "gltf") {
    const loader = new GLTFLoader();
    const buf = await readAsArrayBuffer(file);
    const gltf = await loader.parseAsync(buf, "");
    root = gltf.scene;
    clips = gltf.animations ?? [];
  } else if (format === "fbx") {
    const loader = new FBXLoader();
    const buf = await readAsArrayBuffer(file);
    root = loader.parse(buf, "");
    clips = (root as THREE.Group).animations ?? [];
  } else {
    const loader = new OBJLoader();
    const text = await readAsText(file);
    root = loader.parse(text);
    clips = [];
  }

  return finalizeModel(root, clips, format);
}

/**
 * Load a model from a URL (used for the bundled canonical humanoid rig that the
 * auto-rigger fits onto hand-built voxel characters). Always treated as glTF.
 */
export async function loadModelFromUrl(url: string): Promise<LoadedModel> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  return finalizeModel(gltf.scene, gltf.animations ?? [], "glb");
}

/** Normalize a parsed scene + clips into a {@link LoadedModel}. */
function finalizeModel(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
  format: ModelFormat,
): LoadedModel {
  root.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  const skinned: THREE.SkinnedMesh[] = [];
  let skeleton: THREE.Skeleton | null = null;
  let triangleCount = 0;
  let hasTextures = false;

  root.traverse((o) => {
    const sk = o as THREE.SkinnedMesh;
    if ((o as THREE.Mesh).isMesh) {
      const mesh = o as THREE.Mesh;
      meshes.push(mesh);
      const geo = mesh.geometry;
      if (geo) {
        const idx = geo.getIndex();
        const pos = geo.getAttribute("position");
        triangleCount += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      }
      for (const mat of materialsOf(mesh)) {
        if (textureOf(mat)) hasTextures = true;
      }
    }
    if (sk.isSkinnedMesh) {
      skinned.push(sk);
      if (!skeleton && sk.skeleton) skeleton = sk.skeleton;
    }
  });

  let boneCount = 0;
  if (skeleton) boneCount = (skeleton as THREE.Skeleton).bones.length;

  const info: LoadedModelInfo = {
    format,
    meshCount: meshes.length,
    triangleCount: Math.round(triangleCount),
    boneCount,
    clips: clips.map((c) => ({ name: c.name || "clip", duration: c.duration })),
    hasTextures,
  };

  const dispose = (): void => {
    root.traverse((o) => {
      const mesh = o as Partial<THREE.Mesh>;
      mesh.geometry?.dispose?.();
      for (const m of materialsOf(o as THREE.Mesh)) disposeMaterial(m);
    });
  };

  return { root, meshes, skinned, skeleton, clips, info, dispose };
}

// ---- material / texture helpers ------------------------------------------

export function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  const m = mesh.material;
  if (!m) return [];
  return Array.isArray(m) ? m : [m];
}

function textureOf(mat: THREE.Material): THREE.Texture | null {
  const any = mat as unknown as { map?: THREE.Texture | null };
  return any.map ?? null;
}

function colorOf(mat: THREE.Material): THREE.Color | null {
  const any = mat as unknown as { color?: THREE.Color };
  return any.color ?? null;
}

function disposeMaterial(mat: THREE.Material): void {
  const any = mat as unknown as Record<string, unknown>;
  for (const k of Object.keys(any)) {
    const v = any[k] as { isTexture?: boolean; dispose?: () => void } | undefined;
    if (v && v.isTexture && typeof v.dispose === "function") v.dispose();
  }
  mat.dispose();
}

const sRgbToLinearLUT = (() => {
  // Not needed: we keep colors in sRGB byte space for voxel display.
  return null;
})();
void sRgbToLinearLUT;

/**
 * Build a `(u,v) -> 0xRRGGBB` sampler for a material. Reads the base-color
 * texture (multiplied by the material color) when present, else falls back to
 * the flat material color, else a neutral grey. Texture pixels are read once
 * into an offscreen canvas and cached per call site.
 */
export function makeColorSampler(mat: THREE.Material | undefined): ColorSampler {
  const fallbackColor = mat ? colorOf(mat) : null;
  const baseR = fallbackColor ? clamp255(fallbackColor.r * 255) : 154;
  const baseG = fallbackColor ? clamp255(fallbackColor.g * 255) : 163;
  const baseB = fallbackColor ? clamp255(fallbackColor.b * 255) : 173;
  const flat = (baseR << 16) | (baseG << 8) | baseB;

  const tex = mat ? textureOf(mat) : null;
  const data = tex ? readTexture(tex) : null;
  if (!tex || !data) {
    return () => flat;
  }

  const { width, height, pixels, flipY, wrap } = data;
  const tintR = baseR / 255;
  const tintG = baseG / 255;
  const tintB = baseB / 255;

  return (u: number, v: number): number => {
    let uu = u;
    let vv = flipY ? 1 - v : v;
    if (wrap) {
      uu = uu - Math.floor(uu);
      vv = vv - Math.floor(vv);
    } else {
      uu = Math.min(1, Math.max(0, uu));
      vv = Math.min(1, Math.max(0, vv));
    }
    const x = Math.min(width - 1, Math.max(0, Math.floor(uu * width)));
    const y = Math.min(height - 1, Math.max(0, Math.floor(vv * height)));
    const i = (y * width + x) * 4;
    const r = clamp255(pixels[i] * tintR);
    const g = clamp255(pixels[i + 1] * tintG);
    const b = clamp255(pixels[i + 2] * tintB);
    return (r << 16) | (g << 8) | b;
  };
}

interface TexData {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  flipY: boolean;
  wrap: boolean;
}

/** Max texture edge sampled into memory (down-samples huge textures). */
const MAX_TEX_EDGE = 512;

function readTexture(tex: THREE.Texture): TexData | null {
  const img = tex.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { width?: number; height?: number }
    | undefined;
  if (!img) return null;
  const iw = (img as { width?: number }).width ?? 0;
  const ih = (img as { height?: number }).height ?? 0;
  if (!iw || !ih) return null;

  const scale = Math.min(1, MAX_TEX_EDGE / Math.max(iw, ih));
  const width = Math.max(1, Math.round(iw * scale));
  const height = Math.max(1, Math.round(ih * scale));

  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    return {
      width,
      height,
      pixels,
      flipY: tex.flipY !== false,
      wrap: tex.wrapS === THREE.RepeatWrapping || tex.wrapT === THREE.RepeatWrapping,
    };
  } catch {
    return null;
  }
}

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
