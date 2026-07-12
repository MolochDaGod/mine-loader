import { describe, expect, it } from "vitest";
import {
  rectFromCenter,
  approachRect,
  chooseDoorYaw,
  choosePadLevel,
  doorApproachScore,
  doorPlacement,
  footprintRect,
  MAX_FOOTPRINT_SIDE,
  planSitePrep,
  rotatedFootprint,
  rotateQuarter,
  type HeightSampler,
} from "./sitePrep";
import type { StructureMeta } from "@workspace/asset-catalog";

const WATER = 8;

/** flat world at a fixed height */
const flat =
  (h: number): HeightSampler =>
  () =>
    h;

const META: StructureMeta = {
  footprint: { w: 5, d: 7 },
  door: { side: "-z", offset: 0 },
};

describe("rotateQuarter", () => {
  it("matches the engine's THREE yaw convention (+z → +x after one turn)", () => {
    expect(rotateQuarter(0, 1, 1)).toEqual({ dx: 1, dz: 0 });
    expect(rotateQuarter(1, 0, 1)).toEqual({ dx: 0, dz: -1 });
  });
  it("four quarter turns are the identity", () => {
    expect(rotateQuarter(3, -2, 4)).toEqual({ dx: 3, dz: -2 });
  });
});

describe("rotatedFootprint", () => {
  it("swaps w/d on odd quarter turns", () => {
    expect(rotatedFootprint({ w: 5, d: 7 }, 0)).toEqual({ w: 5, d: 7 });
    expect(rotatedFootprint({ w: 5, d: 7 }, 1)).toEqual({ w: 7, d: 5 });
  });
  it("clamps hostile sizes to the hard cap", () => {
    const r = rotatedFootprint({ w: 10_000, d: 0 }, 0);
    expect(r.w).toBe(MAX_FOOTPRINT_SIDE);
    expect(r.d).toBe(1);
  });
});

describe("footprintRect", () => {
  it("covers exactly w×d cells centred on the given cell", () => {
    const r = footprintRect(10, 10, { w: 5, d: 7 }, 0);
    expect(r.x1 - r.x0 + 1).toBe(5);
    expect(r.z1 - r.z0 + 1).toBe(7);
    expect(r.x0 <= 10 && r.x1 >= 10).toBe(true);
    expect(r.z0 <= 10 && r.z1 >= 10).toBe(true);
  });
});

describe("rectFromCenter", () => {
  it("round-trips footprintRect via the rect's true centre for odd AND even footprints at every yawQ", () => {
    for (const fp of [
      { w: 7, d: 7 }, // odd/odd (building)
      { w: 20, d: 23 }, // even/odd (wood_shop)
      { w: 21, d: 12 }, // odd/even (forest_villa)
      { w: 16, d: 16 }, // even/even
    ]) {
      for (let yawQ = 0; yawQ < 4; yawQ++) {
        const rect = footprintRect(10, -4, fp, yawQ);
        // props placed by site prep store this exact centre
        const px = (rect.x0 + rect.x1 + 1) / 2;
        const pz = (rect.z0 + rect.z1 + 1) / 2;
        expect(rectFromCenter(px, pz, fp, yawQ)).toEqual(rect);
      }
    }
  });
});

describe("choosePadLevel", () => {
  it("picks the median height", () => {
    expect(choosePadLevel([10, 12, 11, 10, 10], WATER)).toBe(10);
  });
  it("never sinks below the waterline", () => {
    expect(choosePadLevel([2, 3, 4], WATER)).toBe(WATER + 1);
  });
  it("ignores out-of-world (null) samples", () => {
    expect(choosePadLevel([null, 14, null, 14, 15], WATER)).toBe(14);
  });
});

describe("doorPlacement", () => {
  it("puts a -z door on the low-z edge at yaw 0", () => {
    const d = doorPlacement(10, 10, { w: 5, d: 7 }, { side: "-z", offset: 0 }, 0);
    const rect = footprintRect(10, 10, { w: 5, d: 7 }, 0);
    expect(d.z).toBe(rect.z0);
    expect(d.dir).toEqual({ dx: 0, dz: -1 });
  });
  it("rotates the door and its facing together", () => {
    const d = doorPlacement(10, 10, { w: 5, d: 7 }, { side: "-z", offset: 0 }, 1);
    expect(d.dir).toEqual({ dx: -1, dz: 0 });
    const rect = footprintRect(10, 10, { w: 5, d: 7 }, 1);
    expect(d.x).toBe(rect.x0);
  });
});

describe("doorApproachScore", () => {
  it("prefers flat dry ground over water", () => {
    const rect = approachRect(10, 6, { dx: 0, dz: -1 }, 4, 3);
    const flatScore = doorApproachScore(flat(12), WATER, 12, rect, {
      dx: 0,
      dz: -1,
    });
    const wetScore = doorApproachScore(flat(WATER), WATER, 12, rect, {
      dx: 0,
      dz: -1,
    });
    expect(flatScore).toBeGreaterThan(0);
    expect(wetScore).toBeLessThan(0);
  });
  it("penalises cliffs in front of the door", () => {
    const rect = approachRect(10, 6, { dx: 0, dz: -1 }, 4, 3);
    const cliff: HeightSampler = () => 30; // 18 blocks above the pad
    expect(
      doorApproachScore(cliff, WATER, 12, rect, { dx: 0, dz: -1 }),
    ).toBeLessThan(0);
  });
});

