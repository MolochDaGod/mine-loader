/**
 * Player locomotion state machine — SSOT for CharacterAnimator base clips.
 *
 * Controllers (WASD + jump/swim/climb/dodge) produce physics each frame;
 * this module maps that state → ordered clip candidates + foot-sync timescale.
 * Keeps explorer / box_hero / grudge6 bipeds on one animation graph.
 *
 * Used by VoxelEngine.updatePlayerAvatar for every #/play mode (survival,
 * islands, boss arenas, dungeons, co-op rooms).
 */

export type LocoState =
  | "idle"
  | "walk"
  | "run"
  | "swim"
  | "jump"
  | "fall"
  | "climb"
  | "dodge"
  | "aim"
  | "aim_move"
  | "dead";

export type LocoInput = {
  /** Horizontal speed (m/s) from playVel XZ */
  speed: number;
  speedSq: number;
  onGround: boolean;
  inWater: boolean;
  dead: boolean;
  /** Mid-dodge / roll timer active */
  dodging: boolean;
  /** Wall climb latch */
  climbing: boolean;
  /** Vertical velocity (for jump vs fall) */
  velY: number;
  /** Bow/gun ADS or hard-lock aiming */
  aiming: boolean;
  /** Ranged weapon held */
  ranged: boolean;
  /** Sprint input held */
  sprinting?: boolean;
};

export type LocoResolve = {
  state: LocoState;
  /** Ordered CharacterAnimator.setBase candidates (first available wins) */
  baseClips: string[];
  /** Nominal clip ground speed for setBaseTimeScale */
  nominalSpeed: number;
  /** Playback rate = clamp(speed / nominal, min, max) when moving */
  timeScale: number;
};

const WALK_THRESH = 0.6;
const RUN_THRESH = 45; // speed² — matches existing engine (~6.7 m/s)
const JUMP_VY = 1.2;
const FALL_VY = -1.5;

/**
 * Resolve locomotion state + clip list from controller physics.
 * Pure — safe to unit-test without Three.js.
 */
export function resolvePlayerLocomotion(input: LocoInput): LocoResolve {
  if (input.dead) {
    return {
      state: "dead",
      baseClips: ["Idle"],
      nominalSpeed: 5,
      timeScale: 1,
    };
  }

  if (input.dodging) {
    return {
      state: "dodge",
      baseClips: ["Dodge", "Run", "Walk", "Idle"],
      nominalSpeed: 9,
      timeScale: 1,
    };
  }

  if (input.climbing) {
    return {
      state: "climb",
      baseClips: ["Climb", "Walk", "Idle"],
      nominalSpeed: 3,
      timeScale: locoTimeScale(input.speed, 3),
    };
  }

  if (input.inWater) {
    return {
      state: "swim",
      baseClips: ["Swim", "Walk", "Idle"],
      nominalSpeed: 4,
      timeScale: locoTimeScale(input.speed, 4),
    };
  }

  // Airborne: prefer Jump on ascent, Fall/Idle on descent (clip may be Idle)
  if (!input.onGround) {
    if (input.velY > JUMP_VY) {
      return {
        state: "jump",
        baseClips: ["Jump", "Fall", "Idle"],
        nominalSpeed: 5,
        timeScale: 1,
      };
    }
    if (input.velY < FALL_VY) {
      return {
        state: "fall",
        baseClips: ["Fall", "Jump", "Idle"],
        nominalSpeed: 5,
        timeScale: 1,
      };
    }
  }

  // Ranged aim / soft-lock: keep body in aim idle or slow aim walk
  if (input.ranged && input.aiming) {
    if (input.speedSq > WALK_THRESH) {
      return {
        state: "aim_move",
        baseClips: ["RifleRun", "Walk", "BowAim", "Idle"],
        nominalSpeed: 5,
        timeScale: locoTimeScale(input.speed, 5),
      };
    }
    return {
      state: "aim",
      baseClips: ["BowAim", "RifleIdle", "Idle"],
      nominalSpeed: 5,
      timeScale: 1,
    };
  }

  if (input.ranged && input.speedSq > WALK_THRESH) {
    const run = input.speedSq > RUN_THRESH || input.sprinting;
    return {
      state: run ? "run" : "walk",
      baseClips: run
        ? ["RifleRun", "Run", "Walk"]
        : ["Walk", "RifleRun", "Run"],
      nominalSpeed: run ? 9 : 5,
      timeScale: locoTimeScale(input.speed, run ? 9 : 5),
    };
  }

  if (input.ranged && input.speedSq <= WALK_THRESH) {
    return {
      state: "idle",
      baseClips: ["RifleIdle", "BowAim", "Idle"],
      nominalSpeed: 5,
      timeScale: 1,
    };
  }

  // Melee / unarmed biped locomotion
  if (input.speedSq > RUN_THRESH || (input.sprinting && input.speedSq > WALK_THRESH)) {
    return {
      state: "run",
      baseClips: ["Run", "SwordRun", "Walk"],
      nominalSpeed: 9,
      timeScale: locoTimeScale(input.speed, 9),
    };
  }
  if (input.speedSq > WALK_THRESH) {
    return {
      state: "walk",
      baseClips: ["Walk", "Run", "SwordRun"],
      nominalSpeed: 5,
      timeScale: locoTimeScale(input.speed, 5),
    };
  }

  return {
    state: "idle",
    baseClips: ["Idle", "SwordIdle"],
    nominalSpeed: 5,
    timeScale: 1,
  };
}

/** Foot-sync playback rate — clamps skate/moonwalk extremes. */
export function locoTimeScale(
  speed: number,
  nominal: number,
  min = 0.6,
  max = 1.8,
): number {
  if (!(nominal > 0) || speed < 0.5) return 1;
  const t = speed / nominal;
  return Math.max(min, Math.min(max, t));
}

/** Thresholds exported for tests / engine parity. */
export const LOCO_THRESH = {
  walk: WALK_THRESH,
  runSq: RUN_THRESH,
  jumpVy: JUMP_VY,
  fallVy: FALL_VY,
} as const;
