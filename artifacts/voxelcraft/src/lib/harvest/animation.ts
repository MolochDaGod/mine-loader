/**
 * Harvest animation + destruction intelligence (data for CharacterAnimator /
 * Three.js mixers / post-processing — no Three import here).
 */

import type { HarvestDef } from "./defs";
import type { ToolHitResult } from "./toolHit";

export type HarvestAnimPhase =
  | "idle"
  | "windup"
  | "strike"
  | "hit_react"
  | "destroy"
  | "regrow"
  | "flee"; // animals

export interface IkHandHint {
  /** World-space aim point for IK hand (strike point) */
  target: { x: number; y: number; z: number };
  /** Blend 0..1 into IK during strike window */
  weight: number;
  /** Preferred elbow pole bias */
  poleSign: 1 | -1;
  /** Seconds for IK ramp */
  blendIn: number;
  blendOut: number;
  /** Live harvest instance (`hrvi_…`) this IK is bound to */
  instanceId?: string;
  /** Stable map pin (`hrvl_…`) */
  locationId?: string;
  /** 0-based successful hit on this instance (seeds debris RNG) */
  hitIndex?: number;
}

export interface ChunkBurstSpec {
  count: number;
  /** Impulse strength */
  impulse: number;
  /** Up bias */
  lift: number;
  /** Lifetime seconds before despawn */
  life: number;
  /** Use instanced debris meshes */
  instanced: boolean;
  fx: HarvestDef["anim"]["breakFx"];
}

export interface PostProcessHint {
  /** Brief chromatic / shake on heavy hits */
  impactShake: number;
  /** Bloom pulse 0..1 */
  bloomPulse: number;
  /** Particle preset */
  particles: HarvestDef["anim"]["breakFx"];
  /** Motion blur boost during destroy */
  motionBlur: number;
}

export interface HarvestAnimIntent {
  phase: HarvestAnimPhase;
  /** Player clip candidates (ordered) */
  playerClips: string[];
  /** Node clip candidates */
  nodeClips: string[];
  /** Playback rate */
  timeScale: number;
  ik?: IkHandHint;
  chunks?: ChunkBurstSpec;
  post?: PostProcessHint;
  /** Root motion suppress for player during gather */
  lockLocomotion: boolean;
}

/** Build player + node animation intent for a successful tool hit. */
export function intentForHit(
  def: HarvestDef,
  hit: ToolHitResult,
  opts: {
    remainingHealth: number;
    maxHealth: number;
    willBreak: boolean;
    instanceId?: string;
    locationId?: string;
    hitIndex?: number;
  },
): HarvestAnimIntent {
  const healthFrac = opts.remainingHealth / Math.max(1, opts.maxHealth);
  const heavy = hit.alignment > 0.65;

  const ik: IkHandHint = {
    target: hit.point,
    weight: opts.willBreak ? 0.85 : 0.55 + hit.alignment * 0.35,
    poleSign: hit.strikeYawDeg >= 0 ? 1 : -1,
    blendIn: opts.willBreak ? 0.06 : 0.05,
    blendOut: opts.willBreak ? 0.18 : 0.12,
    instanceId: opts.instanceId,
    locationId: opts.locationId,
    hitIndex: opts.hitIndex,
  };

  if (opts.willBreak) {
    return {
      phase: "destroy",
      playerClips: def.anim.playerSwing,
      nodeClips: def.anim.destroy,
      timeScale: heavy ? 1.1 : 1,
      ik,
      chunks: {
        count: def.anim.chunkCount <= 0 ? 0 : Math.max(def.anim.chunkCount, 6),
        impulse: 3.2 + hit.alignment * 2,
        lift: 2.4,
        life: 2.8,
        instanced: true,
        fx: def.anim.breakFx,
      },
      post: {
        impactShake: 0.35 + hit.alignment * 0.25,
        bloomPulse: def.anim.breakFx === "spark" ? 0.45 : 0.15,
        particles: def.anim.breakFx,
        motionBlur: 0.2,
      },
      lockLocomotion: true,
    };
  }

  return {
    phase: healthFrac < 0.35 ? "hit_react" : "strike",
    playerClips: def.anim.playerSwing,
    nodeClips: def.anim.hit?.length ? def.anim.hit : ["Hit", "Idle"],
    timeScale: 1 + hit.alignment * 0.15,
    ik,
    /** Chip burst at the IK strike — every smart chop, not only the last. */
    chunks: {
      count: 2 + Math.round(hit.alignment * 3),
      impulse: 1.4 + hit.alignment * 1.2,
      lift: 1.1,
      life: 1.35,
      instanced: true,
      fx: def.anim.breakFx,
    },
    post: {
      impactShake: 0.08 + hit.alignment * 0.1,
      bloomPulse: 0.05,
      particles: def.anim.breakFx === "none" ? "dust" : def.anim.breakFx,
      motionBlur: 0,
    },
    lockLocomotion: true,
  };
}

export function intentForIdle(def: HarvestDef): HarvestAnimIntent {
  return {
    phase: "idle",
    playerClips: [],
    nodeClips: def.anim.idle?.length ? def.anim.idle : ["Idle"],
    timeScale: 1,
    lockLocomotion: false,
  };
}

export function intentForRegrow(def: HarvestDef, stage: number): HarvestAnimIntent {
  return {
    // Regrow phases drive leaf canopy stages (plant_generation_only_leaves)
    // and moss growth on nearby rocks — see foliageGrowth / foliageGrowthShaders.
    phase: "regrow",
    playerClips: [],
    nodeClips: def.anim.idle?.length ? def.anim.idle : ["Idle", "Grow"],
    timeScale: 0.6 + stage * 0.4,
    lockLocomotion: false,
    post: {
      impactShake: 0,
      bloomPulse: 0.08,
      particles: "leaf",
      motionBlur: 0,
    },
  };
}

/** Best-practice notes for Three.js harvest VFX (consumed by docs / engine). */
export const HARVEST_PP_BEST_PRACTICES = {
  destroy: [
    "Play destroy clip in-place; strip root motion on harvestable group",
    "Spawn N debris chunks as InstancedMesh with per-instance velocity (not N Mesh)",
    "Fade debris materials via opacity; dispose geometry after life expires",
    "One-shot particles (leaf/spark/dust) parented to hit point, not camera",
    "Short camera shake ≤120ms; never stack shakes across multi-hits",
  ],
  anim: [
    "Crossfade ≤0.15s into swing; clampWhenFinished for gather one-shots",
    "IK hand only during strike window (blendIn/blendOut from intent)",
    "Match tool clip family (Axe/Pickaxe) before generic Attack fallback",
    "Animals: Hit → Death hold; disable collider on Death start",
  ],
  colliders: [
    "Keep harvest AABB slightly larger than visual for forgiving swings",
    "Disable HARVESTABLE layer on break; enable DEBRIS for 0.5s then remove",
    "Regrow: re-enable collider only at final regrow stage",
  ],
} as const;
