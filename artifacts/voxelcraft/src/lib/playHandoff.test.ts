import { describe, expect, it } from "vitest";
import {
  listDeployableMapIds,
  smokeAllMapTemplates,
  smokeMapTemplate,
  findMapTemplate,
} from "./playHandoff";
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

  it("arena maps include custom box_hero / npc content for combat + codex", () => {
    for (const tpl of MAP_TEMPLATES) {
      const file = tpl.build();
      const npcs = file.scene?.npcs ?? [];
      // At least some maps have box_hero or combat entities
      expect(file.scene).toBeTruthy();
      expect(file.world.seed).toBeTypeOf("number");
      // starter-village is the codex showcase for box_hero + forge
      if (tpl.id === "starter-village") {
        expect(npcs.some((n) => n.model === "box_hero")).toBe(true);
        expect(npcs.length).toBeGreaterThan(5);
      }
    }
  });
});
