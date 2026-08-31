import { describe, expect, it } from "vitest";
import {
  listDeployableMapIds,
  smokeAllMapTemplates,
  smokeMapTemplate,
  findMapTemplate,
  worldFileFromHandoff,
  type PlayHandoff,
} from "./playHandoff";
import { VOXEL_ERA } from "./characterEras";

function stubHandoff(over: Partial<PlayHandoff>): PlayHandoff {
  return {
    mode: "free",
    era: VOXEL_ERA,
    mapId: null,
    deploymentId: null,
    seed: null,
    chunkIdx: null,
    shell: null,
    room: null,
    baseId: "explorer",
    raceId: null,
    characterId: null,
    autoPlay: true,
    combatFocus: false,
    harvestFocus: false,
    ...over,
  };
}
import { buildNavGrid } from "./dungeonNav";
import { resolveDungeon } from "./dungeonBuilder";
import { DUNGEON_TEMPLATES, MAP_TEMPLATES } from "./mapTemplates";

describe("playHandoff map catalog", () => {
  it("lists all pre-made maps and dungeons", () => {
    const ids = listDeployableMapIds();
    expect(ids.length).toBeGreaterThanOrEqual(5);
    expect(ids.some((m) => m.id === "starter-village")).toBe(true);
    expect(ids.some((m) => m.id === "molten-depths")).toBe(true);
  });

  it("builds every map template with spawn (deploy readiness)", () => {
    const results = smokeAllMapTemplates();
    const failed = results.filter((r) => !r.ok);
    if (failed.length) {
      // Fail with readable issues
      expect(failed.map((f) => `${f.id}: ${f.issues.join("; ")}`)).toEqual([]);
    }
    for (const r of results) {
      expect(r.spawn).not.toBeNull();
      expect(r.ok).toBe(true);
    }
  });

  it("finds maps by id for handoff mapId=", () => {
    expect(findMapTemplate("starter-village")?.id).toBe("starter-village");
    expect(findMapTemplate("stone-keep")?.id).toBe("stone-keep");
    expect(findMapTemplate("nope-not-a-map")).toBeNull();
  });

  it("builds dungeon navmesh grids (A* walkable cells)", () => {
    for (const tpl of DUNGEON_TEMPLATES) {
      expect(tpl.dungeon).toBeTruthy();
      const resolved = resolveDungeon(tpl.dungeon!);
      const grid = buildNavGrid(resolved);
      expect(grid.gw).toBeGreaterThan(4);
      expect(grid.gh).toBeGreaterThan(4);
      const walkable = grid.cost.filter((c) => Number.isFinite(c) && c < Infinity);
      expect(walkable.length).toBeGreaterThan(10);
      const smoke = smokeMapTemplate(tpl);
      expect(smoke.hasDungeonNav).toBe(true);
      expect(smoke.ok).toBe(true);
    }
  });

  it("arena maps include custom TVS / npc content for combat + codex", () => {
    for (const tpl of MAP_TEMPLATES) {
      const file = tpl.build();
      const npcs = file.scene?.npcs ?? [];
      expect(file.scene).toBeTruthy();
      expect(file.world.seed).toBeTypeOf("number");
      // starter-village is the TVS + forge showcase (not box_hero capsules)
      if (tpl.id === "starter-village") {
        expect(
          npcs.some(
            (n) =>
              n.model.startsWith("village_") ||
              n.model === "priest" ||
              n.model === "witch" ||
              n.model.startsWith("ranger_"),
          ),
        ).toBe(true);
        expect(npcs.some((n) => n.npcId === "blacksmith")).toBe(true);
        expect(npcs.length).toBeGreaterThan(5);
      }
    }
  });

  it("worldFileFromHandoff resolves featured seeds and templates", () => {
    const plains = worldFileFromHandoff(stubHandoff({ deploymentId: "grudge-plains" }));
    expect(plains?.world.seed).toBe(42);
    const village = worldFileFromHandoff(stubHandoff({ mapId: "starter-village" }));
    expect(village?.scene).toBeTruthy();
    const raw = worldFileFromHandoff(stubHandoff({ seed: 99, chunkIdx: 4 }));
    expect(raw?.world.seed).toBe(99);
    expect(raw?.world.chunkIdx).toBe(4);
    expect(worldFileFromHandoff(stubHandoff({}))).toBeNull();
  });
});
