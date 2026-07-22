/**
 * Danger Room combat parity for Mine-Loader #/play
 *
 * - Motion-Math lunge / rebound (LMB combo)
 * - God-aspect + Namma arena bosses (testable via URL)
 * - Hot-zone soft-lock: Tab · hard focus: short RMB (not R — R is ultimate)
 *
 * Test URLs:
 *   https://mine-loader.vercel.app/#/play?boss=usurper
 *   https://mine-loader.vercel.app/#/play?boss=namma
 *   https://mine-loader.vercel.app/#/play?boss=all
 *   https://mine-loader.vercel.app/#/play?danger=1&boss=soul_eater
 */

export {
  comboMotionProfile,
  ATTACK2_MOTION,
  ATTACK3_MOTION,
  type MotionProfile,
} from "./motionMath";
export { MotionDash } from "./MotionDash";
export {
  DRAGON_BOSS_KITS,
  parseBossAspect,
  parseDangerRoomQuery,
  type BossAspectId,
  type BossKit,
} from "./dragonBossKits";
export {
  GodDragonArena,
  GodDragonBoss,
  type GodDragonBossState,
} from "./GodDragonArena";
