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
    expect(g.config?.avatarKey).toBe("box_hero");
  });
});

describe("resolvePlayerAvatar", () => {
  it("null / guest → box_hero Explorer pipeline", () => {
    const a = resolvePlayerAvatar(null);
    expect(a.pipeline).toBe("box_hero");
    expect(a.catalogKey).toBe("box_hero");
    expect(a.preferThirdPerson).toBe(true);
    expect(a.weaponStyle).toBe("sword");

    const b = resolvePlayerAvatar(guestExplorerCharacter());
    expect(b.pipeline).toBe("box_hero");
    expect(b.catalogKey).toBe("box_hero");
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

  it("prefers box_hero when race is explorer", () => {
    const ch: FleetCharacter = {
      id: "x",
      name: "Scout",
      raceId: "explorer",
      classId: "ranger",
    };
    expect(resolvePlayerAvatar(ch).pipeline).toBe("box_hero");
  });
});
