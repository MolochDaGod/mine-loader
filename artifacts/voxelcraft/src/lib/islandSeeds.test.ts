import { describe, expect, it } from "vitest";
import {
  ISLAND_BIOME_KITS,
  ISLAND_PREFABS,
  alwaysInWorldPrefabs,
  buildIslandWorldFile,
  buildPrefabIsland,
  islandContentFingerprint,
  prefabsByArchetype,
  type IslandArchetype,
} from "./islandSeeds";

const ARCHETYPES: IslandArchetype[] = [
  "home",
  "mountain",
  "volcanic",
  "tropical",
  "plains",
  "boss",
  "event",
];

describe("island seed system", () => {
  it("has a biome kit for every archetype", () => {
    for (const a of ARCHETYPES) {
      const kit = ISLAND_BIOME_KITS[a];
      expect(kit.shellModel).toBeTruthy();
      expect(kit.harvestPool.length).toBeGreaterThan(0);
      expect(kit.chunkIdx).toBeGreaterThanOrEqual(0);
    }
  });

  it("has at least one prefab per archetype", () => {
    for (const a of ARCHETYPES) {
      expect(prefabsByArchetype(a).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("always-in-world set covers permanent map anchors", () => {
    const always = alwaysInWorldPrefabs();
    expect(always.length).toBeGreaterThanOrEqual(6);
    const types = new Set(always.map((p) => p.archetype));
    expect(types.has("home")).toBe(true);
    expect(types.has("tropical")).toBe(true);
    expect(types.has("boss")).toBe(true);
  });

  it("same seed+archetype is deterministic", () => {
    const a = buildIslandWorldFile({ archetype: "tropical", seed: 202406 });
    const b = buildIslandWorldFile({ archetype: "tropical", seed: 202406 });
    expect(islandContentFingerprint(a)).toBe(islandContentFingerprint(b));
    expect(a.scene.harvestables?.length).toBe(b.scene.harvestables?.length);
    expect(a.scene.props?.length).toBe(b.scene.props?.length);
  });

  it("different seeds diverge", () => {
    const a = islandContentFingerprint(
      buildIslandWorldFile({ archetype: "plains", seed: 1 }),
    );
    const b = islandContentFingerprint(
      buildIslandWorldFile({ archetype: "plains", seed: 2 }),
    );
    expect(a).not.toBe(b);
  });

  it("prefab builds have spawn + solid map, never full-map shell props", () => {
    for (const p of ISLAND_PREFABS.slice(0, 5)) {
      const file = buildPrefabIsland(p);
      expect(file.world.seed).toBe(p.seed);
      expect(file.scene.spawn).toBeTruthy();
      expect(file.scene.map?.kind).toBe("arena");
      const models = (file.scene.props ?? []).map((x) => x.model);
      const shell = p.shellModel ?? ISLAND_BIOME_KITS[p.archetype].shellModel;
      // Shell is lobby identity only — must not be stacked into play props
      expect(models).not.toContain(shell);
    }
  });

  it("boss archetype places a boss-scale NPC when kit defines one", () => {
    const file = buildIslandWorldFile({ archetype: "boss", seed: 44002 });
    const bosses = (file.scene.npcs ?? []).filter(
      (n) => (n.scale ?? 1) >= 2 || n.npcId === "disc_tyrant",
    );
    expect(bosses.length).toBeGreaterThanOrEqual(1);
  });

  it("home seed places taberna inn staff on yaw-rotated stands", () => {
    const file = buildIslandWorldFile({ archetype: "home", seed: 88021 });
    const inn = (file.scene.props ?? []).find((p) => p.model === "taberna_inn");
    expect(inn).toBeTruthy();
    const staffIds = [
      "innkeeper",
      "apothecary",
      "smith",
      "inn_trader",
      "stationmaster",
    ];
    const staff = (file.scene.npcs ?? []).filter((n) =>
      staffIds.includes(n.npcId ?? ""),
    );
    expect(staff).toHaveLength(5);
    const travel = staff.find((n) => n.npcId === "stationmaster");
    expect(travel?.behavior).toBe("patrol");
    // Inn yaw π inverts local +Z; staff must not sit at unrotated +dz.
    const mara = staff.find((n) => n.npcId === "innkeeper");
    expect(mara).toBeTruthy();
    expect(mara!.pos.z).toBeLessThan(inn!.pos.z);
  });
});
