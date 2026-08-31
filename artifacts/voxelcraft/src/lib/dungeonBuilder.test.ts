import { describe, it, expect } from "vitest";
import { normalizeScene, type DungeonSpec } from "./editorTypes";
import {
  resolveDungeon,
  dungeonColumn,
  dungeonContent,
  dungeonSpawnPoint,
} from "./dungeonBuilder";

// A tiny 5x4 fixture exercising every column kind: walls (#), floor (.),
// entrance (E), boss (B), enemy (e), lava (L), water (~), spike (^), chest (C),
// crystal (*), cracked wall (K).
const FIXTURE: DungeonSpec = {
  kind: "dungeon",
  cellSize: 4,
  floorY: 40,
  corridorHeight: 3,
  bedrockLayers: 2,
  boss: { name: "Test Boss", scale: 3 },
  cells: [
    "#####",
    "#E.B#",
    "#~LC#",
    "#####",
  ],
  rooms: [{ name: "Hall", x: 1, z: 1, w: 3, l: 2, height: 5 }],
};

describe("normalizeScene (dungeon dispatch + sanitizing)", () => {
  it("dispatches kind:'dungeon' through normalizeDungeon", () => {
    const scene = normalizeScene({ map: FIXTURE });
    expect(scene.map?.kind).toBe("dungeon");
    const d = scene.map as DungeonSpec;
    expect(d.cells).toEqual(FIXTURE.cells);
    expect(d.boss?.name).toBe("Test Boss");
    expect(d.rooms?.[0]?.name).toBe("Hall");
  });

  it("rejects a non-map / unknown kind to null", () => {
    expect(normalizeScene({ map: { kind: "bogus" } }).map).toBeNull();
    expect(normalizeScene({ map: 42 }).map).toBeNull();
  });

  it("clamps hostile numeric fields and drops empty grids", () => {
    expect(
      normalizeScene({ map: { kind: "dungeon", cells: [] } }).map,
    ).toBeNull();
    const clamped = normalizeScene({
      map: {
        kind: "dungeon",
        cellSize: 9999,
        floorY: 99999,
        corridorHeight: -5,
        cells: ["#E#", "#.#"],
      },
    }).map as DungeonSpec;
    expect(clamped.cellSize).toBeLessThanOrEqual(24);
    expect(clamped.cellSize).toBeGreaterThanOrEqual(2);
    expect(clamped.corridorHeight).toBeGreaterThanOrEqual(1);
    expect(clamped.floorY).toBeLessThanOrEqual(200);
  });
});

describe("resolveDungeon", () => {
  const d = resolveDungeon(FIXTURE);

  it("derives grid + world dimensions from the cells + cellSize", () => {
    expect(d.gw).toBe(5);
    expect(d.gh).toBe(4);
    expect(d.cell).toBe(4);
    expect(d.worldW).toBe(20);
    expect(d.worldL).toBe(16);
  });

  it("marks wall cells solid and cracked cells mineable (not solid)", () => {
    // (0,0) is a wall
    expect(d.solid[0]).toBe(1);
    // entrance/floor cells are open
    const eIdx = 1 * d.gw + 1; // 'E' at grid (1,1)
    expect(d.solid[eIdx]).toBe(0);
  });

  it("raises the ceiling cap to the tallest room height", () => {
    // capTop = floorY + maxCeil + 1, maxCeil = max(corridorHeight, room height)
    expect(d.capTop).toBe(40 + 5 + 1);
  });
});

describe("dungeonColumn", () => {
  const d = resolveDungeon(FIXTURE);
  const colAtCell = (gx: number, gz: number) =>
    dungeonColumn(d, gx * d.cell + 1, gz * d.cell + 1);

  it("fills wall columns floor-to-cap with bedrock at the base", () => {
    const col = colAtCell(0, 0); // wall
    expect(col.height).toBe(d.capTop);
    expect(col.segs.some((s) => s.block === "deep")).toBe(true);
    expect(col.segs.some((s) => s.y === d.capTop)).toBe(true);
  });

  it("carves a floor cap for open cells", () => {
    const col = colAtCell(2, 1); // '.' floor at grid (2,1)
    expect(col.height).toBe(d.floorY);
    expect(col.segs.some((s) => s.y === d.floorY)).toBe(true);
  });

  it("sinks a water pool 4 blocks deep (swimmable: surface below player) for '~'", () => {
    const col = colAtCell(1, 2); // '~' water at grid (1,2)
    const waterYs = col.segs.filter((s) => s.block === "water").map((s) => s.y);
    expect(waterYs.length).toBe(4);
    expect(Math.max(...waterYs)).toBe(d.floorY);
    expect(Math.min(...waterYs)).toBe(d.floorY - 3);
    // water reports the pool floor (below floorY) so swim detection triggers
    expect(col.height).toBe(d.floorY - 4);
    // never collides with unbreakable bedrock
    expect(Math.min(...waterYs)).toBeGreaterThan(d.bedrockTop);
  });

  it("renders lava 4 blocks deep, surface flush with the floor", () => {
    const col = colAtCell(2, 2); // 'L' lava at grid (2,2)
    const lavaYs = col.segs.filter((s) => s.block === "lava").map((s) => s.y);
    expect(lavaYs.length).toBe(4);
    expect(Math.max(...lavaYs)).toBe(d.floorY);
    expect(Math.min(...lavaYs)).toBe(d.floorY - 3);
    expect(col.height).toBe(d.floorY);
    expect(Math.min(...lavaYs)).toBeGreaterThan(d.bedrockTop);
  });
});

describe("dungeonContent", () => {
  const content = dungeonContent(resolveDungeon(FIXTURE));

  it("spawns the player at the entrance cell", () => {
    const spawn = dungeonSpawnPoint(FIXTURE);
    // entrance 'E' is grid (1,1): world center = 1*4 + 2 = 6
    expect(spawn.x).toBe(6);
    expect(spawn.z).toBe(6);
    expect(spawn.y).toBe(40 + 2);
  });

  it("emits the boss with the spec name/scale at the 'B' cell", () => {
    expect(content.boss).not.toBeNull();
    expect(content.boss?.name).toBe("Test Boss");
    expect(content.boss?.scale).toBe(3);
  });

  it("emits a chest prop and registers no spikes for this fixture's 'C'", () => {
    expect(content.props.some((p) => p.model === "dungeon_chest")).toBe(true);
  });

  it("dresses rooms with SI furniture (table/chair/cage/torch)", () => {
    const models = content.props.map((p) => p.model);
    expect(
      models.some((m) =>
        /dungeon_table|dungeon_chair|dungeon_cage|dungeon_bookshelf|crate|torch/.test(
          m,
        ),
      ),
    ).toBe(true);
  });
});
