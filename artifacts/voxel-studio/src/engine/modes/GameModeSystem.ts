import type * as THREE from "three";
import type { CreatureSystem } from "../creatures/CreatureSystem";
import type { CombatSystem } from "../combat/CombatSystem";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { ModeRegistry } from "./ModeRegistry";
import type { SpawnDirector } from "./SpawnDirector";
import type { StrategySystem } from "../strategy/StrategySystem";
import type { RpgSystem } from "../rpg/RpgSystem";
import { MAX_ACTIONS, type StrategyActionView } from "../strategy/types";
import { BOUND_XZ } from "../core/constants";
import {
  type ModeController,
  type ModeDef,
  type ModeInfo,
  type ModePhase,
  type ModeResourceView,
  type ModeStatus,
  type Objective,
  type TimerMode,
  emptyModeStatus,
} from "./types";

// ---------------------------------------------------------------------------
// Game-mode system — the lifecycle state machine and the ModeController impl.
// ---------------------------------------------------------------------------
// Drives one active ModeDef through idle -> playing -> won/lost, advances its
// timer, and exposes a bounded controller to its hooks. It owns no rendering
// and never imports Engine.ts; the engine composes it and hands it small
// closures (score/health access, a phase-change hook). Discrete changes call
// `onChange` to push fresh UI state; the live timer rides the engine's periodic
// state push so we don't re-render every frame.
// ---------------------------------------------------------------------------

const MAX_OBJECTIVES = 8;
const MAX_RESOURCES = 8;
const MAX_WAVES = 50;
const DEFAULT_RESOURCE_COLOR = "#4a9eff";

