import { describe, it, expect } from "vitest";
import {
  CHARACTER_ERA_POLICIES,
  APP_ROSTER_FETCH_ERAS,
  characterListPathsForEra,
  fourSlotSceneOutline,
  getEraPolicy,
  isFleetEra,
} from "./characterEras";
import { mergeEraRosters, mapCharacter, fourSlotRoster } from "./fleetCharacters";

describe("character eras policy", () => {
  it("defines 4 slots for every system", () => {
    for (const p of Object.values(CHARACTER_ERA_POLICIES)) {
      expect(p.slotCount).toBe(4);
      expect(p.sceneKey.length).toBeGreaterThan(4);
    }
  });

  it("marks flare as independent (no fleet postgres)", () => {
    expect(CHARACTER_ERA_POLICIES.flare.independent).toBe(true);
    expect(CHARACTER_ERA_POLICIES.flare.storage).toBe("independent_api");
    expect(CHARACTER_ERA_POLICIES.warlords.storage).toBe("fleet_postgres");
  });

  it("voxel shares warlords for display union", () => {
    const v = getEraPolicy("voxel");
    expect(v.shareFrom).toContain("warlords");
    expect(v.shareFrom).toContain("voxel");
  });

  it("mine-loader fetch order prefers warlords then voxel", () => {
    expect(APP_ROSTER_FETCH_ERAS[0]).toBe("warlords");
    expect(APP_ROSTER_FETCH_ERAS).toContain("voxel");
  });

  it("four-slot scene outline is stable", () => {
    const o = fourSlotSceneOutline("voxel");
    expect(o.slots).toBe(4);
    expect(o.era).toBe("voxel");
    expect(o.actions.empty).toBe("create");
  });

  it("isFleetEra narrows", () => {
    expect(isFleetEra("warlords")).toBe(true);
    expect(isFleetEra("flare")).toBe(false);
  });

  it("builds era list paths", () => {
    const paths = characterListPathsForEra("warlords");
    expect(paths[0]).toContain("era=warlords");
  });
});

describe("merge + four slots", () => {
  it("merges eras by id preferring first batch", () => {
    const a = [
      mapCharacter({ id: "1", name: "A", gameEra: "warlords" })!,
      mapCharacter({ id: "2", name: "B", gameEra: "warlords" })!,
    ];
    const b = [
      mapCharacter({ id: "1", name: "A-voxel", gameEra: "voxel" })!,
      mapCharacter({ id: "3", name: "C", gameEra: "voxel" })!,
    ];
    const m = mergeEraRosters([a, b]);
    expect(m.map((c) => c.id)).toEqual(["1", "2", "3"]);
    expect(m[0]!.name).toBe("A");
  });

  it("respects maxSlots 4", () => {
    const batch = [1, 2, 3, 4, 5].map(
      (n) => mapCharacter({ id: String(n), name: `H${n}` })!,
    );
    expect(mergeEraRosters([batch], { maxSlots: 4 })).toHaveLength(4);
  });

  it("places by slotIndex into 4-slot scene", () => {
    const roster = [
      mapCharacter({ id: "a", name: "A", slotIndex: 2 })!,
      mapCharacter({ id: "b", name: "B" })!,
    ];
    const slots = fourSlotRoster(roster);
    expect(slots[2]?.id).toBe("a");
    expect(slots[0]?.id).toBe("b");
    expect(slots).toHaveLength(4);
  });
});
