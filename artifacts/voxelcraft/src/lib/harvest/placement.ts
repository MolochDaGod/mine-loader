/**
 * Terrain Y for harvest instances — same height field as player feet.
 * Rocks/ore/trees bury the mesh bottom; fish swim in the water column;
 * animals sit on feet (bury 0).
 *
 * Keep numbers aligned with GrudgeBuilder `homeIslandNodeRules.NODE_BURY_M`.
 */
import type { HarvestKind } from "./defs";

export const KIND_BURY_M: Record<HarvestKind, number> = {
  tree: 0.38,
  ore: 0.78,
  herb: 0.08,
  crystal: 0.18,
  fishing: 0,
  scrap: 0.06,
  animal: 0,
  crop: 0.06,
  debris: 0.12,
};

export const FISH_BELOW_SURFACE_M = 1.6;
export const FISH_MIN_UNDER_SURFACE_M = 0.35;
export const FISH_MIN_ABOVE_SEABED_M = 0.45;
export const LAND_CLEARANCE_M = 0.75;
export const BIRD_ABOVE_TERRAIN_M = 8;

export function worldYForHarvestKind(
  kind: HarvestKind,
  sampleY: number,
  waterLevel: number,
): number | null {
  if (!Number.isFinite(sampleY)) return null;
  if (kind === "fishing") {
    const minY = sampleY + FISH_MIN_ABOVE_SEABED_M;
    const maxY = waterLevel - FISH_MIN_UNDER_SURFACE_M;
    if (!(maxY >= minY)) return null;
    const prefer = waterLevel - FISH_BELOW_SURFACE_M;
    return Math.min(maxY, Math.max(minY, prefer));
  }
  if (kind === "scrap") {
    // Tide line — allow beach, still sit on sample.
    return sampleY - KIND_BURY_M.scrap;
  }
  if (sampleY <= waterLevel + LAND_CLEARANCE_M) return null;
  return sampleY - (KIND_BURY_M[kind] ?? 0);
}
