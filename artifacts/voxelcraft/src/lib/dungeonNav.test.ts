import { describe, it, expect } from "vitest";
import { resolveDungeon } from "./dungeonBuilder";
import type { DungeonSpec } from "./editorTypes";
import {
  buildNavGrid,
  findPath,
  HAZARD_COST,
  type NavGrid,
} from "./dungeonNav";

/** Build a NavGrid from an ASCII map: '#' = wall, '.' = floor, 'L' = hazard. */
function gridFrom(rows: string[]): NavGrid {
  const gh = rows.length;
  const gw = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const cost: number[] = new Array(gw * gh);
  for (let z = 0; z < gh; z++) {
    for (let x = 0; x < gw; x++) {
      const ch = x < rows[z].length ? rows[z][x] : "#";
      cost[z * gw + x] =
        ch === "#" ? Infinity : ch === "L" ? HAZARD_COST : 1;
    }
  }
  return { gw, gh, cost };
}

describe("findPath (A* over a dungeon nav grid)", () => {
  it("paths around a wall to reach the goal", () => {
    // A wall splits the room with a single gap at the bottom row.
    const grid = gridFrom([
      "...#..",
      "...#..",
      "...#..",
      "...#..",
      "......",
    ]);
    const path = findPath(grid, 0, 0, 5, 0);
    expect(path).not.toBeNull();
    // start + goal endpoints are correct
    expect(path![0]).toEqual({ x: 0, z: 0 });
    expect(path![path!.length - 1]).toEqual({ x: 5, z: 0 });
    // every step must be on a walkable (non-wall) cell
    for (const c of path!) {
      expect(Number.isFinite(grid.cost[c.z * grid.gw + c.x])).toBe(true);
    }
    // every step is adjacent (8-connected) to the previous one
    for (let i = 1; i < path!.length; i++) {
      const dx = Math.abs(path![i].x - path![i - 1].x);
      const dz = Math.abs(path![i].z - path![i - 1].z);
      expect(dx <= 1 && dz <= 1 && dx + dz > 0).toBe(true);
    }
    // it had to detour DOWN past the wall, so the path is longer than the
    // straight-line cell distance (5)
    expect(path!.length).toBeGreaterThan(6);
  });

  it("routes room-to-room through a doorway", () => {
    // Two rooms separated by a wall with a single door ('.') at the middle.
    const grid = gridFrom([
      "###.###",
      "#..#..#",
      "#..#..#",
      "#.....#",
      "#..#..#",
      "###.###",
    ]);
    const path = findPath(grid, 1, 1, 5, 1);
    expect(path).not.toBeNull();
    // the path must pass through the bottom corridor doorway (row 3 connects)
    const usesCorridor = path!.some((c) => c.z === 3);
    expect(usesCorridor).toBe(true);
  });

  it("returns null when no path exists (goal walled off)", () => {
    const grid = gridFrom([
      "...#...",
      "...#...",
      "...#...",
      "#######",
      "...#...",
    ]);
    expect(findPath(grid, 0, 0, 6, 0)).toBeNull();
  });

  it("returns null when an endpoint is off-grid or blocked", () => {
    const grid = gridFrom(["...", ".#.", "..."]);
    expect(findPath(grid, -1, 0, 2, 2)).toBeNull(); // start off-grid
    expect(findPath(grid, 0, 0, 9, 9)).toBeNull(); // goal off-grid
    expect(findPath(grid, 0, 0, 1, 1)).toBeNull(); // goal is a wall
  });

  it("prefers a longer safe route over a short path through hazards", () => {
    // Direct line from left to right runs through a row of lava (L). A clear
    // floor detour exists along the top, so A* should avoid the hazard cells.
    const grid = gridFrom([
      ".......",
      "LLLLLL.",
      ".......",
    ]);
    const path = findPath(grid, 0, 1, 6, 1);
    expect(path).not.toBeNull();
    const hazardSteps = path!.filter(
      (c) => grid.cost[c.z * grid.gw + c.x] === HAZARD_COST,
    ).length;
    // only the start cell sits on lava; the route should leave the lava row and
    // come back, never marching straight along it
    expect(hazardSteps).toBeLessThanOrEqual(1);
  });

  it("crosses a hazard when it is the only way through", () => {
    // A wall of lava fully spans the corridor — the only route crosses it.
    const grid = gridFrom([
      "#L#",
      "#L#",
      "#L#",
    ]);
    const path = findPath(grid, 1, 0, 1, 2);
    expect(path).not.toBeNull();
    expect(path!.map((c) => `${c.x},${c.z}`)).toEqual(["1,0", "1,1", "1,2"]);
  });

  it("does not cut diagonally through a wall corner", () => {
    // Moving from (0,1) to (1,0) diagonally would graze the wall corner at
    // (1,1)/(0,0). With corner-cut prevention the path must not jump that gap.
    const grid = gridFrom([
      "#.",
      ".#",
    ]);
    // (0,1) and (1,0) are both floor but diagonally separated by two walls —
    // no legal path between them.
    expect(findPath(grid, 0, 1, 1, 0)).toBeNull();
  });

  it("builds a walkable cost grid from a ResolvedDungeon", () => {
    const spec: DungeonSpec = {
      kind: "dungeon",
      cellSize: 4,
      floorY: 40,
      corridorHeight: 3,
      cells: ["#####", "#E.B#", "#~L^#", "#####"],
    };
    const grid = buildNavGrid(resolveDungeon(spec));
    expect(grid.gw).toBe(5);
    expect(grid.gh).toBe(4);
    // border walls are impassable
    expect(grid.cost[0]).toBe(Infinity);
    // entrance + floor are cheap
    expect(grid.cost[1 * grid.gw + 1]).toBe(1); // 'E'
    expect(grid.cost[1 * grid.gw + 2]).toBe(1); // '.'
    // lava + spike are hazards; water is normal floor
    expect(grid.cost[2 * grid.gw + 2]).toBe(HAZARD_COST); // 'L'
    expect(grid.cost[2 * grid.gw + 3]).toBe(HAZARD_COST); // '^'
    expect(grid.cost[2 * grid.gw + 1]).toBe(1); // '~'
    // a real path exists from the entrance to the boss cell
    const path = findPath(grid, 1, 1, 3, 1);
    expect(path).not.toBeNull();
  });
});
