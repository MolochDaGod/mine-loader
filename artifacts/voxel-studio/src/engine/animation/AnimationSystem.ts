import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { AssetManager } from "../assets/AssetManager";
import { retargetClips, type RetargetSpec } from "./retarget";
import { mixamoClipsFor } from "./mixamo";
import { detectRigFacing } from "./rigFacing";

// ---------------------------------------------------------------------------
// Animation system — skeletal animation for skinned glTF characters/creatures.
// ---------------------------------------------------------------------------
// Plays state-driven clips (idle/walk/run/attack/hit/die) on skinned models in
// place of the procedural capsules. It is a sibling subsystem: the Engine
// constructs it, ticks it once per frame, and disposes it; consumers
// (CreatureSystem, CombatSystem) ask it to `create()` an AnimatedCharacter and
// drive that character's state. It NEVER imports Engine.ts.
//
// Many independent instances share ONE parsed source: AssetManager caches the
// decoded glTF (geometry + materials + clips), and each instance is a
// SkeletonUtils.clone — which copies only the node/bone hierarchy and rebinds
// skins, so the GPU geometry/material stay shared while every instance gets its
// own pose and AnimationMixer. Disposal stops the mixer and uncaches its root
// but never touches the shared GPU resources (AssetManager owns those).
//
// Degrades gracefully: a model that fails to load (magenta fallback, no clips),
// or lacks a clip for a requested state, simply keeps its current pose — callers
// fall back to the procedural capsule until/unless the model is ready.
// ---------------------------------------------------------------------------

/** The logical animation states the game drives, independent of clip names. */
export type AnimState = "idle" | "walk" | "run" | "attack" | "hit" | "die";

/** Per-state ordered candidate clip names, tried before the keyword fallback. */
export type ClipOverrides = Partial<Record<AnimState, string[]>>;

/**
 * A limb (arm/hand/weapon) sampled from a skinned rig, used to drive a small
 * secondary hit-proxy that tracks the animated limb each frame. `localTip` is in
 * the bone's own space, so `bone.matrixWorld * localTip` is the limb's current
 * world position no matter how it is posed — out at the hand during a swing,
 * tucked at the side when idle (so there is never a hitbox over empty air).
 */
export interface LimbAttachment {
  /** The arm/hand bone the proxy follows. */
  bone: THREE.Object3D;
  /** Bone-local offset to the centre of the limb's skinned geometry. */
  localTip: THREE.Vector3;
  /** World-space radius covering the limb (hand + any held weapon). */
  radius: number;
}

// Limb keywords whose dominantly-weighted vertices form a swingable hit-proxy.
const LIMB_BONE_WORDS = new Set(["arm", "hand", "wrist", "claw", "weapon", "fist"]);

// Detect a limb bone by tokenizing the name on separators AND camelCase humps
// ("ArmL" → ["arm","l"], "Arm.L" → ["arm","l"], "EnemyArmature" → ["enemy",
// "armature"]). A whole token must equal a limb word, so "Armature"/"Forearm"
// style names that merely contain "arm" are NOT matched — only real limb bones.
function isLimbBone(name: string): boolean {
  const tokens = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z]+/);
  for (const t of tokens) {
    if (LIMB_BONE_WORDS.has(t.toLowerCase())) return true;
  }
  return false;
}

/**
 * Sample arm/hand/weapon limbs from a freshly-loaded (rest-pose) skinned model.
 * For each limb bone it gathers the vertices it dominantly drives, takes their
 * world-space centroid + spread, and stores the centroid back in the bone's
 * local frame so the proxy can be re-derived from the live bone every frame.
 * Single-bone arms (the Cube World rig) move rigidly with the bone, so this is
 * exact; rigs without limb bones simply yield no attachments.
 */
