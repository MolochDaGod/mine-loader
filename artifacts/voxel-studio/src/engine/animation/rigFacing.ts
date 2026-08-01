import * as THREE from "three";
import { resolveRigMap, type RigMap } from "./rigMap";

// ---------------------------------------------------------------------------
// rigFacing.ts — perspective identification for assets and animations.
// ---------------------------------------------------------------------------
// Two long-standing sources of bugs answered in ONE place, from GEOMETRY
// instead of per-rig guesswork:
//
// 1) WHICH WAY DOES THIS RIG FACE? Every rig family ships a different forward
//    axis (Mixamo/Meshy usually -Z after GLTF import, some +Z, props anything).
//    Hardcoding yawOffset per family broke repeatedly (see replit.md history).
//    Here we derive the facing from the skeleton itself: the left→right
//    shoulder (or hip) axis plus world-up gives the body's RIGHT vector, and
//    forward = up × right (right = forward × up, the player-perspective
//    convention used across the engine).
//
// 2) WHICH WAY DOES THIS CLIP MOVE? Directional animation packs encode the
//    direction only in the FILENAME ("run backward left.fbx") — fragile. Here
//    we classify a clip's locomotion from its hips translation track expressed
//    in the RIG'S OWN frame, and its turning from the hips yaw delta — so
//    "forward/backward/left/right" always means the CHARACTER's perspective,
//    not the file author's naming mood.
//
// Pure THREE math; never imports Engine.ts.
// ---------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0);

function worldPos(root: THREE.Object3D, name: string | undefined): THREE.Vector3 | null {
  if (!name) return null;
  let found: THREE.Object3D | null = null;
  const target = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  root.traverse((o) => {
    if (!found && o.name.toLowerCase().replace(/[^a-z0-9]/g, "") === target) found = o;
  });
  return found ? (found as THREE.Object3D).getWorldPosition(new THREE.Vector3()) : null;
}

export interface RigFacing {
  /** Unit forward vector of the rig at rest, in the rig root's world frame. */
  forward: THREE.Vector3;
  /** Yaw (radians) to ADD to the model so its forward aligns with +Z — i.e.
   *  the value to pass as CharacterOptions.yawOffset. */
  yawOffset: number;
  /** How the forward was derived ("shoulders" | "hips-legs" | "none"). */
  source: "shoulders" | "hips-legs" | "none";
}

/**
 * Detect which way a humanoid rig FACES at rest, from bone geometry alone.
 * Uses the left→right shoulder axis (falls back to the left→right upper-leg
 * axis) crossed with world-up: forward = up × right. Returns null when the
 * rig lacks a resolvable left/right bone pair — callers keep their default.
 *
 * `root` must be at REST pose with world matrices current.
 */
export function detectRigFacing(root: THREE.Object3D, map?: RigMap): RigFacing | null {
  root.updateMatrixWorld(true);
  const m = map ?? resolveRigMap(root);

  let l: THREE.Vector3 | null = null;
  let r: THREE.Vector3 | null = null;
  let source: RigFacing["source"] = "none";
  const sl = worldPos(root, m.shoulderL) ?? worldPos(root, m.armL);
  const sr = worldPos(root, m.shoulderR) ?? worldPos(root, m.armR);
  if (sl && sr && sl.distanceToSquared(sr) > 1e-8) {
    l = sl;
    r = sr;
    source = "shoulders";
  } else {
    const ll = worldPos(root, m.legL);
    const lr = worldPos(root, m.legR);
    if (ll && lr && ll.distanceToSquared(lr) > 1e-8) {
      l = ll;
      r = lr;
      source = "hips-legs";
    }
  }
  if (!l || !r) return null;

  // Body right = left→right bone axis flattened to the ground plane.
  const right = new THREE.Vector3().subVectors(r, l);
  right.y = 0;
  if (right.lengthSq() < 1e-8) return null;
  right.normalize();
  // Engine convention: right = forward × up  ⇒  forward = up × right.
  const forward = new THREE.Vector3().crossVectors(UP, right).normalize();
  const yaw = Math.atan2(forward.x, forward.z); // forward's heading
  // Rotating the model by -yaw brings its forward onto +Z.
  return { forward, yawOffset: -yaw, source };
}

// ---------------------------------------------------------------------------
// Clip motion classification
// ---------------------------------------------------------------------------

export type MoveLabel =
  | "forward" | "backward" | "left" | "right"
  | "forward-left" | "forward-right" | "backward-left" | "backward-right"
  | "none";

