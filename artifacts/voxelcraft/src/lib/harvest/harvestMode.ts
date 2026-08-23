/**
 * Harvest-mode actor state — player soft-lock + ally gather AI.
 * Extends HarvestWorld; does not replace it. No XState / second mixer.
 */

import type { HarvestDef, ToolFamily } from "./defs";
import { getHarvestDef } from "./defs";
import type { HarvestInstance } from "./world";
import { toolFamilyFromItem } from "./toolHit";
import type { HarvestCursorIntent } from "./harvestCursor";
import { cursorForTool } from "./harvestCursor";

export type HarvestActorPhase =
  | "idle"
  | "hover"
  | "soft_lock"
  | "approach"
  | "windup"
  | "strike"
  | "gather"
  | "blocked"
  | "regroup";

export interface HarvestSoftLock {
  instanceId: string;
  defId: string;
  locationId: string;
  name: string;
  pos: { x: number; y: number; z: number };
  /** World point the tool IK aims at (chest of node). */
  strikePoint: { x: number; y: number; z: number };
  kind: HarvestDef["kind"];
  requiredTool: ToolFamily;
  health: number;
  maxHealth: number;
}

export interface HarvestActorState {
  phase: HarvestActorPhase;
  lock: HarvestSoftLock | null;
  hover: HarvestSoftLock | null;
  cursor: HarvestCursorIntent;
  /** 0..1 IK toward lock / hover (equipment on harvestable). */
  ikWeight: number;
  swingCd: number;
  reason?: string;
}

export const HARVEST_SOFT_LOCK_RANGE = 8.5;
export const HARVEST_STRIKE_RANGE = 2.55;
export const HARVEST_HOVER_RANGE = 10;
export const HARVEST_DEFAULT_SOFT_LOCK = true;
export const HARVEST_ALLY_SEEK_RANGE = 32;
export const HARVEST_ALLY_STRIKE_RANGE = 2.4;
export const HARVEST_LOCK_IK_WEIGHT = 0.32;
export const HARVEST_STRIKE_IK_WEIGHT = 0.82;

export function emptyHarvestActor(): HarvestActorState {
  return {
    phase: "idle",
    lock: null,
    hover: null,
    cursor: "default",
    ikWeight: 0,
    swingCd: 0,
  };
}

export function strikePointFor(inst: HarvestInstance, def?: HarvestDef | null) {
  const off = def?.collider.offset ?? { x: 0, y: 0.9, z: 0 };
  return {
    x: inst.pos.x + (off.x ?? 0),
    y: inst.pos.y + (off.y ?? 0.9),
    z: inst.pos.z + (off.z ?? 0),
  };
}

export function softLockFromInstance(
  inst: HarvestInstance,
): HarvestSoftLock | null {
  const def = getHarvestDef(inst.defId);
  if (!def) return null;
  return {
    instanceId: inst.instanceId,
    defId: inst.defId,
    locationId: inst.locationId,
    name: def.name,
    pos: { ...inst.pos },
    strikePoint: strikePointFor(inst, def),
    kind: def.kind,
    requiredTool: def.requiredTool,
    health: inst.health,
    maxHealth: def.maxHealth,
  };
}

/** Score a node for default soft-lock: closer + more in front of the camera yaw. */
export function scoreHarvestCandidate(
  inst: HarvestInstance,
  origin: { x: number; z: number },
  yaw: number,
): number {
  const dx = inst.pos.x - origin.x;
  const dz = inst.pos.z - origin.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const facing = (dx * fx + dz * fz) / dist;
  const face = Math.max(0, facing);
  return face * 2.2 + Math.max(0, 1 - dist / HARVEST_SOFT_LOCK_RANGE);
}

export function pickDefaultSoftLock(
  nodes: HarvestInstance[],
  origin: { x: number; z: number },
  yaw: number,
  maxDist = HARVEST_SOFT_LOCK_RANGE,
): HarvestInstance | null {
  let best: HarvestInstance | null = null;
  let bestS = 0.18;
  for (const n of nodes) {
    const d = Math.hypot(n.pos.x - origin.x, n.pos.z - origin.z);
    if (d > maxDist) continue;
    const s = scoreHarvestCandidate(n, origin, yaw);
    if (s > bestS) {
      bestS = s;
      best = n;
    }
  }
  return best;
}

export function cycleHarvestLock(
  nodes: HarvestInstance[],
  origin: { x: number; z: number },
  currentId: string | null,
  dir: 1 | -1,
): HarvestInstance | null {
  const living = [...nodes].sort((a, b) => {
    const da = Math.hypot(a.pos.x - origin.x, a.pos.z - origin.z);
    const db = Math.hypot(b.pos.x - origin.x, b.pos.z - origin.z);
    return da - db;
  });
  if (living.length === 0) return null;
  let idx = currentId
    ? living.findIndex((n) => n.instanceId === currentId)
    : -1;
  if (idx < 0) idx = dir > 0 ? -1 : 0;
  idx = (idx + dir + living.length) % living.length;
  return living[idx] ?? null;
}

export function playerSwingClips(def: HarvestDef | null | undefined): string[] {
  const swings = def?.anim.playerSwing ?? [];
  if (swings.length) return swings;
  return ["Gather", "Attack", "Axe", "Pickaxe"];
}

