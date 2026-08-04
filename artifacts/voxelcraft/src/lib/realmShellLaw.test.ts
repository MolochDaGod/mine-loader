import { describe, expect, it } from "vitest";
import {
  collidersFromHeightSamples,
  isMultiMapPack,
  isRealmShellModel,
  REALM_SHELL_FILL,
  realmOceanWaterSpec,
  shellFitScaleToChunk,
  shellPadColliders,
} from "./realmShellLaw";
import { VOXEL_SIZE_M } from "./worldScale";
import {
  buildIslandWorldFile,
  ISLAND_BIOME_KITS,
  type IslandArchetype,
} from "./islandSeeds";

describe("realmShellLaw", () => {
  it("flags multi-map packs and single realm shells", () => {
    expect(isMultiMapPack("chicken_gun_islands")).toBe(true);
    expect(isMultiMapPack("islands_pack")).toBe(true);
    expect(isMultiMapPack("turtle_event")).toBe(true);
    expect(isMultiMapPack("tropical_island")).toBe(false);

    expect(isRealmShellModel("pirate_test_island")).toBe(true);
    expect(isRealmShellModel("sector_02_tropical")).toBe(true);
    expect(isRealmShellModel("palm")).toBe(false);
  });

  it("fits shell XZ to CHUNK × VOXEL_SIZE_M × fill", () => {
    const chunk = 128;
    // Diorama: 12 m wide after targetHeight scale → must upscale toward ~105 m
    const s = shellFitScaleToChunk(12, 10, chunk);
    const target = chunk * VOXEL_SIZE_M * REALM_SHELL_FILL;
    expect(s * 12).toBeCloseTo(target, 0);
    // Giant mesh → downscale
    const s2 = shellFitScaleToChunk(800, 600, chunk);
    expect(s2 * 800).toBeCloseTo(target, 0);
  });

  it("ocean water covers most of the seed window", () => {
    const w = realmOceanWaterSpec(128, () => 0.5);
    expect(w.w).toBeGreaterThanOrEqual(80);
    expect(w.l).toBeGreaterThanOrEqual(80);
    expect(w.depth).toBeGreaterThan(10);
  });

  it("pad colliders are walkable AABBs", () => {
    const cols = shellPadColliders({
      idPrefix: "t",
      center: { x: 64, y: 48, z: 64 },
      width: 100,
      depth: 100,
      surfaceY: 49,
      thickness: 5,
    });
    expect(cols).toHaveLength(1);
    expect(cols[0]!.size.x).toBe(100);
    expect(cols[0]!.pos.y + cols[0]!.size.y / 2).toBeCloseTo(49, 5);
  });

  it("height samples produce colliders", () => {
    const cols = collidersFromHeightSamples("h", [
      { x: 1, y: 10, z: 2 },
      { x: 4, y: 11, z: 5 },
    ]);
    expect(cols.length).toBe(2);
    expect(cols[0]!.kind).toBe("collider");
  });
});

describe("islandSeeds × realm shell law", () => {
  const ARCH: IslandArchetype[] = [
    "home",
    "mountain",
    "volcanic",
    "tropical",
    "plains",
    "boss",
    "event",
  ];

  it("never uses multi-map packs as biome shells", () => {
    for (const a of ARCH) {
      expect(isMultiMapPack(ISLAND_BIOME_KITS[a].shellModel)).toBe(false);
    }
  });

  it("builds zero full-map shell props + real voxel water bay", () => {
    for (const a of ARCH) {
      const file = buildIslandWorldFile({ archetype: a, seed: 99001 });
      const shells = (file.scene.props ?? []).filter((p) =>
        isRealmShellModel(p.model),
      );
      expect(shells.length).toBe(0);
      expect(file.scene.map?.kind).toBe("arena");
      const water =
        file.scene.map?.kind === "arena" ? file.scene.map.water : null;
      expect(water).toBeTruthy();
      // Water bay is large enough to swim, not a 4×4 puddle
      expect((water!.w ?? 0) * (water!.l ?? 0)).toBeGreaterThanOrEqual(200);
      expect(file.scene.spawn).toBeTruthy();
    }
  });
});
