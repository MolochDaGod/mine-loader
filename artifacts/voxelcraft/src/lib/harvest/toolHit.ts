/**
 * Tool ↔ harvestable physical interaction (pure).
 * Resolves whether a swing/ray hits a harvest collider given XYZ + orientation.
 */

import type { ToolFamily, HarvestDef } from "./defs";
import { HarvestLayer, TOOL_HIT_MASK, hasLayer } from "./layers";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface HarvestHitCandidate {
  instanceId: string;
  defId: string;
  /** World-space AABB center */
  center: Vec3;
  halfExtents: Vec3;
  layer: number;
  /** Optional facing yaw of the node (animals) */
  yaw?: number;
}

export interface ToolSwingQuery {
  /** Player eye / hand origin */
  origin: Vec3;
  /** Normalized look / swing direction */
  direction: Vec3;
  /** Max reach in world units */
  reach: number;
  /** Cosine half-angle of swing cone (e.g. 0.45 ≈ ±63°) */
  arcDot: number;
  toolFamily: ToolFamily;
  /** Bitmask of layers the tool can hit */
  layerMask?: number;
}

export interface ToolHitResult {
  instanceId: string;
  defId: string;
  distance: number;
  /** Point on AABB closest to ray */
  point: Vec3;
  /** 0..1 how centered the hit is in the swing cone */
  alignment: number;
  /** Suggested strike angle (deg) for IK / anim blend */
  strikePitchDeg: number;
  strikeYawDeg: number;
}

function len(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

function norm(v: Vec3): Vec3 {
  const L = len(v) || 1;
  return { x: v.x / L, y: v.y / L, z: v.z / L };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** Closest point on AABB to a point. */
function closestOnAabb(p: Vec3, c: Vec3, he: Vec3): Vec3 {
  return {
    x: Math.min(c.x + he.x, Math.max(c.x - he.x, p.x)),
    y: Math.min(c.y + he.y, Math.max(c.y - he.y, p.y)),
    z: Math.min(c.z + he.z, Math.max(c.z - he.z, p.z)),
  };
}

/** Ray vs AABB (slab). Returns t_enter or null. */
function rayAabb(
  origin: Vec3,
  dir: Vec3,
  c: Vec3,
  he: Vec3,
): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const axes: (keyof Vec3)[] = ["x", "y", "z"];
  for (const a of axes) {
    const o = origin[a];
    const d = dir[a];
    const min = c[a] - he[a];
    const max = c[a] + he[a];
    if (Math.abs(d) < 1e-8) {
      if (o < min || o > max) return null;
      continue;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : tmax;
}

/** Infer tool family from inventory model/id. */
export function toolFamilyFromItem(id: string, model?: string, kind?: string): ToolFamily {
  const s = `${id} ${model ?? ""} ${kind ?? ""}`.toLowerCase();
  if (/pick/.test(s)) return "pickaxe";
  if (/axe|hatchet/.test(s) && !/pick/.test(s)) return "axe";
  if (/shovel|spade/.test(s)) return "shovel";
  if (/hoe|sickle|scythe|farm/.test(s)) return "hoe";
  if (/rod|fish/.test(s)) return "rod";
  if (/knife|dagger|blade/.test(s)) return "knife";
  if (kind === "tool") return "any";
  return "hand";
}

export function toolMatchesDef(tool: ToolFamily, def: HarvestDef): boolean {
  if (def.requiredTool === "any" || def.requiredTool === "hand") {
    return tool === "hand" || tool === "any" || tool === def.requiredTool;
  }
  if (tool === "any") return true;
  if (tool === "hand" && def.requiredTool === "hand") return true;
  return tool === def.requiredTool;
}

/**
 * Pick the best harvest target in the swing cone among candidates.
 * Used by engine after collecting nearby harvest colliders.
 */
export function resolveToolHit(
  query: ToolSwingQuery,
  candidates: HarvestHitCandidate[],
): ToolHitResult | null {
  const dir = norm(query.direction);
  const mask = query.layerMask ?? TOOL_HIT_MASK;
  let best: ToolHitResult | null = null;

  for (const c of candidates) {
    if (!hasLayer(mask, c.layer) && c.layer !== 0) {
      // allow candidates that only set harvestLayer without full mask
      if (!hasLayer(c.layer, HarvestLayer.HARVESTABLE | HarvestLayer.ANIMAL | HarvestLayer.SCRAP | HarvestLayer.DEBRIS | HarvestLayer.TRIGGER)) {
        if ((c.layer & mask) === 0) continue;
      }
    }
    const t = rayAabb(query.origin, dir, c.center, c.halfExtents);
    let distance: number;
    let point: Vec3;
    if (t != null && t <= query.reach) {
      distance = t;
      point = {
        x: query.origin.x + dir.x * t,
        y: query.origin.y + dir.y * t,
        z: query.origin.z + dir.z * t,
      };
    } else {
      // cone proximity: closest AABB point within reach
      const aim = {
        x: query.origin.x + dir.x * query.reach * 0.55,
        y: query.origin.y + dir.y * query.reach * 0.55,
        z: query.origin.z + dir.z * query.reach * 0.55,
      };
      point = closestOnAabb(aim, c.center, c.halfExtents);
      const to = sub(point, query.origin);
      distance = len(to);
      if (distance > query.reach) continue;
      const nd = norm(to);
      if (dot(dir, nd) < query.arcDot) continue;
    }

    const toHit = norm(sub(point, query.origin));
    const alignment = Math.max(0, Math.min(1, (dot(dir, toHit) - query.arcDot) / (1 - query.arcDot + 1e-6)));

    const strikePitchDeg =
      (Math.asin(Math.max(-1, Math.min(1, toHit.y))) * 180) / Math.PI;
    const strikeYawDeg =
      (Math.atan2(toHit.x, toHit.z) * 180) / Math.PI;

    const score = distance - alignment * 0.75;
    if (!best || score < best.distance - best.alignment * 0.75) {
      best = {
        instanceId: c.instanceId,
        defId: c.defId,
        distance,
        point,
        alignment,
        strikePitchDeg,
        strikeYawDeg,
      };
    }
  }
  return best;
}

/** Damage per swing before profession mult (tool tier can scale later). */
export function baseSwingDamage(tool: ToolFamily, def: HarvestDef): number {
  const match = toolMatchesDef(tool, def);
  if (!match && def.requiredTool !== "hand") return 0;
  const table: Record<ToolFamily, number> = {
    hand: 8,
    axe: 22,
    pickaxe: 24,
    shovel: 18,
    hoe: 14,
    rod: 12,
    knife: 16,
    any: 15,
  };
  let dmg = table[tool] ?? 10;
  if (match) dmg *= 1.15;
  // soft targets die fast
  if (def.maxHealth <= 25) dmg = Math.max(dmg, def.maxHealth);
  return Math.round(dmg);
}
