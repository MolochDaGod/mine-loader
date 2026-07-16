import { describe, expect, it } from "vitest";
import { computePlacementScale } from "./modelLibrary";

describe("computePlacementScale", () => {
  it("maps measured height to targetHeight (units cancel)", () => {
    // 200-unit mesh → target 2 → scale 0.01 (was broken by unitFix → scale 1)
    expect(computePlacementScale({ x: 50, y: 200, z: 50 }, { targetHeight: 2 })).toBeCloseTo(
      0.01,
      5,
    );
    // 0.02-unit mesh → target 2 → scale 100, clamped to 32
    expect(computePlacementScale({ x: 0.01, y: 0.02, z: 0.01 }, { targetHeight: 2 })).toBe(32);
  });

  it("fits structure footprint so wide buildings are not 100× on XZ", () => {
    const scale = computePlacementScale(
      { x: 500, y: 100, z: 400 },
      {
        targetHeight: 10,
        structure: { footprint: { w: 25, d: 20 }, door: { side: "-z", offset: 0 } },
      },
    );
    // height alone → 0.1; footprint → 25/500 = 0.05 (*1.02 headroom) — tighter fit
    expect(scale).toBeCloseTo(0.05 * 1.02, 5);
  });

  it("displayOnly packs normalize by max axis (mini diorama, not continent)", () => {
    const scale = computePlacementScale(
      { x: 94, y: 4, z: 118 },
      { targetHeight: 4, displayOnly: true },
    );
    // max dim 118 → scale ~4/118
    expect(scale).toBeCloseTo(4 / 118, 5);
  });
});