export interface ClipMotion {
  /** Dominant travel direction from the CHARACTER's perspective. */
  move: MoveLabel;
  /** Net turning: positive = turns left (CCW seen from above). */
  turn: "left" | "right" | "none";
  /** Net horizontal distance covered by the hips over the clip (rig units). */
  distance: number;
  /** Net hips yaw change over the clip (radians, CCW positive). */
  yawDelta: number;
}

const DIAG = Math.tan((22.5 * Math.PI) / 180); // 8-way sector boundaries
const TURN_MIN = (30 * Math.PI) / 180; // below this a yaw drift isn't "a turn"

/**
 * Classify a clip's locomotion by its hips tracks, expressed in the rig's own
 * facing frame (so labels are from the character's perspective). `root` must
 * be the clip's OWN rig at rest — pass the donor scene for donor clips.
 * Returns null when the clip has no hips position track.
 */
export function classifyClipMotion(
  clip: THREE.AnimationClip,
  root: THREE.Object3D,
  map?: RigMap,
): ClipMotion | null {
  const m = map ?? resolveRigMap(root);
  if (!m.hips) return null;
  const facing = detectRigFacing(root, m);
  const hipsNorm = m.hips.toLowerCase().replace(/[^a-z0-9]/g, "");

  let pos: THREE.VectorKeyframeTrack | null = null;
  let rot: THREE.QuaternionKeyframeTrack | null = null;
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf(".");
    const node = (dot >= 0 ? t.name.slice(0, dot) : t.name)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (node !== hipsNorm) continue;
    if (t.name.endsWith(".position") && t instanceof THREE.VectorKeyframeTrack) pos = t;
    if (t.name.endsWith(".quaternion") && t instanceof THREE.QuaternionKeyframeTrack) rot = t;
  }
  if (!pos) return null;

  // Net displacement first→last key, flattened to the ground plane. (Loops
  // that return to origin have near-zero net travel and classify as "none" —
  // correct for in-place clips; treadmill clips keep their net drift.)
  const v = pos.values;
  const last = v.length - 3;
  const d = new THREE.Vector3(v[last] - v[0], 0, v[last + 2] - v[0 + 2]);

  // Hips tracks are in the hips' PARENT space; lift the displacement into the
  // root's world frame so it can be compared against the detected forward.
  const hipsObj = ((): THREE.Object3D | null => {
    let f: THREE.Object3D | null = null;
    root.traverse((o) => {
      if (!f && o.name.toLowerCase().replace(/[^a-z0-9]/g, "") === hipsNorm) f = o;
    });
    return f;
  })();
  if (hipsObj && (hipsObj as THREE.Object3D).parent) {
    const q = (hipsObj as THREE.Object3D).parent!.getWorldQuaternion(new THREE.Quaternion());
    d.applyQuaternion(q);
    d.y = 0;
  }

  const fwd = facing?.forward ?? new THREE.Vector3(0, 0, 1);
  const rightV = new THREE.Vector3().crossVectors(fwd, UP).normalize(); // right = fwd × up
  const alongF = d.dot(fwd);
  const alongR = d.dot(rightV);
  const distance = Math.hypot(alongF, alongR);

  let move: MoveLabel = "none";
  if (distance > 1e-3) {
    const f = alongF / distance;
    const r = alongR / distance;
    const fBig = Math.abs(f) > DIAG * Math.abs(r) || Math.abs(r) < 1e-6;
    const rBig = Math.abs(r) > DIAG * Math.abs(f) || Math.abs(f) < 1e-6;
    const fl = f >= 0 ? "forward" : "backward";
    const rl = r >= 0 ? "right" : "left";
    if (fBig && !rBig) move = fl;
    else if (rBig && !fBig) move = rl;
    else move = `${fl}-${rl}` as MoveLabel;
  }

  // Turning: net yaw delta of the hips rotation track.
  let yawDelta = 0;
  if (rot) {
    const rv = rot.values;
    const q0 = new THREE.Quaternion(rv[0], rv[1], rv[2], rv[3]);
    const o = rv.length - 4;
    const q1 = new THREE.Quaternion(rv[o], rv[o + 1], rv[o + 2], rv[o + 3]);
    const e0 = new THREE.Euler().setFromQuaternion(q0, "YXZ");
    const e1 = new THREE.Euler().setFromQuaternion(q1, "YXZ");
    yawDelta = e1.y - e0.y;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  }
  const turn = yawDelta > TURN_MIN ? "left" : yawDelta < -TURN_MIN ? "right" : "none";

  return { move, turn, distance, yawDelta };
}
