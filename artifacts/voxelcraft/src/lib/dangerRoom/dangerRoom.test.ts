import { describe, it, expect } from "vitest";
import {
  parseBossAspect,
  parseDangerRoomQuery,
  comboMotionProfile,
  DRAGON_BOSS_KITS,
} from "./index";

describe("dangerRoom query + kits", () => {
  it("parses boss aspects and aliases", () => {
    expect(parseBossAspect("usurper")).toBe("usurper");
    expect(parseBossAspect("leviathan")).toBe("namma");
    expect(parseBossAspect("void")).toBe("soul_eater");
    expect(parseBossAspect("all")).toBe("all");
    expect(parseBossAspect("nope")).toBeNull();
  });

  it("parses hash-router query", () => {
    const r = parseDangerRoomQuery("#/play?boss=namma", "");
    expect(r.boss).toBe("namma");
    expect(r.danger).toBe(true);
  });

  it("has full kit set", () => {
    expect(Object.keys(DRAGON_BOSS_KITS)).toContain("terror_bringer");
    expect(DRAGON_BOSS_KITS.namma.hotZones.length).toBeGreaterThan(2);
  });

  it("cycles combo MM profiles", () => {
    expect(comboMotionProfile(0).peak).toBe(55);
    expect(comboMotionProfile(1).settle).toBe(-50);
    expect(comboMotionProfile(2).peak).toBe(-50);
  });
});
