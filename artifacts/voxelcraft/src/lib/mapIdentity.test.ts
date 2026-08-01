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
});
