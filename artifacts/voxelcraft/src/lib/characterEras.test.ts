import { describe, it, expect } from "vitest";
import {
  CHARACTER_ERA_POLICIES,
  APP_ROSTER_FETCH_ERAS,
  VOXEL_ERA,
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

  it("voxel roster is voxel-only (not Warlords heroes on maps)", () => {
    const v = getEraPolicy("voxel");
    expect(v.shareFrom).toEqual(["voxel"]);
    expect(v.shareFrom).not.toContain("warlords");
  });

  it("mine-loader fetch eras are voxel-only for play", () => {
    expect(VOXEL_ERA).toBe("voxel");
    expect(APP_ROSTER_FETCH_ERAS).toEqual([VOXEL_ERA]);
    expect(APP_ROSTER_FETCH_ERAS).not.toContain("warlords");
  });

  it("character list paths use era=voxel query", () => {
    const paths = characterListPathsForEra(VOXEL_ERA);
    expect(paths[0]).toBe("/api/characters?era=voxel");
    expect(paths.some((p) => p.includes("gameEra=voxel"))).toBe(true);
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
  it("merges by id and drops warlords-era rows from Realms play roster", () => {
    const a = [
      mapCharacter({ id: "1", name: "A", gameEra: "warlords" }, "warlords")!,
      mapCharacter({ id: "2", name: "B", gameEra: "voxel" }, "voxel")!,
    ];
    const b = [
      mapCharacter({ id: "2", name: "B-dup", gameEra: "voxel" }, "voxel")!,
      mapCharacter({ id: "3", name: "C", gameEra: "voxel" }, "voxel")!,
    ];
    const m = mergeEraRosters([a, b]);
    expect(m.map((c) => c.id)).toEqual(["2", "3"]);
    expect(m[0]!.name).toBe("B");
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
