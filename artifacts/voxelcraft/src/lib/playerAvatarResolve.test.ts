import { describe, expect, it } from "vitest";
import {
  GUEST_EXPLORER_ID,
  guestExplorerCharacter,
  resolvePlayerAvatar,
  defaultHeldForStyle,
} from "./playerAvatarResolve";
import type { FleetCharacter } from "./fleetCharacters";

describe("guestExplorerCharacter", () => {
  it("is a stable guest id with explorer class/race", () => {
    const g = guestExplorerCharacter("Ada");
    expect(g.id).toBe(GUEST_EXPLORER_ID);
    expect(g.raceId).toBe("explorer");
    expect(g.classId).toBe("explorer");
    expect(g.name).toBe("Ada");
    expect(g.config?.avatarKey).toBe("grudge_explorer");
  });
});

describe("resolvePlayerAvatar", () => {
  it("null / guest → GRUDOX Mixamo explorer pipeline", () => {
    const a = resolvePlayerAvatar(null);
    expect(a.pipeline).toBe("explorer_mixamo");
    expect(a.catalogKey).toBe("grudge_explorer");
    expect(a.preferThirdPerson).toBe(true);
    expect(a.weaponStyle).toBe("sword");
    expect(a.heightM).toBeGreaterThanOrEqual(1.5);
    expect(a.heightM).toBeLessThanOrEqual(2.05);

    const b = resolvePlayerAvatar(guestExplorerCharacter());
    expect(b.pipeline).toBe("explorer_mixamo");
    expect(b.catalogKey).toBe("grudge_explorer");
  });

  it("maps class to weapon style", () => {
    const mage: FleetCharacter = {
      id: "m1",
      name: "Mage",
      raceId: "human",
      classId: "wizard",
    };
    const plan = resolvePlayerAvatar(mage);
    expect(plan.weaponStyle).toBe("magic");
    expect(defaultHeldForStyle(plan.weaponStyle)).toBe("staff");
  });

  it("prefers Mixamo explorer when race is explorer", () => {
    const ch: FleetCharacter = {
      id: "x",
      name: "Scout",
      raceId: "explorer",
      classId: "ranger",
    };
    expect(resolvePlayerAvatar(ch).pipeline).toBe("explorer_mixamo");
    expect(resolvePlayerAvatar(ch).catalogKey).toBe("grudge_explorer");
  });

  it("never uses grudge6 pipeline for paper races", () => {
    for (const raceId of ["human", "orc", "elf", "dwarf", "undead", "barbarian"]) {
      const ch: FleetCharacter = {
        id: `c-${raceId}`,
        name: raceId,
        raceId,
        classId: "warrior",
        config: {
          model3d: `models/grudge6/races/WK_Characters.glb`,
          renderPipeline: "grudge6",
        },
      };
      const plan = resolvePlayerAvatar(ch);
      expect(plan.pipeline).not.toBe("grudge6" as never);
      expect(
        plan.pipeline === "box_hero" ||
          plan.pipeline === "voxel_tvs" ||
          plan.pipeline === "explorer_mixamo",
      ).toBe(true);
      expect(plan.catalogKey).not.toMatch(/grudge6/i);
      expect(plan.portraitUrl).toContain("avatarbaseraces");
      expect(plan.heightM).toBeGreaterThan(1);
    }
  });

  it("maps wk_ prefix race to human assist portrait", () => {
    const ch: FleetCharacter = {
      id: "wk1",
      name: "Knight",
      raceId: "wk_warrior",
      classId: "knight",
    };
    const plan = resolvePlayerAvatar(ch);
    expect(plan.raceId).toBe("human");
    expect(plan.pipeline).not.toBe("grudge6" as never);
    expect(plan.portraitUrl).toContain("human-portrait");
  });
});