function computeLimbAttachments(root: THREE.Object3D): LimbAttachment[] {
  const out: LimbAttachment[] = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (!sm.isSkinnedMesh || !sm.skeleton) return;
    const geo = sm.geometry;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const si = geo.getAttribute("skinIndex") as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const sw = geo.getAttribute("skinWeight") as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!pos || !si || !sw) return;
    sm.updateMatrixWorld(true);
    const bones = sm.skeleton.bones;
    const byJoint = new Map<number, THREE.Vector3[]>();
    for (let k = 0; k < pos.count; k++) {
      let bestW = -1;
      let bestJ = -1;
      for (let c = 0; c < 4; c++) {
        const w = sw.getComponent(k, c);
        if (w > bestW) {
          bestW = w;
          bestJ = si.getComponent(k, c);
        }
      }
      const bone = bones[bestJ];
      if (!bone || !isLimbBone(bone.name)) continue;
      v.fromBufferAttribute(pos as THREE.BufferAttribute, k).applyMatrix4(sm.matrixWorld);
      let bucket = byJoint.get(bestJ);
      if (!bucket) {
        bucket = [];
        byJoint.set(bestJ, bucket);
      }
      bucket.push(v.clone());
    }
    for (const [j, pts] of byJoint) {
      if (pts.length === 0) continue;
      const bone = bones[j];
      const centroid = new THREE.Vector3();
      for (const p of pts) centroid.add(p);
      centroid.divideScalar(pts.length);
      let maxd = 0;
      for (const p of pts) maxd = Math.max(maxd, p.distanceTo(centroid));
      const localTip = centroid
        .clone()
        .applyMatrix4(new THREE.Matrix4().copy(bone.matrixWorld).invert());
      out.push({ bone, localTip, radius: maxd * 1.1 + 0.05 });
    }
  });
  return out;
}

export interface CharacterOptions {
  url: string;
  /** Scale the model so its bounding-box height matches this many voxels. */
  fitHeight?: number;
  /** Extra yaw (radians) so the model's forward axis aligns with +Z heading.
   *  Pass "auto" to DETECT the facing from bone geometry (see rigFacing.ts)
   *  instead of hardcoding a per-rig value — falls back to 0 when the rig has
   *  no resolvable left/right bone pair. */
  yawOffset?: number | "auto";
  /** Model-specific clip-name candidates, merged ahead of the defaults. */
  clips?: ClipOverrides;
  /** Cast shadows (default true). */
  castShadow?: boolean;
  /**
   * Optional packed-RGB tint. When set, the cloned model's materials are cloned
   * (so the shared GPU material cache is never mutated) and multiplied by this
   * color — used to give stat/color variants of the SAME source GLB a distinct
   * look without authoring separate assets.
   */
  tint?: number;
  /**
   * Optional donor-clip retargeting. When set, after the rig loads (at rest,
   * before any clip plays) the donor GLB's rotation animations are retargeted
   * onto THIS rig's bones (see `retarget.ts`) and appended to the clip set under
   * the spec's name prefix, so they become resolvable by name/override like any
   * baked clip. Graceful no-op if the donor or mapped bones are missing.
   */
  retarget?: RetargetSpec;
  /**
   * Mixamo gap-fill (default ON). Humanoid rigs missing core states (idle/
   * walk/run/attack/hit/die) get them synthesized by retargeting the baked
   * Mixamo donors onto their bones. Set false for rigs that must never be
   * augmented (e.g. deliberately static props).
   */
  mixamo?: boolean;
}

/** Bone-local placement for a prop attached to a rig bone (e.g. a held gun). */
export interface AttachTransform {
  pos?: { x: number; y: number; z: number };
  euler?: { x: number; y: number; z: number };
  /** Fixed bone-LOCAL uniform scale. Ignored when `fitWorldSize` is set. */
  scale?: number;
  /**
   * Target WORLD size (longest bounding-box dimension, in voxels) for the prop.
   * When set, attach() measures the prop's native size and divides by the bone's
   * world scale so the prop renders at this real size REGARDLESS of how much the
   * host rig was scaled by `fitHeight`. `pos` is then interpreted in WORLD units
   * too (also divided out by the bone scale). This is the robust path for held
   * props — a tiny rig scaled ~89x no longer blows the gun up ~89x with it.
   */
  fitWorldSize?: number;
  /**
   * Grip point as a fraction (0..1) along the prop's LONGEST bounding-box axis
   * (0 = the min end, 1 = the max end); the other two axes grip at their bbox
   * center. When set (fitWorldSize path only), attach() recenters the prop so
   * this point lands on the bone origin (+ `pos` nudge) instead of trusting the
   * GLB's own origin — several packs (e.g. the smithy RPG weapons) were baked
   * with the origin far OUTSIDE the mesh, which otherwise floats the weapon a
   * few voxels away from the hand.
   */
  grip?: number;
}

