import { describe, expect, it } from "vitest";
import {
  FEATURED_SEED_DEPLOYMENTS,
  featuredSeeds,
  seedById,
  seedDeployQuery,
  worldFileFromDeployment,
} from "./seedRegistry";

describe("seedRegistry", () => {
  it("has featured deployments with unique ids and unique overworld seeds", () => {
    const ids = FEATURED_SEED_DEPLOYMENTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(featuredSeeds().length).toBeGreaterThanOrEqual(4);
    const overworldSeeds = FEATURED_SEED_DEPLOYMENTS.filter(
      (d) => d.mode === "seed-overworld",
    ).map((d) => d.seed);
    expect(new Set(overworldSeeds).size).toBe(overworldSeeds.length);
    for (const id of ["mc-survival-plains", "mc-mine-rail", "mc-coastal-drowned"]) {
      expect(seedById(id)?.id).toBe(id);
    }
  });

  it("seedById resolves grudge-plains", () => {
    const d = seedById("grudge-plains");
    expect(d?.seed).toBe(42);
    expect(d?.mode).toBe("seed-overworld");
  });

  it("worldFileFromDeployment is playable", () => {
    const plains = worldFileFromDeployment(seedById("grudge-plains")!);
    expect(plains.world.seed).toBe(42);
    expect(plains.scene).toBeTruthy();
    const trop = worldFileFromDeployment(seedById("sector-02-tropical")!);
    expect(trop.world.seed).toBe(50194);
    expect(trop.scene).toBeTruthy();
  });

  it("seedDeployQuery includes mode seed chunkIdx deploymentId", () => {
    const d = seedById("sector-08-skycastle")!;
    const q = seedDeployQuery(d);
    expect(q).toContain("mode=arena-shell");
    expect(q).toContain("deploymentId=sector-08-skycastle");
    expect(q).toContain("shell=sector_08_skycastle");
  });
});
