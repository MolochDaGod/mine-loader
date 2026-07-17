/**
 * Analytic two-bone IK (shoulder → elbow → hand).
 * Headless / pure math — engine applies results to Mixamo bones after mixer update.
 *
 * Algorithm: place elbow on the plane spanned by (target-root) and pole, using
 * law of cosines so bone lengths are preserved. Clamps unreachable targets.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface TwoBoneChain {
  /** Shoulder / upper-arm origin (world) */
  root: Vec3;
  /** Current elbow (world) — used only for pole fallback */
  mid: Vec3;
  /** Hand / effector rest (world) — unused if target provided */
  end: Vec3;
  /** Upper bone length */
  lenA: number;
  /** Lower bone length */
  lenB: number;
  /** Preferred elbow side (world-space pole hint) */
  pole: Vec3;
  /** Target hand position (world) */
  target: Vec3;
}

export interface TwoBoneResult {
  /** Solved mid (elbow) world position */
  mid: Vec3;
  /** Solved end (hand) world position — clamped toward target */
  end: Vec3;
  /** Unit direction root → mid */
  dirA: Vec3;
  /** Unit direction mid → end */
  dirB: Vec3;
  /** 0..1 how fully the chain reaches (1 = on target) */
  reach: number;
}

function v(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}
function add(a: Vec3, b: Vec3): Vec3 {
  return v(a.x + b.x, a.y + b.y, a.z + b.z);
}
function sub(a: Vec3, b: Vec3): Vec3 {
  return v(a.x - b.x, a.y - b.y, a.z - b.z);
}
function scale(a: Vec3, s: number): Vec3 {
  return v(a.x * s, a.y * s, a.z * s);
}
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}
function len(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}
function norm(a: Vec3): Vec3 {
  const L = len(a) || 1;
  return scale(a, 1 / L);
}

/**
 * Solve two-bone IK. Bone lengths are preserved; target is clamped to reach.
 */
export function solveTwoBone(chain: TwoBoneChain): TwoBoneResult {
  const L1 = Math.max(1e-4, chain.lenA);
  const L2 = Math.max(1e-4, chain.lenB);
  const maxR = L1 + L2 - 1e-4;
  const minR = Math.abs(L1 - L2) + 1e-4;

  let toTarget = sub(chain.target, chain.root);
  let dist = len(toTarget);
  let reach = 1;
  if (dist > maxR) {
    toTarget = scale(norm(toTarget), maxR);
    dist = maxR;
    reach = maxR / Math.max(1e-4, len(sub(chain.target, chain.root)));
  } else if (dist < minR) {
    toTarget = scale(norm(toTarget), minR);
    dist = minR;
    reach = 0.15;
  }

  const dir = norm(toTarget);
  // Elbow bend plane: pole projected orthogonal to chain axis
  let pole = sub(chain.pole, chain.root);
  let poleOrtho = sub(pole, scale(dir, dot(pole, dir)));
  if (len(poleOrtho) < 1e-5) {
    // fallback pole from previous mid
    pole = sub(chain.mid, chain.root);
    poleOrtho = sub(pole, scale(dir, dot(pole, dir)));
  }
  if (len(poleOrtho) < 1e-5) {
    // absolute fallback — use world up / right
    const up = v(0, 1, 0);
    poleOrtho = sub(up, scale(dir, dot(up, dir)));
    if (len(poleOrtho) < 1e-5) poleOrtho = v(1, 0, 0);
  }
  const bend = norm(poleOrtho);

  // Law of cosines: angle at root between dir and upper bone
  // cos α = (L1² + dist² - L2²) / (2 L1 dist)
  const cosA = Math.max(
    -1,
    Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)),
  );
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Mid = root + L1 * (dir * cosA + bend * sinA)
  const mid = add(
    chain.root,
    add(scale(dir, L1 * cosA), scale(bend, L1 * sinA)),
  );
  const end = add(chain.root, toTarget);
  const dirA = norm(sub(mid, chain.root));
  const dirB = norm(sub(end, mid));

  return { mid, end, dirA, dirB, reach };
}

/**
 * Build a quaternion that rotates unit +Y to `dir` (Mixamo bone +Y toward child).
 * Pure — no three.js.
 */
export function quatFromYToDir(dir: Vec3): Quat {
  const d = norm(dir);
  const y = v(0, 1, 0);
  const c = dot(y, d);
  if (c > 0.99999) return { x: 0, y: 0, z: 0, w: 1 };
  if (c < -0.99999) {
    // 180° around X
    return { x: 1, y: 0, z: 0, w: 0 };
  }
  const axis = norm(cross(y, d));
  const s = Math.sqrt((1 + c) * 2);
  const invs = 1 / s;
  return {
    x: axis.x * invs,
    y: axis.y * invs,
    z: axis.z * invs,
    w: s * 0.5,
  };
}

/** Spherical linear blend of two unit quaternions (t in 0..1). */
export function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  let cosHalf = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  let bx = b.x,
    by = b.y,
    bz = b.z,
    bw = b.w;
  if (cosHalf < 0) {
    cosHalf = -cosHalf;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (cosHalf > 0.9995) {
    const x = a.x + (bx - a.x) * t;
    const y = a.y + (by - a.y) * t;
    const z = a.z + (bz - a.z) * t;
    const w = a.w + (bw - a.w) * t;
    const n = Math.hypot(x, y, z, w) || 1;
    return { x: x / n, y: y / n, z: z / n, w: w / n };
  }
  const half = Math.acos(cosHalf);
  const sinHalf = Math.sin(half);
  const rA = Math.sin((1 - t) * half) / sinHalf;
  const rB = Math.sin(t * half) / sinHalf;
  return {
    x: a.x * rA + bx * rB,
    y: a.y * rA + by * rB,
    z: a.z * rA + bz * rB,
    w: a.w * rA + bw * rB,
  };
}

/** Mixamo-style bone name candidates for the right arm chain. */
export const ARM_BONE_CANDIDATES = {
  upper: [
    "mixamorigRightArm",
    "mixamorig:RightArm",
    "RightArm",
    "mixamorigRightUpperArm",
  ],
  mid: [
    "mixamorigRightForeArm",
    "mixamorig:RightForeArm",
    "RightForeArm",
    "mixamorigRightLowerArm",
  ],
  end: ["mixamorigRightHand", "mixamorig:RightHand", "RightHand"],
} as const;

export function findNamedBone<T extends { name: string; children: T[] }>(
  root: T,
  names: readonly string[],
): T | null {
  const stack: T[] = [root];
  while (stack.length) {
    const n = stack.pop()!;
    if (names.includes(n.name)) return n;
    for (const c of n.children) stack.push(c);
  }
  return null;
}

/** Envelope weight over a strike window (seconds from start). */
export function ikWeightEnvelope(
  elapsed: number,
  blendIn: number,
  hold: number,
  blendOut: number,
  peak: number,
): number {
  if (elapsed < 0) return 0;
  if (elapsed < blendIn) return peak * (elapsed / Math.max(1e-4, blendIn));
  if (elapsed < blendIn + hold) return peak;
  const t = elapsed - blendIn - hold;
  if (t >= blendOut) return 0;
  return peak * (1 - t / Math.max(1e-4, blendOut));
}
