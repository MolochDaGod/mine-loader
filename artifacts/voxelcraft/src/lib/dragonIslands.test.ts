import { describe, it, expect } from "vitest";
import {
  mountainBowlHeight,
  approachRampHeight,
  buildDragonIslandWorldFile,
  listDragonIslandThemes,
  dragonMapTemplateId,
  dragonRoostFromWorldFile,
  DRAGON_ISLAND_SECTOR_META,
} from "./dragonIslands";

describe("dragonIslands mountain bowl", () => {
  it("keeps roost flat and raises the ring", () => {
    expect(mountainBowlHeight(0, 22)).toBe(0);
    expect(mountainBowlHeight(0.1, 22)).toBe(0);
    expect(mountainBowlHeight(0.62, 22)).toBeGreaterThan(10);
    expect(mountainBowlHeight(0.95, 22)).toBeGreaterThan(0);
  });

  it("carves a walkable south approach lower than the ring peak", () => {
    const size = 128;
    const C = size / 2;
    const ringH = mountainBowlHeight(0.62, 22);
    const gate = approachRampHeight(C, C - size * 0.25, size, ringH);
    expect(gate).toBeLessThan(ringH);
    expect(approachRampHeight(C + size * 0.2, C - 10, size, ringH)).toBe(ringH);
  });

  it("builds a full WorldFile with map, edits, harvest, props, roost meta", () => {
    const file = buildDragonIslandWorldFile("usurper");
    expect(file.scene.map?.kind).toBe("arena");
    expect(file.scene.blockEdits.length).toBeGreaterThan(100);
    expect((file.scene.harvestables ?? []).length).toBeGreaterThan(5);
    expect(file.scene.props.length).toBeGreaterThan(5);
    expect(file.scene.map && file.scene.map.kind === "arena" && file.scene.map.boss).toBeTruthy();
    expect(file.scene.spawn).toBeTruthy();
    // 4-man: player + tank + ranged + healer
    const allies =
      file.scene.map?.kind === "arena" ? file.scene.map.allies ?? [] : [];
    expect(allies).toHaveLength(3);
    expect(allies.map((a) => a.name)).toEqual(["Bulwark", "Marksman", "Mender"]);
    const roost = dragonRoostFromWorldFile(file);
    expect(roost.x).toBe(64);
    expect(roost.z).toBe(64);
    const meta = (file.scene.custom as { dragonIsland?: { sectorId: string } } | null)
      ?.dragonIsland;
    expect(meta?.sectorId).toBe("dragon_usurper_spire");
  });

  it("exports one theme per aspect + ethereal_falls for namma", () => {
    expect(listDragonIslandThemes()).toHaveLength(6);
    expect(dragonMapTemplateId("soul_eater")).toBe("dragon-soul-eater");
    const namma = DRAGON_ISLAND_SECTOR_META.find((m) => m.aspectId === "namma");
    expect(namma?.sectorId).toBe("ethereal_falls");
  });

  it("is deterministic for the same seed", () => {
    const a = buildDragonIslandWorldFile("nightmare");
    const b = buildDragonIslandWorldFile("nightmare");
    expect(a.scene.blockEdits.length).toBe(b.scene.blockEdits.length);
    expect(a.scene.props.length).toBe(b.scene.props.length);
  });
});
