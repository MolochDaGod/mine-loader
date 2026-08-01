import type * as THREE from "three";
import type { ModelName } from "../assets/modelCatalog";

// ---------------------------------------------------------------------------
// Strategy subsystem contracts (RTS / MOBA).
// ---------------------------------------------------------------------------
// Data-driven like the rest of the engine: units and structures are described
// by plain defs and *registered*, never wired into the engine core. The
// StrategySystem runs the simulation (selection, commands, pathfinding, combat)
// and is composed by the Engine; registered ModeDefs only ever drive it through
// the bounded `strategy` ModeController accessor. Everything here is capped and
// clamped so a mode (or future AI-authored scenario) can't run away.
// ---------------------------------------------------------------------------

export type Team = "player" | "enemy" | "neutral";

export type UnitRole = "worker" | "fighter" | "ranged" | "hero";
export type StructureRole = "base" | "tower" | "core" | "resource";

/** Caps that keep entity counts (and therefore CPU/GPU cost) bounded. */
export const UNIT_CAP = 200; // total live units across all teams
export const STRUCT_CAP = 32; // total live structures
export const MAX_ACTIONS = 6; // strategy action-bar buttons surfaced to the UI

/** A registered, data-driven unit kind. */
export interface UnitDef {
  id: string;
  label: string;
  role: UnitRole;
  maxHp: number;
  /** Move speed in world units / second. */
  speed: number;
  /** Body radius / height (world units) — drives the rendered capsule + collision. */
  radius: number;
  height: number;
  /** Attack reach (world units); 0 = non-combatant (pure worker). */
  attackRange: number;
  attackDamage: number;
  /** Seconds between attacks. */
  attackCooldown: number;
  /** Auto-engage enemies within this radius while moving/idle. */
  aggroRange: number;
  /** Base body color (further tinted by team). */
  color: number;
  /** Optional GLB model rendered for this unit (own InstancedMesh per model, so
   *  soldier/archer/hero read distinctly). Falls back to the soldier model. */
  model?: ModelName;
  /** Ranged units fire a tracer; melee flash on contact. */
  ranged?: boolean;
  /** Workers can harvest neutral resource nodes. */
  harvester?: boolean;
}

/** A registered, data-driven structure kind. */
export interface StructureDef {
  id: string;
  label: string;
  role: StructureRole;
  maxHp: number;
  /** Half-extent of the square footprint in cells (blocks pathing). */
  half: number;
  height: number;
  color: number;
  /** Defensive structures auto-fire at enemies in range. */
  attackRange?: number;
  attackDamage?: number;
  attackCooldown?: number;
  /** Resource nodes hold this much harvestable material. */
  amount?: number;
}

export type CommandKind = "idle" | "move" | "attackMove" | "attack" | "harvest";

/** Lightweight view of an entity for the mode layer (no engine internals). */
export interface EntityView {
  id: number;
  team: Team;
  hp: number;
  maxHp: number;
  alive: boolean;
  pos: THREE.Vector3;
}

/** A button surfaced on the strategy action bar (train unit / hero ability). */
export interface StrategyActionView {
  id: string;
  label: string;
  /** Optional single-key hotkey hint, e.g. "1". */
  hotkey?: string;
  enabled: boolean;
  /** Optional cost label shown on the button, e.g. "50". */
  cost?: number;
  /** 0..1 cooldown fill (1 = ready) for ability buttons. */
  ready?: number;
}

/** Screen-space drag rectangle (normalized 0..1, top-left origin) for the UI. */
export interface SelectRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Strategy-specific UI snapshot pushed into EngineState. */
export interface StrategyUiState {
  active: boolean;
  selected: number;
  selRect: SelectRect | null;
}