interface PlayOptions {
  /** Loop the clip (default true). One-shots (attack/hit/die) pass false. */
  loop?: boolean;
  /** Hold the last frame when a non-looping clip finishes (default false). */
  clampWhenFinished?: boolean;
  /** Crossfade duration in seconds (default 0.22). */
  fade?: number;
  /** Playback speed multiplier (default 1). */
  timeScale?: number;
}

// Default clip-name candidates per state. Matched case-insensitively as an
// EXACT name first; if none hit, a keyword substring fallback (below) catches
// differently-named rigs. Ordered most- to least-preferred.
const DEFAULT_CANDIDATES: Record<AnimState, string[]> = {
  idle: ["Idle", "Idle_Eating", "Ready", "stand by animation", "Normal Idol", "drawnidle"],
  walk: ["Walk", "Walk_Hold", "walking animation", "Normal Walk", "walk"],
  run: ["Run", "Running", "running", "charge animation", "Charging", "Run_Hold"],
  attack: [
    "Attack",
    "Headbutt",
    "Punch",
    "attack animation",
    "Attacking",
    "close combat",
    "Flanchet Shot",
    "Idle_Attack",
  ],
  hit: ["HitRecieve", "HitReact", "hurt", "Hit", "Arrow protection"],
  die: ["Death", "die", "DIE(by shot)", "dissection", "Dissection"],
};

// The full ordered set of logical states resolved on load / clip-set swap.
const ALL_STATES: AnimState[] = ["idle", "walk", "run", "attack", "hit", "die"];

/** Normalize a node/bone name for tolerant matching: lowercase, alphanumerics
 *  only. Three's GLTFLoader strips reserved chars (e.g. "mixamorig:RightHand" →
 *  "mixamorigRightHand"), so callers can still ask for the original colon name. */
function normName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Keyword substring fallback when no candidate matched exactly.
const KEYWORDS: Record<AnimState, string[]> = {
  idle: ["idle", "stand", "ready"],
  walk: ["walk"],
  run: ["run", "charg", "sprint"],
  attack: ["attack", "punch", "headbutt", "shoot", "kick"],
  hit: ["hit", "hurt", "damage", "recieve", "react"],
  die: ["death", "die", "dead", "dissect"],
};

/** Resolve a clip for `state` from a model's clips, or null when absent. */
function resolveClip(
  state: AnimState,
  clips: THREE.AnimationClip[],
  overrides?: ClipOverrides,
): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  const candidates = [...(overrides?.[state] ?? []), ...DEFAULT_CANDIDATES[state]];
  for (const name of candidates) {
    const lc = name.toLowerCase();
    const found = clips.find((c) => c.name.toLowerCase() === lc);
    if (found) return found;
  }
  for (const kw of KEYWORDS[state]) {
    const found = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return null;
}

/**
 * One animated instance: an Object3D `group` you position/rotate, backed by an
 * AnimationMixer ticking a state-mapped action set. The model loads
 * asynchronously; until then `ready` is false and `play()` is a no-op.
 */
export class AnimatedCharacter {
  /** Outer transform: move/rotate this; its origin sits at the model's feet. */
  readonly group = new THREE.Group();

