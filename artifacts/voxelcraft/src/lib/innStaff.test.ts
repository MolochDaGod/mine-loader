import { describe, expect, it } from "vitest";
import {
  TABERNA_INN_STAFF,
  getInnStaff,
  innStaffNavPads,
  innStaffWorldOffset,
  isInnStaffNpcId,
  rotateInnPad,
  voxelModelForInnRace,
} from "./innStaff";

describe("innStaff", () => {
  it("has 4 vendors + travel master on elf/orc/human kits", () => {
    expect(TABERNA_INN_STAFF).toHaveLength(5);
    expect(TABERNA_INN_STAFF.every((s) => /^(human|elf|orc)$/.test(s.race))).toBe(
      true,
    );
    expect(TABERNA_INN_STAFF.filter((s) => s.travel)).toHaveLength(1);
    expect(TABERNA_INN_STAFF.map((s) => s.npcId)).toEqual([
      "innkeeper",
      "apothecary",
      "smith",
      "inn_trader",
      "stationmaster",
    ]);
  });

  it("does not collide with classic villager ids", () => {
    expect(isInnStaffNpcId("trader")).toBe(false);
    expect(isInnStaffNpcId("blacksmith")).toBe(false);
    expect(isInnStaffNpcId("inn_trader")).toBe(true);
    expect(isInnStaffNpcId("smith")).toBe(true);
  });

  it("yaw π inverts local pads so staff sit inside a door-−Z inn", () => {
    const innkeeper = getInnStaff("innkeeper")!;
    const unrot = innStaffWorldOffset(innkeeper, 0);
    const rot = innStaffWorldOffset(innkeeper, Math.PI);
    expect(unrot.dz).toBeGreaterThan(0);
    expect(rot.dz).toBeCloseTo(-innkeeper.dz);
    expect(rot.dx).toBeCloseTo(-innkeeper.dx);
  });

  it("nav pads include staff stands plus door and approach", () => {
    const pads = innStaffNavPads(0);
    expect(pads.length).toBe(TABERNA_INN_STAFF.length + 2);
    const door = rotateInnPad(0, -3, 0);
    expect(pads.some((p) => p.dz === door.dz && p.dx === door.dx)).toBe(true);
  });

  it("maps races to grudge6 kits", () => {
    expect(voxelModelForInnRace("elf")).toBe("grudge6_elf");
  });
});
