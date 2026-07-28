/**
 * shipCatalog ↔ raft tier bridge
 *
 * GrudgeBuilder `shipCatalog.ts` owns lobby/RTS ship sizes (rowboat → galleon).
 * Mine-Loader raft tiers own playable watercraft progression.
 * This module is the SSOT map so craft unlocks and stats stay aligned.
 *
 * Keep in sync with GrudgeBuilder/shared/definitions/shipCatalog.ts labels/stats.
 */

import type { RaftTierId } from "./raftUpgrade";
import { getRaftTier, type RaftTier } from "./raftUpgrade";

/** Fleet ship size keys (mirror GrudgeBuilder ShipSize). */
export type FleetShipSize = "rowboat" | "sloop" | "galleon" | "warship" | "frigate" | "manOWar";

export interface FleetShipStats {
  size: FleetShipSize;
  label: string;
  shipClass: string;
  cannonSlots: number;
  crewCap: number;
  maxHp: number;
  oceanSpeed: number;
  /** Prefer these modelCatalog / prop keys in voxel play */
  voxelModelKeys: string[];
  /** Raft tier that unlocks this class (craft progression) */
  unlocksFromRaft?: RaftTierId;
}

/**
 * Production bridge table — play uses voxel models; economy uses fleet sizes.
 */
export const FLEET_SHIP_BRIDGE: FleetShipStats[] = [
  {
    size: "rowboat",
    label: "Rowboat",
    shipClass: "sloop",
    cannonSlots: 0,
    crewCap: 2,
    maxHp: 30,
    oceanSpeed: 4,
    voxelModelKeys: ["rowboat", "home_raft", "raft"],
    unlocksFromRaft: "home_raft",
  },
  {
    size: "sloop",
    label: "Sloop",
    shipClass: "sloop",
    cannonSlots: 1,
    crewCap: 5,
    maxHp: 80,
    oceanSpeed: 6.5,
    voxelModelKeys: ["dock_boat", "boat", "raft_sails", "raft_chest"],
    unlocksFromRaft: "raft_sails",
  },
  {
    size: "galleon",
    label: "Galleon",
    shipClass: "galleon",
    cannonSlots: 2,
    crewCap: 10,
    maxHp: 200,
    oceanSpeed: 5.5,
    voxelModelKeys: ["raft_cannon", "upgraded_raft"],
    unlocksFromRaft: "raft_cannon",
  },
  {
    size: "warship",
    label: "Warship",
    shipClass: "warship",
    cannonSlots: 3,
    crewCap: 16,
    maxHp: 320,
    oceanSpeed: 5,
    voxelModelKeys: ["upgraded_raft"],
    unlocksFromRaft: "upgraded_raft",
  },
];

const BY_SIZE = new Map(FLEET_SHIP_BRIDGE.map((s) => [s.size, s]));
const BY_VOXEL = new Map<string, FleetShipStats>();
for (const s of FLEET_SHIP_BRIDGE) {
  for (const k of s.voxelModelKeys) BY_VOXEL.set(k, s);
}

export function fleetShipBySize(size: FleetShipSize): FleetShipStats | undefined {
  return BY_SIZE.get(size);
}

export function fleetShipForVoxelModel(key: string | undefined): FleetShipStats | undefined {
  if (!key) return undefined;
  return BY_VOXEL.get(key);
}

/**
 * Effective boat performance: raft tier base × fleet class scale.
 * Call when mounting so sloop/galleon-mapped craft feel stronger.
 */
export function resolveWatercraftStats(propKey: string | undefined): {
  turnRate: number;
  maxSpeed: number;
  accel: number;
  sitY: number;
  cannonSlots: number;
  maxHp: number;
  fleetSize: FleetShipSize | null;
  label: string;
} {
  const raft: RaftTier | undefined = propKey ? getRaftTier(propKey) : undefined;
  const fleet = fleetShipForVoxelModel(propKey);
  const baseTurn = raft?.turnRate ?? 1.4;
  const baseSpd = raft?.maxSpeed ?? fleet?.oceanSpeed ?? 6;
  const baseAccel = raft?.accel ?? 6;
  const sitY = raft?.sitY ?? 0.55;
  // Slight boost when fleet class is higher than starter rowboat
  const classBoost =
    fleet?.size === "warship"
      ? 1.15
      : fleet?.size === "galleon"
        ? 1.1
        : fleet?.size === "sloop"
          ? 1.05
          : 1;
  return {
    turnRate: baseTurn * (fleet ? 1 : 1),
    maxSpeed: baseSpd * classBoost,
    accel: baseAccel * classBoost,
    sitY,
    cannonSlots: fleet?.cannonSlots ?? (raftHasCannon(propKey) ? 1 : 0),
    maxHp: fleet?.maxHp ?? 40,
    fleetSize: fleet?.size ?? null,
    label: fleet?.label ?? raft?.name ?? propKey ?? "Craft",
  };
}

function raftHasCannon(key: string | undefined): boolean {
  if (!key) return false;
  if (key === "boat" || key === "dock_boat" || key === "upgraded_raft" || key === "raft_cannon")
    return true;
  const t = getRaftTier(key);
  return !!t?.modules.includes("cannon");
}

/** Next fleet ship size after current raft unlock. */
export function nextFleetUnlock(currentRaftId: string): FleetShipStats | null {
  const order: RaftTierId[] = [
    "home_raft",
    "raft_sails",
    "raft_chest",
    "raft_cannon",
    "upgraded_raft",
  ];
  const idx = order.indexOf(currentRaftId as RaftTierId);
  if (idx < 0) return FLEET_SHIP_BRIDGE[0] ?? null;
  for (const s of FLEET_SHIP_BRIDGE) {
    if (!s.unlocksFromRaft) continue;
    const ui = order.indexOf(s.unlocksFromRaft);
    if (ui === idx + 1) return s;
  }
  return null;
}
