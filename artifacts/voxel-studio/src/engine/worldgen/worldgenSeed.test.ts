import { describe, it, expect } from "vitest";
import { mulberry32 } from "../generators/GeneratorRegistry";
import {
  TERRAIN,
  STRATA,
  sampleHeight,
  undergroundColor,
  treeKindFor,
  type ForestTreeKind,
} from "./Terrain";

// ---------------------------------------------------------------------------
// Seeded worldgen + altitude-banded forest zoning. Pure-math checks (no world
// build) so they stay fast; the full-realm invariants live in
// StarterRealm.test.ts, which builds at the default seed.
// ---------------------------------------------------------------------------

// Mirrors StarterRealm's production worldOptions (settlement flat r62/blend16).
const OPTS = (seed: number) => ({
  seed,
  groundLevel: TERRAIN.ground,
  hillAmp: 13,
  flats: [{ x: 0, z: 0, r: 62, blend: 16 }],
  island: { landRadius: 176, beachRadius: 200 },
});

describe("seeded terrain", () => {
  it("different seeds produce different landscapes", () => {
    let differing = 0;
    let samples = 0;
    for (let x = -160; x <= 160; x += 16)
      for (let z = -160; z <= 160; z += 16) {
        if (Math.hypot(x, z) < 80) continue; // skip the fixed settlement flat
        samples++;
        if (sampleHeight(x, z, OPTS(1)) !== sampleHeight(x, z, OPTS(2))) differing++;
      }
    expect(differing).toBeGreaterThan(samples * 0.5);
  });

  it("keeps the town flat and the ocean ring fixed across seeds", () => {
    for (const seed of [1, 2, 987654321]) {
      // Flat center pulled to ground level regardless of seed.
      expect(sampleHeight(0, 0, OPTS(seed))).toBe(TERRAIN.ground);
      // Beyond the beach ring is always seabed.
      expect(sampleHeight(0, 205, OPTS(seed))).toBe(TERRAIN.seabed);
    }
  });

  it("is deterministic for the same seed", () => {
    for (let x = -100; x <= 100; x += 25)
      expect(sampleHeight(x, 77, OPTS(42))).toBe(sampleHeight(x, 77, OPTS(42)));
  });
});

describe("seeded underground", () => {
  it("different seeds deal different ore layouts", () => {
    let differing = 0;
    for (let x = 0; x < 40; x += 2)
      for (let z = 0; z < 40; z += 2)
        if (undergroundColor(x, 5, z, 1) !== undergroundColor(x, 5, z, 2)) differing++;
    expect(differing).toBeGreaterThan(0);
  });

  it("never places lava when suppressed (settlement flats)", () => {
    for (let x = -60; x <= 60; x++)
      for (let z = -60; z <= 60; z++)
        for (let y = 1; y <= 3; y++)
          expect(undergroundColor(x, y, z, 1, true)).not.toBe(STRATA.lava);
  });
});

describe("altitude-banded tree zoning", () => {
  const rng = mulberry32(7);

  it("grows nothing on beaches/water or at/above the snow line", () => {
    for (let i = 0; i < 200; i++) {
      expect(treeKindFor(TERRAIN.sea, rng)).toBeNull();
      expect(treeKindFor(TERRAIN.sea + 1, rng)).toBeNull();
      expect(treeKindFor(TERRAIN.snowLine, rng)).toBeNull();
      expect(treeKindFor(TERRAIN.snowLine + 5, rng)).toBeNull();
    }
  });

  it("allows only sparse pines between the treeline and the snow line", () => {
    let pines = 0;
    for (let i = 0; i < 400; i++) {
      const k = treeKindFor(TERRAIN.treeLine + 2, rng);
      expect(k === null || k === "pine").toBe(true);
      if (k === "pine") pines++;
    }
    expect(pines).toBeGreaterThan(0);
    expect(pines).toBeLessThan(200); // sparse — well under half
  });

  it("grows only conifers in the pine band", () => {
    for (let i = 0; i < 200; i++)
      expect(treeKindFor(TERRAIN.pineLine + 2, rng)).toBe("pine");
  });

  it("rolls a mixed broadleaf pool in the lowlands", () => {
    const seen = new Set<ForestTreeKind>();
    for (let i = 0; i < 600; i++) {
      const k = treeKindFor(TERRAIN.ground + 1, rng);
      expect(k).not.toBeNull();
      seen.add(k!);
    }
    expect(seen.has("oak")).toBe(true);
    expect(seen.has("autumn")).toBe(true);
    expect(seen.has("golden")).toBe(true);
    expect(seen.has("pine")).toBe(true);
  });
});
