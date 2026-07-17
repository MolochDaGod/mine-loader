/**
 * Collision / raycast layers for harvest content.
 *
 * Three.js raycasts don't have bitmasks natively — we encode layers as
 * `userData.harvestLayer` + `userData.layers` bitmask so tools, world,
 * animals, and UI stay separable. Compatible with future Rapier bitmasks.
 */

/** Bit flags — keep power-of-two. */
export const HarvestLayer = {
  NONE: 0,
  /** Static world terrain / authored box colliders */
  WORLD: 1 << 0,
  /** Living harvest nodes (trees, ore, herbs) */
  HARVESTABLE: 1 << 1,
  /** Tool swing volume (player held tool collider) */
  TOOL: 1 << 2,
  /** Fauna (hunt / scare / trap) */
  ANIMAL: 1 << 3,
  /** Beach scrap / wash-up piles */
  SCRAP: 1 << 4,
  /** Destructible debris after break (chunk mesh pieces) */
  DEBRIS: 1 << 5,
  /** Player capsule (for animal AI / tool self-hit filter) */
  PLAYER: 1 << 6,
  /** Trigger volumes (regrow zones, fishing spots) */
  TRIGGER: 1 << 7,
} as const;

export type HarvestLayerName = keyof typeof HarvestLayer;

/** What a harvesting tool ray/swing may hit. */
export const TOOL_HIT_MASK =
  HarvestLayer.HARVESTABLE |
  HarvestLayer.ANIMAL |
  HarvestLayer.SCRAP |
  HarvestLayer.DEBRIS;

/** World static + harvestables (movement collision). */
export const MOVE_COLLIDE_MASK =
  HarvestLayer.WORLD | HarvestLayer.HARVESTABLE | HarvestLayer.SCRAP;

/** AI sight / path blockers. */
export const AI_BLOCK_MASK =
  HarvestLayer.WORLD | HarvestLayer.HARVESTABLE | HarvestLayer.PLAYER;

export function layerName(bit: number): HarvestLayerName | "UNKNOWN" {
  for (const [k, v] of Object.entries(HarvestLayer)) {
    if (v === bit) return k as HarvestLayerName;
  }
  return "UNKNOWN";
}

export function hasLayer(mask: number, layer: number): boolean {
  return (mask & layer) !== 0;
}

/** Attach layer metadata for Three.js Object3D.userData. */
export function harvestUserData(opts: {
  layer: number;
  instanceId?: string;
  locationId?: string;
  defId?: string;
  collide?: boolean;
}): Record<string, unknown> {
  return {
    harvestLayer: opts.layer,
    layers: opts.layer,
    harvestInstanceId: opts.instanceId ?? null,
    harvestLocationId: opts.locationId ?? null,
    harvestDefId: opts.defId ?? null,
    harvestCollide: opts.collide !== false,
  };
}
