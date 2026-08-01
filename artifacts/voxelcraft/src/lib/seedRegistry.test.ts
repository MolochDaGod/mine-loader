import { describe, expect, it } from "vitest";
import {
  FEATURED_SEED_DEPLOYMENTS,
  featuredSeeds,
  seedById,
  seedDeployQuery,
} from "./seedRegistry";

describe("seedRegistry", () => {
  it("has featured deployments with unique ids", () => {
    const ids = FEATURED_SEED_DEPLOYMENTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(featuredSeeds().length).toBeGreaterThanOrEqual(4);
  });

  it("seedById resolves grudge-plains", () => {
    const d = seedById("grudge-plains");
    expect(d?.seed).toBe(42);
    expect(d?.mode).toBe("seed-overworld");
  });

  it("seedDeployQuery includes mode seed chunkIdx deploymentId", () => {
    const d = seedById("sector-08-skycastle")!;
    const q = seedDeployQuery(d);
    expect(q).toContain("mode=arena-shell");
    expect(q).toContain("deploymentId=sector-08-skycastle");
    expect(q).toContain("shell=sector_08_skycastle");
  });
});