function clampNum(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export interface GameModeDeps {
  registry: ModeRegistry;
  spawner: SpawnDirector;
  creatures: CreatureSystem;
  combat: CombatSystem;
  effects: EffectsSystem;
  strategy: StrategySystem;
  rpg: RpgSystem;
  spawnNpc: (defId: string, x?: number, z?: number) => void;
  clearNpcs: () => void;
  centerCamera: (x: number, z: number) => void;
  playerPos: () => THREE.Vector3 | null;
  getScore: () => number;
  addScore: (n: number) => void;
  getHealth: () => number;
  damagePlayer: (n: number) => void;
  setTimeOfDay: (t: number) => void;
  onChange: () => void;
  onPhaseChange?: (phase: ModePhase) => void;
}

export class GameModeSystem implements ModeController {
  private phase: ModePhase = "idle";
  private def: ModeDef | null = null;
  private defId: string | null = null;
  private diff = 0.5;

  private objectives: Objective[] = [];
  private resources: ModeResourceView[] = [];

  private timerMode: TimerMode = "none";
  private timeRemaining = 0;
  private timeElapsed = 0;

  private waveNum = 0;
  private waves = 1;
  private resultMessage = "";

  private actionViews: StrategyActionView[] = [];
  private actionQueue: string[] = [];

  constructor(private readonly deps: GameModeDeps) {}

  // controller surface -------------------------------------------------------
  get creatures(): CreatureSystem {
    return this.deps.creatures;
  }
  get combat(): CombatSystem {
    return this.deps.combat;
  }
  get spawner(): SpawnDirector {
    return this.deps.spawner;
  }
  get effects(): EffectsSystem {
    return this.deps.effects;
  }
  get strategy(): StrategySystem {
    return this.deps.strategy;
  }
  get rpg(): RpgSystem {
    return this.deps.rpg;
  }
  spawnNpc(defId: string, x?: number, z?: number): void {
    this.deps.spawnNpc(defId, x, z);
  }
  clearNpcs(): void {
    this.deps.clearNpcs();
  }
  get difficulty(): number {
    return this.diff;
  }
  get wave(): number {
    return this.waveNum;
  }
  get totalWaves(): number {
    return this.waves;
  }

  playerPos(): THREE.Vector3 | null {
    return this.deps.playerPos();
  }
  getHealth(): number {
    return this.deps.getHealth();
  }
  damagePlayer(n: number): void {
    const v = clampNum(n, 0, 1e4);
    if (v <= 0) return;
    this.deps.damagePlayer(v);
  }
  setTimeOfDay(t: number): void {
    this.deps.setTimeOfDay(clampNum(t, 0, 1));
  }

  defineObjective(id: string, label: string, goal: number): void {
    if (this.objectives.length >= MAX_OBJECTIVES) return;
    if (this.objectives.some((o) => o.id === id)) return;
    const g = Math.max(1, clampNum(goal, 1, 1e6));
    this.objectives.push({ id, label, current: 0, goal: g, done: false });
    this.deps.onChange();
  }
  setObjectiveProgress(id: string, current: number): void {
    const o = this.objectives.find((x) => x.id === id);
    if (!o) return;
    const c = clampNum(Math.round(current), 0, o.goal);
    if (c === o.current) return;
    o.current = c;
    o.done = c >= o.goal;
    this.deps.onChange();
  }
  completeObjective(id: string): void {
    const o = this.objectives.find((x) => x.id === id);
    if (!o || o.done) return;
    o.current = o.goal;
    o.done = true;
    this.deps.onChange();
  }

  defineResource(r: {
    key: string;
    label: string;
    value: number;
    max: number;
    color?: string;
  }): void {
    if (this.resources.length >= MAX_RESOURCES) return;
    if (this.resources.some((x) => x.key === r.key)) return;
    const max = Math.max(1, clampNum(r.max, 1, 1e6));
    this.resources.push({
      key: r.key,
      label: r.label,
      value: clampNum(r.value, 0, max),
      max,
      color: r.color ?? DEFAULT_RESOURCE_COLOR,
    });
    this.deps.onChange();
  }
  setResource(key: string, value: number): void {
    const r = this.resources.find((x) => x.key === key);
    if (!r) return;
    const v = clampNum(value, 0, r.max);
    if (v === r.value) return;
    r.value = v;
    this.deps.onChange();
  }
  adjustResource(key: string, delta: number): void {
    const r = this.resources.find((x) => x.key === key);
    if (!r) return;
    this.setResource(key, r.value + delta);
  }
  getResource(key: string): number {
    return this.resources.find((x) => x.key === key)?.value ?? 0;
  }

  startCountdown(seconds: number): void {
    this.timerMode = "down";
    this.timeRemaining = Math.max(0, clampNum(seconds, 0, 36000));
    this.timeElapsed = 0;
  }
  startStopwatch(): void {
    this.timerMode = "up";
    this.timeElapsed = 0;
    this.timeRemaining = 0;
  }
  timeLeft(): number {
    return this.timerMode === "down" ? this.timeRemaining : Infinity;
  }
  elapsed(): number {
    return this.timeElapsed;
  }

  setTotalWaves(n: number): void {
    this.waves = Math.max(1, clampNum(Math.round(n), 1, MAX_WAVES));
  }
  nextWave(): number {
    this.waveNum = Math.min(this.waves, this.waveNum + 1);
    this.deps.onChange();
    return this.waveNum;
  }

  addScore(n: number): void {
    const v = clampNum(Math.round(n), -1e6, 1e6);
    if (v === 0) return;
    this.deps.addScore(v);
    this.deps.onChange();
  }
  getScore(): number {
    return this.deps.getScore();
  }

  aliveCreatures(): number {
    return this.deps.creatures.count;
  }

  // strategy -----------------------------------------------------------------
  setActions(views: StrategyActionView[]): void {
    const next = views.slice(0, MAX_ACTIONS);
    // Skip the UI push when nothing visibly changed (called every frame by modes).
    if (sameActions(next, this.actionViews)) return;
    this.actionViews = next;
    this.deps.onChange();
  }
  consumeActions(): string[] {
    if (this.actionQueue.length === 0) return [];
    const out = this.actionQueue;
    this.actionQueue = [];
    return out;
  }
  /** Engine entry point: the player triggered an action-bar button / hotkey. */
  enqueueAction(id: string): void {
    if (this.phase !== "playing") return;
    if (this.actionQueue.length >= 32) return;
    this.actionQueue.push(id);
  }
  centerCamera(x: number, z: number): void {
    // Mode-driven input: clamp to finite, in-world coords like the other mutators.
    const cx = Number.isFinite(x) ? Math.max(-BOUND_XZ, Math.min(BOUND_XZ, x)) : 0;
    const cz = Number.isFinite(z) ? Math.max(-BOUND_XZ, Math.min(BOUND_XZ, z)) : 0;
    this.deps.centerCamera(cx, cz);
  }

  win(message?: string): void {
    if (this.phase !== "playing") return;
    this.phase = "won";
    this.resultMessage = message ?? "Victory";
    this.deps.onPhaseChange?.("won");
    this.deps.onChange();
  }
  lose(message?: string): void {
    if (this.phase !== "playing") return;
    this.phase = "lost";
    this.resultMessage = message ?? "Defeat";
    this.deps.onPhaseChange?.("lost");
    this.deps.onChange();
  }

  // lifecycle ----------------------------------------------------------------
  list(): ModeDef[] {
    return this.deps.registry.list();
  }
  info(): ModeInfo[] {
    return this.list().map((m) => ({
      id: m.id,
      label: m.label,
      description: m.description,
    }));
  }

  start(id: string, difficulty = 0.5): boolean {
    const def = this.deps.registry.get(id);
    if (!def) return false;
    this.teardownActive();
    this.deps.spawner.reset();
    this.def = def;
    this.defId = def.id;
    this.diff = clampNum(difficulty, 0, 1);
    this.objectives = [];
    this.resources = [];
    this.timerMode = "none";
    this.timeRemaining = 0;
    this.timeElapsed = 0;
    this.waveNum = 0;
    this.waves = 1;
    this.resultMessage = "";
    this.actionViews = [];
    this.actionQueue = [];
    this.phase = "playing";
    try {
      def.setup(this);
    } catch {
      /* a misbehaving mode must not leave the engine in a half-started state */
    }
    this.deps.onPhaseChange?.("playing");
    this.deps.onChange();
    return true;
  }

  restart(): boolean {
    if (!this.defId) return false;
    return this.start(this.defId, this.diff);
  }

  stop(): void {
    if (this.phase === "idle" && !this.def) return;
    this.teardownActive();
    this.deps.spawner.reset();
    this.def = null;
    this.defId = null;
    this.objectives = [];
    this.resources = [];
    this.timerMode = "none";
    this.waveNum = 0;
    this.waves = 1;
    this.resultMessage = "";
    this.actionViews = [];
    this.actionQueue = [];
    this.phase = "idle";
    this.deps.onChange();
  }

  private teardownActive(): void {
    if (this.def?.teardown) {
      try {
        this.def.teardown(this);
      } catch {
        /* a misbehaving mode must not break the engine */
      }
    }
  }

  update(dt: number): void {
    if (this.phase !== "playing" || !this.def) return;
    if (this.timerMode === "down") {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    } else if (this.timerMode === "up") {
      this.timeElapsed += dt;
    }
    try {
      this.def.update(this, dt);
    } catch {
      /* swallow mode errors so a bad rule can't crash the loop */
    }
  }

  status(): ModeStatus {
    if (!this.def) return emptyModeStatus();
    const timer =
      this.timerMode === "down"
        ? Math.ceil(this.timeRemaining)
        : this.timerMode === "up"
          ? Math.floor(this.timeElapsed)
          : -1;
    return {
      phase: this.phase,
      modeId: this.defId,
      modeLabel: this.def.label,
      timer,
      timerMode: this.timerMode,
      wave: this.waveNum,
      totalWaves: this.waves,
      objectives: this.objectives.map((o) => ({ ...o })),
      resources: this.resources.map((r) => ({ ...r })),
      score: this.deps.getScore(),
      resultMessage: this.resultMessage,
      actions: this.actionViews.map((a) => ({ ...a })),
    };
  }
}

/** Cheap structural equality so per-frame setActions() doesn't spam onChange. */
function sameActions(a: StrategyActionView[], b: StrategyActionView[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.label !== y.label ||
      x.enabled !== y.enabled ||
      x.cost !== y.cost ||
      x.hotkey !== y.hotkey ||
      x.ready !== y.ready
    ) {
      return false;
    }
  }
  return true;
}
