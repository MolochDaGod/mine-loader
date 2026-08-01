import type * as THREE from "three";
import type { CreatureSystem } from "../creatures/CreatureSystem";
import type { CombatSystem } from "../combat/CombatSystem";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { SpawnDirector } from "./SpawnDirector";
import type { StrategySystem } from "../strategy/StrategySystem";
import type { StrategyActionView } from "../strategy/types";
import type { RpgSystem } from "../rpg/RpgSystem";
import type { CameraRigId } from "../camera/types";

// ---------------------------------------------------------------------------
// Game-mode framework contracts.
// ---------------------------------------------------------------------------
// Like blocks/generators/tools/creatures, a game mode is described by data +
// two lifecycle hooks (setup/update) and is *registered*, never wired into the
// engine core. A mode never imports Engine.ts: it only ever touches the bounded
// `ModeController` handed to its hooks, which in turn drives the SpawnDirector,
// CreatureSystem and CombatSystem. This keeps the dependency arrow one-way
// (Engine -> modes) and keeps every mode's effect on the world capped/bounded.
// ---------------------------------------------------------------------------

export type ModePhase = "idle" | "playing" | "won" | "lost";

/**
 * Optional bespoke battlefield a mode wants instead of the sandbox island.
 * "flat" = level checkered field (top-down strategy), "arena" = walled combat
 * pit, "wilderness" = open organic terrain. The themed battlefields are
 * highly-detailed authored set-pieces (orc lava arena, pirate stone fortress,
 * stormy skull-king, primeval dino basin, frost citadel, dragon spire). Omit
 * to play on the current world.
 * Builders live in `worldgen/Arenas.ts`; the Engine swaps terrain in/out.
 */
export type ModeTerrain =
  | "flat"
  | "arena"
  | "wilderness"
  | "orc-arena"
  | "pirate-fortress"
  | "skull-king"
  | "dino-jungle"
  | "frost-citadel"
  | "dragon-spire";

export type TimerMode = "down" | "up" | "none";

/** A single trackable goal surfaced on the HUD. */
export interface Objective {
  id: string;
  label: string;
  current: number;
  goal: number;
  done: boolean;
}

/** A custom mode resource (e.g. lives, energy) surfaced as a HUD bar. */
export interface ModeResourceView {
  key: string;
  label: string;
  value: number;
  max: number;
  color: string;
}

/** Serializable snapshot the engine pushes into `EngineState` for the UI. */
export interface ModeStatus {
  phase: ModePhase;
  modeId: string | null;
  modeLabel: string;
  /** Rounded seconds (remaining for "down", elapsed for "up", -1 when unused). */
  timer: number;
  timerMode: TimerMode;
  wave: number;
  totalWaves: number;
  objectives: Objective[];
  resources: ModeResourceView[];
  score: number;
  resultMessage: string;
  /** Strategy action-bar buttons (train unit / hero ability); empty for FPS modes. */
  actions: StrategyActionView[];
}

/** Lightweight descriptor used to populate the mode-selection UI. */
export interface ModeInfo {
  id: string;
  label: string;
  description: string;
}

// ---------------------------------------------------------------------------
// The bounded surface a mode's hooks are allowed to use. Every mutator clamps
// its input so a registered (or future AI-authored) mode can't run away.
// ---------------------------------------------------------------------------
export interface ModeController {
  readonly creatures: CreatureSystem;
  readonly combat: CombatSystem;
  readonly spawner: SpawnDirector;
  /** Shared transient-VFX registry (burst/impact/flash/tracer) for telegraphs. */
  readonly effects: EffectsSystem;
  /** The RTS/MOBA simulation (units/structures/selection/commands/pathfinding). */
  readonly strategy: StrategySystem;
  /** The RPG spatial layer: loot drops + chest containers + walk-over pickup. */
  readonly rpg: RpgSystem;
  /** Difficulty scalar in [0,1] chosen when the mode started. */
  readonly difficulty: number;
  readonly wave: number;
  readonly totalWaves: number;

  /** Live player capsule center, or null when not in play. */
  playerPos(): THREE.Vector3 | null;
  getHealth(): number;
  /** Deal `n` damage to the player (bounded): starvation, hazards, boss attacks. */
  damagePlayer(n: number): void;
  /** Drive the day/night lighting. t in [0,1]: 0/1 = midnight, 0.5 = noon. */
  setTimeOfDay(t: number): void;

  // objectives ---------------------------------------------------------------
  defineObjective(id: string, label: string, goal: number): void;
  setObjectiveProgress(id: string, current: number): void;
  completeObjective(id: string): void;

  // resources ----------------------------------------------------------------
  defineResource(r: {
    key: string;
    label: string;
    value: number;
    max: number;
    color?: string;
  }): void;
  setResource(key: string, value: number): void;
  adjustResource(key: string, delta: number): void;
  getResource(key: string): number;

  // timer --------------------------------------------------------------------
  startCountdown(seconds: number): void;
  startStopwatch(): void;
  timeLeft(): number;
  elapsed(): number;

  // waves --------------------------------------------------------------------
  setTotalWaves(n: number): void;
  nextWave(): number;

  // score --------------------------------------------------------------------
  addScore(n: number): void;
  getScore(): number;

  // helpers ------------------------------------------------------------------
  aliveCreatures(): number;

  // npcs ---------------------------------------------------------------------
  /** Spawn a talkable NPC of `defId` (optionally at world x,z) — RPG quest-givers. */
  spawnNpc(defId: string, x?: number, z?: number): void;
  /** Remove every NPC (used by RPG mode teardown). */
  clearNpcs(): void;

  // strategy -----------------------------------------------------------------
  /** Set the strategy action-bar buttons surfaced to the UI (capped). */
  setActions(views: StrategyActionView[]): void;
  /** Drain the queued action ids the player triggered since the last call. */
  consumeActions(): string[];
  /** Recenter the strategic camera on a world XZ point (e.g. hero respawn). */
  centerCamera(x: number, z: number): void;

  // outcomes -----------------------------------------------------------------
  win(message?: string): void;
  lose(message?: string): void;
}

/** A registered, data-driven game mode. */
export interface ModeDef {
  id: string;
  label: string;
  description: string;
  /**
   * How this mode is played. "fps" (default) enters the first-person play state;
   * "strategy" enters the top-down strategic state (no pointer lock, pointer
   * drives unit selection/commands).
   */
  view?: "fps" | "strategy";
  /** Camera rig to enter on start (e.g. "thirdPerson" for RPG). Defaults per view. */
  camera?: CameraRigId;
  /**
   * Bespoke battlefield to build when the mode starts (swapping out the sandbox
   * island, which is restored on exit). Omit to play on the current world (RPG).
   */
  terrain?: ModeTerrain;
  /** Called once when the mode starts: define objectives/timer/waves and seed spawns. */
  setup(ctl: ModeController): void;
  /** Called each frame while playing: run rules and decide win/lose. */
  update(ctl: ModeController, dt: number): void;
  /** Optional cleanup when the mode stops. */
  teardown?(ctl: ModeController): void;
}

export function emptyModeStatus(): ModeStatus {
  return {
    phase: "idle",
    modeId: null,
    modeLabel: "",
    timer: -1,
    timerMode: "none",
    wave: 0,
    totalWaves: 1,
    objectives: [],
    resources: [],
    score: 0,
    resultMessage: "",
    actions: [],
  };
}
