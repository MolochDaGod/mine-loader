/**
 * RTS unit orders — auto-harvest + auto-profession (uMMORPG NPC job feel).
 */

import type { UnitOrder, UnitOrderKind, WorkbenchJobFamily } from "./types";

const orders = new Map<string, UnitOrder>();

export function issueOrder(order: UnitOrder): void {
  orders.set(order.unitId, order);
}

export function clearOrder(unitId: string): void {
  orders.delete(unitId);
}

export function getOrder(unitId: string): UnitOrder | undefined {
  return orders.get(unitId);
}

export function allOrders(): UnitOrder[] {
  return [...orders.values()];
}

export function clearAllOrders(): void {
  orders.clear();
}

/** Stable unit id for ally slot i (must match VoxelEngine assign / tick). */
export function allyUnitId(index: number, name: string): string {
  return `ally_${index}_${name}`;
}

export function orderAutoHarvest(
  unitId: string,
  targetPos: { x: number; y: number; z: number },
  targetId?: string,
  filter?: string,
): UnitOrder {
  const o: UnitOrder = {
    unitId,
    kind: "auto_harvest",
    targetPos,
    targetId,
    filter,
    issuedAt: Date.now(),
  };
  issueOrder(o);
  return o;
}

export function orderAutoProfession(
  unitId: string,
  stationPos: { x: number; y: number; z: number },
  family?: WorkbenchJobFamily,
  stationId?: string,
): UnitOrder {
  const o: UnitOrder = {
    unitId,
    kind: "auto_profession",
    targetPos: stationPos,
    targetId: stationId,
    filter: family,
    issuedAt: Date.now(),
  };
  issueOrder(o);
  return o;
}

/** Pick nearest ally unit id from a list of candidates (simple). */
export function pickNearestUnit(
  units: { id: string; x: number; z: number }[],
  x: number,
  z: number,
): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const u of units) {
    const d = (u.x - x) ** 2 + (u.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = u.id;
    }
  }
  return best;
}

export function isActiveOrderKind(kind: UnitOrderKind): boolean {
  return kind === "auto_harvest" || kind === "auto_profession";
}