  private mixer: THREE.AnimationMixer | null = null;
  private root: THREE.Object3D | null = null;
  private actions = new Map<AnimState, THREE.AnimationAction>();
  /** Lazily-resolved actions for direct clip-by-name playback (e.g. the player's
   *  8-way directional locomotion). Value null = clip not present (cached miss). */
  private namedActions = new Map<string, THREE.AnimationAction | null>();
  private current: THREE.AnimationAction | null = null;
  private currentState: AnimState | null = null;
  /** Dedup key when the current action came from playClip (mutually exclusive
   *  with currentState — whichever path last ran nulls the other). */
  private currentName: string | null = null;
  /** Actions currently driven by the locomotion blend (idle/walk/run weighted
   *  simultaneously). Non-empty only while `blendLocomotion` is active; cleared
   *  whenever play()/playClip() switches to a discrete state. */
  private locoSet = new Set<THREE.AnimationAction>();
  private pendingState: { state: AnimState; opts: PlayOptions } | null = null;
  private disposed = false;
  private yawOffset: number;
  private limbAttachments: LimbAttachment[] = [];
  private clips: THREE.AnimationClip[] = [];
  private overrides?: ClipOverrides;
  /** Per-character cloned-and-tinted materials owned by this instance. */
  private tintedMaterials: THREE.Material[] = [];
  private attachments = new Map<string, { obj: THREE.Object3D; bone: THREE.Object3D }>();

  constructor(
    private assets: AssetManager,
    opts: CharacterOptions,
  ) {
    this.group.name = "animated-character";
    this.yawOffset = typeof opts.yawOffset === "number" ? opts.yawOffset : 0;
    this.overrides = opts.clips;
    void this.load(opts);
  }

  get ready(): boolean {
    return this.mixer !== null;
  }

  /** True when the model has a clip for `state`. */
  has(state: AnimState): boolean {
    return this.actions.has(state);
  }

  /** Limb (arm/hand/weapon) attachments sampled from the rig, for animation-
   *  coupled secondary hit-proxies. Empty until the model has loaded or when the
   *  rig has no limb bones. */
  getLimbAttachments(): LimbAttachment[] {
    return this.limbAttachments;
  }