describe("chooseDoorYaw", () => {
  it("turns the door away from water toward open ground", () => {
    // world: everything south (z < 8) of the site is water, north is flat land
    const heightAt: HeightSampler = (_x, z) => (z < 8 ? WATER - 2 : 12);
    const { yawQ } = chooseDoorYaw(heightAt, WATER, 10, 12, META);
    // door local side is -z; facing -z (yawQ 0) would point at the water,
    // so any other rotation must win
    expect(yawQ).not.toBe(0);
  });
  it("is deterministic on uniform terrain (lowest yaw wins ties)", () => {
    expect(chooseDoorYaw(flat(12), WATER, 10, 10, META).yawQ).toBe(0);
  });
});

describe("planSitePrep", () => {
  it("produces no fill/cut on already-flat ground (only clearance cuts)", () => {
    const plan = planSitePrep(flat(12), WATER, 20, 20, META);
    expect(plan.padY).toBe(12);
    // every change on flat ground is an air-clear above the surface
    expect(plan.changes.every((c) => c.type === null && c.y > 12)).toBe(true);
  });

  it("cuts bumps down and re-caps the surface", () => {
    const bumpy: HeightSampler = (x, z) => (x === 20 && z === 20 ? 15 : 12);
    const plan = planSitePrep(bumpy, WATER, 20, 20, META);
    expect(plan.padY).toBe(12);
    const cuts = plan.changes.filter(
      (c) => c.x === 20 && c.z === 20 && c.type === null && c.y > 12 && c.y <= 15,
    );
    expect(cuts.length).toBe(3); // 13,14,15 removed
    expect(
      plan.changes.some(
        (c) => c.x === 20 && c.z === 20 && c.y === 12 && c.type === "grass",
      ),
    ).toBe(true);
  });

  it("fills holes up to the pad with dirt and a grass cap", () => {
    const holey: HeightSampler = (x, z) => (x === 20 && z === 20 ? 9 : 12);
    const plan = planSitePrep(holey, WATER, 20, 20, META);
    const col = plan.changes.filter((c) => c.x === 20 && c.z === 20);
    expect(col.some((c) => c.y === 10 && c.type === "dirt")).toBe(true);
    expect(col.some((c) => c.y === 11 && c.type === "dirt")).toBe(true);
    expect(col.some((c) => c.y === 12 && c.type === "grass")).toBe(true);
  });

  it("skirts the pad edge where the ground drops away", () => {
    // site interior flat at 12, ground just outside drops to 9
    const rect = footprintRect(20, 20, META.footprint, 0);
    const stepped: HeightSampler = (x, z) =>
      x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1 ? 12 : 9;
    const plan = planSitePrep(stepped, WATER, 20, 20, META);
    const skirt = plan.changes.filter(
      (c) => c.x === rect.x0 - 1 && c.z === 20,
    );
    expect(skirt.some((c) => c.y === 12 && c.type === "grass")).toBe(true);
    expect(skirt.some((c) => c.y < 12 && c.type === "dirt")).toBe(true);
  });

  it("marks footprint + approach cells as occupied for scatter suppression", () => {
    const plan = planSitePrep(flat(12), WATER, 20, 20, META);
    const area =
      (plan.rect.x1 - plan.rect.x0 + 1) * (plan.rect.z1 - plan.rect.z0 + 1);
    expect(plan.cells.length).toBeGreaterThanOrEqual(area);
    expect(plan.approach).not.toBeNull();
  });

  it("covers the ENTIRE door approach corridor in plan.cells so the engine can clear/suppress obstructing props there", () => {
    const plan = planSitePrep(flat(12), WATER, 20, 20, META);
    const ap = plan.approach!;
    const cellSet = new Set(plan.cells.map((c) => `${c.x},${c.z}`));
    // every corridor cell must be occupiable (scatter suppression + clearing)
    for (let z = ap.z0; z <= ap.z1; z++)
      for (let x = ap.x0; x <= ap.x1; x++)
        expect(cellSet.has(`${x},${z}`)).toBe(true);
    // the corridor extends OUTSIDE the footprint (it's in front of the door,
    // not inside the building), so clearing only plan.rect would miss it
    const outside = [];
    for (let z = ap.z0; z <= ap.z1; z++)
      for (let x = ap.x0; x <= ap.x1; x++)
        if (x < plan.rect.x0 || x > plan.rect.x1 || z < plan.rect.z0 || z > plan.rect.z1)
          outside.push(`${x},${z}`);
    expect(outside.length).toBeGreaterThan(0);
  });

  it("respects custom cap/fill blocks (e.g. sand in deserts)", () => {
    const holey: HeightSampler = (x, z) => (x === 20 && z === 20 ? 10 : 12);
    const plan = planSitePrep(holey, WATER, 20, 20, META, {
      capType: "sand",
      fillType: "sand",
    });
    const col = plan.changes.filter(
      (c) => c.x === 20 && c.z === 20 && c.type != null,
    );
    expect(col.every((c) => c.type === "sand")).toBe(true);
  });

  it("skips out-of-world columns instead of emitting edits for them", () => {
    const edge: HeightSampler = (x, z) => (x < 0 || z < 0 ? null : 12);
    const plan = planSitePrep(edge, WATER, 1, 1, META);
    expect(plan.changes.every((c) => c.x >= 0 && c.z >= 0)).toBe(true);
  });
});
