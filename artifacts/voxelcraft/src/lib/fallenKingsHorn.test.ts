import { describe, expect, it } from "vitest";
import {
  FALLEN_KINGS_HORN_ID,
  activateHorn,
  completeBossRun,
  entitiesInAoe,
  failBossRun,
  isFallenKingsHorn,
  markBossSlain,
  defaultProgress,
  biomeForRealm,
  hornChestChance,
} from "./fallenKingsHorn";
import { emptyScene } from "./editorTypes";

describe("fallenKingsHorn", () => {
  it("identifies the horn id", () => {
    expect(isFallenKingsHorn(FALLEN_KINGS_HORN_ID)).toBe(true);
    expect(isFallenKingsHorn("apple")).toBe(false);
  });

  it("AOE includes nearby entities only", () => {
    const center = { x: 0, y: 0, z: 0 };
    const ids = entitiesInAoe(center, 8, [
      { id: "a", pos: { x: 1, y: 0, z: 1 } },
      { id: "b", pos: { x: 20, y: 0, z: 0 } },
    ]);
    expect(ids).toEqual(["a"]);
  });

  it("activateHorn places portal + active run", () => {
    const { progress, portal } = activateHorn({
      progress: defaultProgress(),
      pos: { x: 10, y: 49, z: 12 },
      realmIndex: 0,
      returnSeed: 1,
      returnChunkIdx: 3,
      returnTod: 12,
      returnScene: emptyScene(),
    });
    expect(progress.portals).toHaveLength(1);
    expect(portal.status).toBe("boss_pending");
    expect(progress.activeRun?.portalId).toBe(portal.id);
  });

  it("completeBossRun links portal and advances realm", () => {
    const { progress } = activateHorn({
      progress: defaultProgress(),
      pos: { x: 0, y: 1, z: 0 },
      realmIndex: 0,
      returnSeed: 7,
      returnChunkIdx: 3,
      returnTod: 6,
      returnScene: emptyScene(),
    });
    const slain = markBossSlain(progress);
    const done = completeBossRun(slain);
    expect(done).not.toBeNull();
    expect(done!.newRealmIndex).toBe(1);
    expect(done!.progress.portals[0]!.status).toBe("realm_linked");
    expect(done!.progress.activeRun).toBeNull();
  });

  it("failBossRun clears active run without linking", () => {
    const { progress } = activateHorn({
      progress: defaultProgress(),
      pos: { x: 0, y: 1, z: 0 },
      realmIndex: 0,
      returnSeed: 1,
      returnChunkIdx: 3,
      returnTod: 0,
      returnScene: emptyScene(),
    });
    const failed = failBossRun(progress);
    expect(failed.activeRun).toBeNull();
    expect(failed.portals[0]!.status).toBe("boss_pending");
  });

  it("biomes cycle and chest chance rises with realm", () => {
    expect(biomeForRealm(0)).toBe("plains");
    expect(hornChestChance(true, 5)).toBeGreaterThan(hornChestChance(false, 0));
  });
});
