import { describe, it, expect } from "vitest";
import {
  computeFluidFills,
  isFluid,
  WATER_FLOW_HOPS,
  LAVA_FLOW_HOPS,
  withFills,
  type FluidFill,
} from "./fluidFlow";

/** Tiny sparse world: key "x,y,z" → block type. */
function worldFrom(cells: Record<string, string | null>) {
  return (x: number, y: number, z: number): string | null => {
    const k = `${x},${y},${z}`;
    return Object.prototype.hasOwnProperty.call(cells, k) ? cells[k]! : null;
  };
}

const bounds = {
  minX: 0,
  minZ: 0,
  maxX: 16,
  maxZ: 16,
  minY: 0,
  maxY: 40,
};

describe("isFluid", () => {
  it("recognizes water and lava only", () => {
    expect(isFluid("water")).toBe(true);
    expect(isFluid("lava")).toBe(true);
    expect(isFluid("stone")).toBe(false);
    expect(isFluid(null)).toBe(false);
  });
});

describe("computeFluidFills", () => {
  it("falls water into an empty cell below a water column", () => {
    // water at (5,10,5); air at (5,9,5) just "broken"
    const get = worldFrom({
      "5,10,5": "water",
      "5,11,5": "water",
    });
    const fills = computeFluidFills(get, { x: 5, y: 9, z: 5 }, bounds);
    expect(fills.some((f) => f.x === 5 && f.y === 9 && f.z === 5 && f.type === "water")).toBe(
      true,
    );
  });

  it("spreads water horizontally into a broken side cell", () => {
    // pool: water at (4,5,5); dig stone at (5,5,5)
    const get = worldFrom({
      "4,5,5": "water",
      "4,4,5": "water",
      "4,3,5": "water",
      "4,2,5": "water",
    });
    const fills = computeFluidFills(get, { x: 5, y: 5, z: 5 }, bounds);
    expect(fills.some((f) => f.x === 5 && f.y === 5 && f.z === 5 && f.type === "water")).toBe(
      true,
    );
  });

  it("does not spread water farther than WATER_FLOW_HOPS", () => {
    // single water source at x=0, open air corridor +x
    const cells: Record<string, string | null> = { "0,5,5": "water" };
    const get = worldFrom(cells);
    const fills = computeFluidFills(get, { x: 1, y: 5, z: 5 }, bounds);
    const maxX = fills
      .filter((f) => f.y === 5 && f.z === 5 && f.type === "water")
      .reduce((m, f) => Math.max(m, f.x), 0);
    expect(maxX).toBeLessThanOrEqual(WATER_FLOW_HOPS);
    expect(fills.some((f) => f.x === WATER_FLOW_HOPS + 1 && f.y === 5)).toBe(false);
  });

  it("lava spreads less far than water", () => {
    expect(LAVA_FLOW_HOPS).toBeLessThan(WATER_FLOW_HOPS);
    const cells: Record<string, string | null> = { "0,5,5": "lava" };
    const get = worldFrom(cells);
    const fills = computeFluidFills(get, { x: 1, y: 5, z: 5 }, bounds);
    const maxX = fills
      .filter((f) => f.y === 5 && f.z === 5 && f.type === "lava")
      .reduce((m, f) => Math.max(m, f.x), 0);
    expect(maxX).toBeLessThanOrEqual(LAVA_FLOW_HOPS);
  });

  it("does not replace solid blocks", () => {
    const get = worldFrom({
      "4,5,5": "water",
      "5,5,5": "stone",
    });
    const fills = computeFluidFills(get, { x: 5, y: 6, z: 5 }, bounds);
    expect(fills.some((f) => f.x === 5 && f.y === 5 && f.z === 5)).toBe(false);
  });

  it("withFills layers proposed fluid for multi-pass reads", () => {
    const get = worldFrom({ "0,0,0": "water" });
    const fills: FluidFill[] = [{ x: 1, y: 0, z: 0, type: "water" }];
    const g2 = withFills(get, fills);
    expect(g2(0, 0, 0)).toBe("water");
    expect(g2(1, 0, 0)).toBe("water");
    expect(g2(2, 0, 0)).toBe(null);
  });
});