export function toolIdForFilter(filter?: string): string {
  const filt = (filter ?? "").toLowerCase();
  if (
    filt.includes("ore") ||
    filt.includes("stone") ||
    filt.includes("rock") ||
    filt.includes("mine") ||
    filt.includes("crystal")
  ) {
    return "iron_pickaxe";
  }
  if (
    filt.includes("herb") ||
    filt.includes("scrap") ||
    filt.includes("bush") ||
    filt.includes("flower") ||
    filt.includes("crop")
  ) {
    return "hand";
  }
  if (filt.includes("hoe") || filt.includes("farm")) return "iron_hoe";
  if (filt.includes("shovel") || filt.includes("dirt")) return "iron_shovel";
  return "iron_axe";
}

export function cursorForHarvestLock(
  lock: HarvestSoftLock | null,
  heldToolId: string,
): HarvestCursorIntent {
  if (!lock) return "default";
  const held = toolFamilyFromItem(heldToolId);
  if (lock.requiredTool !== "any" && lock.requiredTool !== "hand") {
    if (held !== "any" && held !== lock.requiredTool) return "denied";
  }
  return cursorForTool(lock.requiredTool);
}

export interface TickPlayerHarvestInput {
  hudHarvest: boolean;
  autoHarvest: boolean;
  origin: { x: number; z: number };
  yaw: number;
  heldToolId: string;
  nodes: HarvestInstance[];
  hoverId?: string | null;
  lockId?: string | null;
  defaultSoftLock?: boolean;
  dt: number;
  swingCd: number;
}

export function tickPlayerHarvest(
  input: TickPlayerHarvestInput,
): HarvestActorState {
  const state = emptyHarvestActor();
  state.swingCd = Math.max(0, input.swingCd - input.dt);
  if (!input.hudHarvest) {
    state.cursor = "combat";
    return state;
  }

  const byId = (id: string | null | undefined) =>
    id ? input.nodes.find((n) => n.instanceId === id) ?? null : null;

  const hoverInst = byId(input.hoverId);
  const lockedInst =
    byId(input.lockId) ??
    (input.defaultSoftLock !== false
      ? pickDefaultSoftLock(input.nodes, input.origin, input.yaw)
      : null);

  state.hover = hoverInst ? softLockFromInstance(hoverInst) : null;
  state.lock = lockedInst ? softLockFromInstance(lockedInst) : null;

  const focus = state.hover ?? state.lock;
  state.cursor = cursorForHarvestLock(focus, input.heldToolId);

  if (!focus) {
    state.phase = "idle";
    return state;
  }

  const dist = Math.hypot(
    focus.pos.x - input.origin.x,
    focus.pos.z - input.origin.z,
  );
  if (state.cursor === "denied") {
    state.phase = "blocked";
    state.reason = `Need ${focus.requiredTool}`;
    state.ikWeight = 0.12;
    return state;
  }

  state.ikWeight =
    dist <= HARVEST_STRIKE_RANGE
      ? HARVEST_LOCK_IK_WEIGHT
      : HARVEST_LOCK_IK_WEIGHT * 0.55;

  if (dist > HARVEST_STRIKE_RANGE) {
    state.phase = input.autoHarvest ? "approach" : "soft_lock";
    return state;
  }
  if (input.autoHarvest) {
    state.phase = state.swingCd > 0 ? "windup" : "strike";
    state.ikWeight = HARVEST_STRIKE_IK_WEIGHT;
    return state;
  }
  state.phase = state.hover ? "hover" : "soft_lock";
  return state;
}

export interface TickAllyHarvestInput {
  origin: { x: number; z: number };
  target?: HarvestInstance | null;
  filter?: string;
  attackCd: number;
  followPlayer: boolean;
  playerDist: number;
  followDist: number;
}

export interface AllyHarvestIntent {
  phase: HarvestActorPhase;
  walkTo: { x: number; z: number } | null;
  swing: boolean;
  clips: string[];
  toolId: string;
  faceYaw?: number;
}

export function tickAllyHarvest(input: TickAllyHarvestInput): AllyHarvestIntent {
  const toolId = toolIdForFilter(input.filter);
  if (!input.target) {
    if (input.followPlayer && input.playerDist > input.followDist) {
      return {
        phase: "regroup",
        walkTo: null,
        swing: false,
        clips: ["Run"],
        toolId,
      };
    }
    return {
      phase: "idle",
      walkTo: null,
      swing: false,
      clips: ["Idle"],
      toolId,
    };
  }
  const def = getHarvestDef(input.target.defId);
  const dist = Math.hypot(
    input.target.pos.x - input.origin.x,
    input.target.pos.z - input.origin.z,
  );
  const faceYaw =
    -Math.atan2(
      input.target.pos.z - input.origin.z,
      input.target.pos.x - input.origin.x,
    ) +
    Math.PI / 2;
  if (dist > HARVEST_ALLY_STRIKE_RANGE) {
    return {
      phase: "approach",
      walkTo: { x: input.target.pos.x, z: input.target.pos.z },
      swing: false,
      clips: ["Run", "SwordRun"],
      toolId,
      faceYaw,
    };
  }
  if (input.attackCd > 0) {
    return {
      phase: "windup",
      walkTo: null,
      swing: false,
      clips: ["Idle"],
      toolId,
      faceYaw,
    };
  }
  return {
    phase: "strike",
    walkTo: null,
    swing: true,
    clips: playerSwingClips(def),
    toolId,
    faceYaw,
  };
}
