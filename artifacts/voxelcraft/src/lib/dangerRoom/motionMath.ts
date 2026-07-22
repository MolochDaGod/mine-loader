/**
 * Motion-Math (MM) — dangerroom / GrudgeBuilder parity.
 * 100 MM units = 1 metre of body displacement.
 */

export const MM_TO_M = 0.01;

export interface MotionProfile {
  peak: number;
  settle?: number;
  impactAt: number;
}

/** Z: lunge-through + rebound (+100 → −50) */
export const ATTACK2_MOTION: MotionProfile = {
  peak: 100,
  settle: -50,
  impactAt: 0.45,
};

/** X: retreat poke (−50) */
export const ATTACK3_MOTION: MotionProfile = {
  peak: -50,
  impactAt: 0.5,
};

export const COMBO_ADVANCE_MM = 55;

export function mmToMetres(mm: number): number {
  return mm * MM_TO_M;
}

export function profileToMetres(profile: MotionProfile): {
  peakM: number;
  settleM: number;
} {
  const peakM = profile.peak * MM_TO_M;
  const settleM = (profile.settle ?? profile.peak) * MM_TO_M;
  return { peakM, settleM };
}

/** Combo stage → MM profile (dangerroom cycle) */
export function comboMotionProfile(stage: number): MotionProfile {
  if (stage <= 0) return { peak: COMBO_ADVANCE_MM, impactAt: 0.5 };
  if (stage === 1) return ATTACK2_MOTION;
  return ATTACK3_MOTION;
}

export function dashDurationForClip(clipDur: number, fallback = 0.24): number {
  if (clipDur > 0) {
    return Math.min(0.5, Math.max(0.18, clipDur * 0.7));
  }
  return fallback;
}