  private async load(opts: CharacterOptions): Promise<void> {
    const { scene, animations } = await this.assets.loadGltf(opts.url);
    if (this.disposed) return;
    this.clips = animations;

    // SkeletonUtils.clone copies the bone hierarchy + rebinds skins while
    // sharing geometry/material refs — independent pose, shared GPU.
    const root = skeletonClone(scene);
    const tint = opts.tint !== undefined ? new THREE.Color(opts.tint) : null;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = opts.castShadow ?? true;
        m.frustumCulled = false; // skinned bounds drift; let the parent cull
        // Per-character tint: clone the material(s) so the shared GPU cache is
        // never mutated, then multiply the base color. Tracked for disposal.
        if (tint) {
          const apply = (src: THREE.Material): THREE.Material => {
            const c = src.clone();
            const cm = c as THREE.MeshStandardMaterial;
            if (cm.color) cm.color.multiply(tint);
            this.tintedMaterials.push(c);
            return c;
          };
          m.material = Array.isArray(m.material)
            ? m.material.map(apply)
            : apply(m.material);
        }
      }
    });

    // Auto-fit: scale so the model's height matches fitHeight, and translate so
    // the feet (bbox.min.y) rest at the group origin. `s` is a RATIO applied on
    // top of the root's existing scale (multiply, not setScalar): some rigs ship
    // a non-unit root — e.g. the Meshy "King of Pirates" scene root is the
    // Armature with an intrinsic 0.01 scale (cm bones, metre-scale geometry).
    // Since `box` is measured WITH that intrinsic scale baked in, overwriting it
    // with setScalar(s) would drop the 0.01 and render the model ~100x too large;
    // multiplying composes correctly and is a no-op-equivalent for unit-root rigs.
    //
    // CRITICAL: refresh world matrices before measuring. `SkeletonUtils.clone()`
    // leaves the cloned hierarchy's world matrices stale, and `Box3.setFromObject`
    // measures each mesh from its (here stale) `matrixWorld`. For the Meshy "King
    // of Pirates" rig — metre-scale skinned geometry under a 0.01 Armature whose
    // inverse-bind matrices cancel that 0.01 at rest — the stale read reports the
    // ~0.0187 raw box instead of the true ~1.87 skinned height, so the fit ratio
    // comes out ~100x too large and the avatar explodes the instant a clip plays.
    // Updating first makes `setFromObject` see the real rest height; unit-scale
    // rigs (box recruit / NPCs / creatures) already measure correctly, so this is
    // a no-op for them.
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (opts.fitHeight && size.y > 1e-4) {
      const s = opts.fitHeight / size.y;
      root.scale.multiplyScalar(s);
      root.position.y = -box.min.y * s;
    } else {
      root.position.y = -box.min.y;
    }
    // "auto" facing: derive the yaw that brings this rig's geometric forward
    // onto +Z from its own skeleton (shoulder/hip left-right axis) instead of
    // trusting a hardcoded per-family constant. Detection needs current world
    // matrices, which updateMatrixWorld(true) above already refreshed.
    if (opts.yawOffset === "auto") {
      this.yawOffset = detectRigFacing(root)?.yawOffset ?? 0;
    }
    root.rotation.y = this.yawOffset;

    this.root = root;
    this.group.add(root);
    this.mixer = new THREE.AnimationMixer(root);

    // Sample limb hit-proxies while the skeleton is still at rest (before any
    // clip deforms it), so the bone-local offsets are taken from the bind pose.
    this.group.updateMatrixWorld(true);
    this.limbAttachments = computeLimbAttachments(root);

    // Donor-clip retargeting: while the rig is still at REST (no clip applied
    // yet — the mixer exists but nothing is playing), copy the donor's rotation
    // animations onto this rig's bones and append them under the spec prefix so
    // they resolve by name like any baked clip. Graceful on any failure.
    if (opts.retarget) {
      try {
        const donor = await this.assets.loadGltf(opts.retarget.url);
        if (this.disposed) return;
        const extra = retargetClips(
          donor.scene,
          donor.animations,
          root,
          opts.retarget.boneByLimb,
          opts.retarget.prefix,
        );
        const have = new Set(this.clips.map((c) => c.name.toLowerCase()));
        for (const c of extra) {
          if (!have.has(c.name.toLowerCase())) this.clips.push(c);
        }
      } catch {
        // Donor unavailable — keep the rig's base clips (no pistol set).
      }
    }

    // Mixamo gap-fill: while the rig is STILL at rest, any core state the
    // model lacks a clip for is synthesized by retargeting the baked Mixamo
    // donor onto this rig's bones (see mixamo.ts). Opt-out via mixamo:false.
    // Only humanoid-resolvable rigs qualify; quadrupeds/props are untouched.
    if (opts.mixamo !== false) {
      const missing = ALL_STATES.filter((s) => !resolveClip(s, this.clips, this.overrides));
      if (missing.length > 0) {
        try {
          const extra = await mixamoClipsFor(this.assets, root, missing);
          if (this.disposed) return;
          this.clips.push(...extra);
        } catch {
          // Gap-fill is best-effort — missing states simply stay absent.
        }
      }
    }

    this.buildActions();

    // Apply whatever state was requested while loading (default: idle).
    const pending = this.pendingState ?? { state: "idle", opts: {} };
    this.pendingState = null;
    this.play(pending.state, pending.opts);
  }

  /** (Re)bind the logical state → mixer-action map from the stored source clips
   *  using the current overrides. Idempotent; called on load + clip-set swap. */
  private buildActions(): void {
    if (!this.mixer) return;
    for (const state of ALL_STATES) {
      const clip = resolveClip(state, this.clips, this.overrides);
      if (clip) this.actions.set(state, this.mixer.clipAction(clip));
    }
  }

  /** Swap the clip-name overrides at runtime (e.g. when the equipped weapon
   *  archetype changes) and re-resolve the state map, replaying the current
   *  state. Safe before load — the overrides are applied once the model is
   *  ready. */
  setClips(overrides: ClipOverrides): void {
    this.overrides = overrides;
    if (!this.mixer) return;
    const prev = this.currentState;
    this.mixer.stopAllAction();
    this.actions.clear();
    this.namedActions.clear();
    this.current = null;
    this.currentState = null;
    this.currentName = null;
    this.buildActions();
    this.play(prev ?? "idle");
  }

  /** Find a bone/node in the loaded rig by name (tolerant of GLTFLoader's
   *  reserved-char stripping). Null until loaded or when absent. */
  getBone(name: string): THREE.Object3D | null {
    if (!this.root) return null;
    const target = normName(name);
    let found: THREE.Object3D | null = null;
    this.root.traverse((o) => {
      if (found) return;
      if (normName(o.name) === target) found = o;
    });
    return found;
  }

  /** Parent `obj` to the named bone with a bone-local transform (e.g. a gun in
   *  the right hand). Replaces any previous attachment. Returns false (no-op) if
   *  the rig isn't loaded or the bone is missing, so callers can retry. */
  attach(obj: THREE.Object3D, boneName: string, t: AttachTransform = {}): boolean {
    const bone = this.getBone(boneName);
    if (!bone) return false;
    // Replace only a prior attachment ON THE SAME BONE so independent props
    // (e.g. a gun on the hand and a helmet on the head) can coexist.
    this.detachAttachment(boneName);

    if (t.fitWorldSize !== undefined) {
      // Robust path: size the prop to a real WORLD size independent of how much
      // the host rig was scaled. Measure the prop at identity, then divide both
      // the scale and the (world-space) position offset by the bone's world
      // scale so a tiny rig scaled ~89x no longer blows the gun up with it.
      obj.position.set(0, 0, 0);
      obj.quaternion.identity();
      obj.scale.setScalar(1);
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      bone.updateWorldMatrix(true, false);
      const boneScale = bone.getWorldScale(new THREE.Vector3());
      const bs = Math.abs(boneScale.x) || 1; // rigs scale uniformly
      const localScale = t.fitWorldSize / maxDim / bs;
      if (t.euler) obj.rotation.set(t.euler.x, t.euler.y, t.euler.z);
      const p = t.pos ?? { x: 0, y: 0, z: 0 };
      obj.position.set(p.x / bs, p.y / bs, p.z / bs);
      obj.scale.setScalar(localScale);
      if (t.grip !== undefined) {
        // Recenter so the grip point (a fraction along the longest bbox axis,
        // bbox-centered on the other two) lands on the bone origin + pos nudge.
        // The grip point is in the prop's native space, so rotate + scale it
        // into bone space before subtracting.
        const axis = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
        const gripPoint = box.getCenter(new THREE.Vector3());
        gripPoint[axis] = box.min[axis] + t.grip * size[axis];
        gripPoint.multiplyScalar(localScale).applyQuaternion(obj.quaternion);
        obj.position.sub(gripPoint);
      }
    } else {
      if (t.pos) obj.position.set(t.pos.x, t.pos.y, t.pos.z);
      if (t.euler) obj.rotation.set(t.euler.x, t.euler.y, t.euler.z);
      if (t.scale !== undefined) obj.scale.setScalar(t.scale);
    }

    bone.add(obj);
    this.attachments.set(boneName, { obj, bone });
    return true;
  }

  /** Remove a bone attachment (does NOT dispose it — the caller owns the prop's
   *  GPU resources). With no argument, detaches every attachment. */
  detachAttachment(boneName?: string): void {
    if (boneName === undefined) {
      for (const a of this.attachments.values()) a.bone.remove(a.obj);
      this.attachments.clear();
      return;
    }
    const a = this.attachments.get(boneName);
    if (!a) return;
    a.bone.remove(a.obj);
    this.attachments.delete(boneName);
  }

  /**
   * Crossfade to `state`. Returns the clip duration in seconds (0 when the model
   * isn't ready or lacks the clip), so callers can time one-shots. A missing
   * clip is a graceful no-op that keeps the current pose.
   */
  play(state: AnimState, opts: PlayOptions = {}): number {
    if (!this.mixer) {
      this.pendingState = { state, opts };
      return 0;
    }
    const next = this.actions.get(state);
    if (!next) return 0; // no clip for this state — keep current pose
    // Tear down any locomotion blend: pin the target at full weight, zero the
    // rest (they keep running at weight 0 so a later blend resumes seamlessly).
    if (this.locoSet.size) {
      for (const a of this.locoSet) a.setEffectiveWeight(a === next ? 1 : 0);
      this.locoSet.clear();
    }
    if (this.current === next && this.currentState === state) {
      return next.getClip().duration;
    }

    const loop = opts.loop ?? true;
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = opts.clampWhenFinished ?? !loop;
    next.timeScale = opts.timeScale ?? 1;
    next.enabled = true;
    next.setEffectiveWeight(1);

    const fade = opts.fade ?? 0.22;
    if (this.current && this.current !== next && fade > 0) {
      next.crossFadeFrom(this.current, fade, false);
    }
    next.play();
    this.current = next;
    this.currentState = state;
    this.currentName = null;
    return next.getClip().duration;
  }

  /** Whether the rig has a clip with this exact name (case-insensitive). */
  hasClip(name: string): boolean {
    const lc = name.toLowerCase();
    return this.clips.some((c) => c.name.toLowerCase() === lc);
  }

  /**
   * Crossfade to a clip by its exact NAME, bypassing the semantic-state map.
   * Used for fine-grained directional locomotion where the driver picks a
   * specific clip (e.g. an 8-way rifle strafe set) rather than idle/walk/run.
   * Returns the clip duration, or 0 when the rig isn't ready or lacks the clip
   * (a graceful no-op that keeps the current pose so callers can fall back).
   */
  playClip(name: string, opts: PlayOptions = {}): number {
    if (!this.mixer) return 0;
    const lc = name.toLowerCase();
    let action = this.namedActions.get(lc);
    if (action === undefined) {
      const clip = this.clips.find((c) => c.name.toLowerCase() === lc) ?? null;
      action = clip ? this.mixer.clipAction(clip) : null;
      this.namedActions.set(lc, action);
    }
    if (!action) return 0; // no such clip — keep current pose
    // Tear down any locomotion blend (see play()): pin target, zero the rest.
    if (this.locoSet.size) {
      const target = action;
      for (const a of this.locoSet) a.setEffectiveWeight(a === target ? 1 : 0);
      this.locoSet.clear();
    }
    if (this.current === action && this.currentName === lc) {
      return action.getClip().duration;
    }

    const loop = opts.loop ?? true;
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = opts.clampWhenFinished ?? !loop;
    action.timeScale = opts.timeScale ?? 1;
    action.enabled = true;
    action.setEffectiveWeight(1);

    const fade = opts.fade ?? 0.18;
    if (this.current && this.current !== action && fade > 0) {
      action.crossFadeFrom(this.current, fade, false);
    }
    action.play();
    this.current = action;
    this.currentName = lc;
    this.currentState = null;
    return action.getClip().duration;
  }

  /** Set the playback rate of the currently-playing action. Used to match a
   *  locomotion clip's speed to the actual ground speed so the feet stop sliding.
   *  No-op until a clip is playing; the next play()/playClip() resets it. */
  setTimeScale(scale: number): void {
    if (this.current) this.current.timeScale = scale;
  }

  /**
   * Speed-driven 1D locomotion blend (idle → walk → run) using weighted
   * SIMULTANEOUS actions instead of a hard threshold flip, so walk↔run is a
   * continuum. The blended clips' playback rate also tracks ground speed so the
   * feet stop sliding. Drive this once per frame while the avatar is moving.
   *
   * Returns false when the rig lacks BOTH a walk and a run clip (can't blend),
   * so the caller can fall back to its single-clip play()+setTimeScale path.
   *
   * @param speed     current horizontal ground speed (world units/sec)
   * @param walkSpeed speed at which the walk clip is fully weighted
   * @param runSpeed  speed at which the run clip is fully weighted
   */
  blendLocomotion(speed: number, walkSpeed: number, runSpeed: number): boolean {
    if (!this.mixer) return false;
    const idle = this.actions.get("idle") ?? null;
    const walk = this.actions.get("walk") ?? null;
    const run = this.actions.get("run") ?? null;
    // Need both poses to blend across the band; otherwise let the caller fall
    // back to a single discrete clip.
    if (!walk || !run) return false;

    const v = Math.max(0, speed);
    const ws = Math.max(0.001, walkSpeed);
    const rs = Math.max(ws + 0.001, runSpeed);
    let wi = 0;
    let ww = 0;
    let wr = 0;
    if (v <= ws) {
      const t = THREE.MathUtils.clamp(v / ws, 0, 1); // idle → walk
      wi = 1 - t;
      ww = t;
    } else {
      const t = THREE.MathUtils.clamp((v - ws) / (rs - ws), 0, 1); // walk → run
      ww = 1 - t;
      wr = t;
    }
    // Rigs without an idle clip fold idle weight into walk so a near-standstill
    // still shows the slowest available pose.
    if (!idle && wi > 0) {
      ww += wi;
      wi = 0;
    }

    // Bounded playback-rate match so the stride tracks ground speed.
    const walkRate = THREE.MathUtils.clamp(v / ws, 0.6, 1.6);
    const runRate = THREE.MathUtils.clamp(v / rs, 0.6, 1.6);

    const members: Array<[THREE.AnimationAction, number, number]> = [];
    if (idle) members.push([idle, wi, 1]);
    members.push([walk, ww, walkRate]);
    members.push([run, wr, runRate]);

    // Dominant action becomes `current` so a later one-shot (attack/hit/die)
    // crossfades from a sensible pose.
    let dominant = walk;
    let domState: AnimState = "walk";
    let domW = ww;
    if (wr > domW) {
      dominant = run;
      domState = "run";
      domW = wr;
    }
    if (idle && wi > domW) {
      dominant = idle;
      domState = "idle";
    }

    // Hand off from a non-locomotion action (a one-shot, or an idle-only state
    // set by play()): fade it out so the blend doesn't pop in over the top.
    if (this.current && !this.locoSet.has(this.current)) {
      this.current.fadeOut(0.18);
    }

    for (const [a, w, rate] of members) {
      if (!a.isRunning()) {
        a.reset();
        a.setLoop(THREE.LoopRepeat, Infinity);
        a.enabled = true;
        a.play();
      }
      a.enabled = true;
      a.timeScale = rate;
      a.setEffectiveWeight(w);
    }

    this.locoSet.clear();
    for (const [a] of members) this.locoSet.add(a);
    this.current = dominant;
    this.currentState = domState;
    this.currentName = null;
    return true;
  }

  /** Advance this character's mixer. Called by AnimationSystem.update. */
  tick(dt: number): void {
    this.mixer?.update(dt);
  }

  /** Stop the mixer, uncache its root, and remove from the scene. Shared GPU
   *  resources are owned by AssetManager and are NOT disposed here. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detachAttachment();
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.root) this.mixer.uncacheRoot(this.root);
    }
    this.actions.clear();
    this.namedActions.clear();
    this.current = null;
    this.currentName = null;
    for (const m of this.tintedMaterials) m.dispose();
    this.tintedMaterials = [];
    this.group.parent?.remove(this.group);
  }
}

/** Owns every live AnimatedCharacter and ticks their mixers each frame. */
export class AnimationSystem {
  private characters = new Set<AnimatedCharacter>();

  constructor(private assets: AssetManager) {}

  /** Create an animated character (loads asynchronously). Add `.group` to a
   *  scene/parent; drive it with `.play(state)`; free it with `.dispose()`. */
  create(opts: CharacterOptions): AnimatedCharacter {
    const c = new AnimatedCharacter(this.assets, opts);
    this.characters.add(c);
    return c;
  }

  /** Dispose and stop tracking a single character. */
  remove(c: AnimatedCharacter): void {
    if (this.characters.delete(c)) c.dispose();
  }

  /** Advance every live mixer once per frame. */
  update(dt: number): void {
    for (const c of this.characters) c.tick(dt);
  }

  dispose(): void {
    for (const c of this.characters) c.dispose();
    this.characters.clear();
  }
}
