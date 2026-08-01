import { describe, expect, it } from "vitest";
import {
  SECTOR_SHELL_BY_INDEX,
  mapIdentityFor,
  sectorMapIdentity,
} from "./mapIdentity";

describe("mapIdentity — no duplicate sector shells", () => {
  it("assigns 9 unique sector shells", () => {
    const shells = Object.values(SECTOR_SHELL_BY_INDEX);
    expect(shells).toHaveLength(9);
    expect(new Set(shells).size).toBe(9);
  });

  it("sector identities use those shells and differ by seed", () => {
    const a = sectorMapIdentity(2);
    const b = sectorMapIdentity(6);
    expect(a.shellModel).toBe("sector_02_tropical");
    expect(b.shellModel).toBe("sector_06_beach");
    expect(a.shellModel).not.toBe(b.shellModel);
    // water footprints should not be identical for different seeds
    const wa = JSON.stringify(a.waterOffset);
    const wb = JSON.stringify(b.waterOffset);
    expect(wa === wb).toBe(false);
  });

  it("same seed + shell is deterministic", () => {
    const x = mapIdentityFor(42, "sector_03_lowpoly");
    const y = mapIdentityFor(42, "sector_03_lowpoly");
    expect(x).toEqual(y);
  });

  it("default hostiles are at least 1 (combat loop)", () => {
    for (let s = 1; s < 20; s++) {
      const id = mapIdentityFor(s * 97, "sector_03_lowpoly");
      expect(id.hostiles).toBeGreaterThanOrEqual(1);
    }
  });

  it("every sector has at least 1 hostile", () => {
    for (let i = 1; i <= 9; i++) {
      expect(sectorMapIdentity(i).hostiles).toBeGreaterThanOrEqual(1);
    }
  });

  it("explicit hostiles: 0 still allowed (lobby)", () => {
    const lobby = mapIdentityFor(11001, "lobby_hub_island", { hostiles: 0 });
    expect(lobby.hostiles).toBe(0);
  });
});
