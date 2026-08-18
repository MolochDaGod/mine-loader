import { describe, it, expect } from "vitest";
import {
  GRID_SIZE,
  emptyGrid,
  matchGrid,
  inspectGrid,
  craftFromGrid,
  recipeBook,
  getGridRecipe,
  blueprintLoot,
  blueprintRecipeId,
  isBlueprintId,
  type Grid,
} from "./gridCraft";
import type { InventoryItem } from "./gameTypes";

/** Place a recipe's authored pattern onto a fresh board at an offset so we can
 *  prove matching is placement-invariant. */
function place(rows: (string | null)[][], rowOff = 0, colOff = 0): Grid {
  const g = emptyGrid();
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell != null) g[(r + rowOff) * GRID_SIZE + (c + colOff)] = cell;
    });
  });
  return g;
}

function inv(...stacks: [string, number][]): InventoryItem[] {
  return stacks.map(([id, count]) => ({ id, name: id, emoji: "?", count }));
}

describe("grid shape matching", () => {
  it("matches the sticks recipe (two logs stacked)", () => {
    const r = getGridRecipe("sticks")!;
    expect(matchGrid(place(r.pattern))?.id).toBe("sticks");
  });

  it("is placement-invariant — same shape anywhere on the board matches", () => {
    const r = getGridRecipe("pickaxe_wood")!;
    expect(matchGrid(place(r.pattern, 0, 0))?.id).toBe("pickaxe_wood");
    expect(matchGrid(place(r.pattern, 2, 2))?.id).toBe("pickaxe_wood");
  });

  it("does not match a wrong arrangement", () => {
    // logs side-by-side is not the (vertical) sticks recipe
    const g = emptyGrid();
    g[0] = "oak_log";
    g[1] = "oak_log";
    expect(matchGrid(g)).toBeNull();
  });

  it("returns null for an empty board", () => {
    expect(matchGrid(emptyGrid())).toBeNull();
  });
});

describe("discovery gating", () => {
  it("experiment recipe is craftable without prior discovery and reveals it", () => {
    const r = getGridRecipe("sticks")!;
    const board = place(r.pattern);
    const bag = inv(["oak_log", 5]);
    const res = craftFromGrid(board, bag, []);
    expect(res).not.toBeNull();
    expect(res!.result.newlyDiscovered).toBe(true);
    // 2 logs consumed, 4 sticks produced
    expect(res!.inv.find((i) => i.id === "oak_log")?.count).toBe(3);
    expect(res!.inv.find((i) => i.id === "stick")?.count).toBe(4);
  });

  it("blueprint recipe is LOCKED until discovered, then craftable", () => {
    const r = getGridRecipe("sword_diamond")!;
    const board = place(r.pattern);
    const bag = inv(["diamond", 2], ["stick", 1]);
    expect(inspectGrid(board, bag, []).status).toBe("locked");
    expect(craftFromGrid(board, bag, [])).toBeNull();
    // once discovered (blueprint found), it crafts
    const res = craftFromGrid(board, bag, ["sword_diamond"]);
    expect(res).not.toBeNull();
    expect(res!.inv.find((i) => i.id === "sword_diamond")?.count).toBe(1);
  });

  it("reports 'short' when the shape is right but materials are missing", () => {
    const r = getGridRecipe("sword_wood")!;
    const board = place(r.pattern);
    expect(inspectGrid(board, inv(["oak_log", 1]), []).status).toBe("short");
  });
});

describe("recipe book", () => {
  it("hides undiscovered recipes as ??? and reveals discovered ones", () => {
    const book = recipeBook([]);
    expect(book.every((e) => !e.known && e.recipe === null)).toBe(true);
    const known = recipeBook(["sticks"]);
    const sticks = known.find((e) => e.id === "sticks")!;
    expect(sticks.known).toBe(true);
    expect(sticks.recipe?.id).toBe("sticks");
    expect(sticks.banned).toBe(false);
  });

  it("paints banned recipes even when the account knows them", () => {
    const book = recipeBook(["sticks"], ["sticks"]);
    const sticks = book.find((e) => e.id === "sticks")!;
    expect(sticks.known).toBe(true);
    expect(sticks.banned).toBe(true);
    expect(sticks.hint).toMatch(/Banned/);
  });
});

describe("server ban overlay", () => {
  it("inspects and refuses craft when the server bans the recipe", () => {
    const r = getGridRecipe("sticks")!;
    const board = place(r.pattern);
    const bag = inv(["oak_log", 4]);
    expect(inspectGrid(board, bag, [], ["sticks"]).status).toBe("banned");
    expect(craftFromGrid(board, bag, [], ["sticks"])).toBeNull();
    expect(craftFromGrid(board, bag, [], [])!.result.recipe.id).toBe("sticks");
  });
});

describe("blueprint loot helpers", () => {
  it("round-trips a blueprint item id", () => {
    const loot = blueprintLoot("crossbow");
    expect(isBlueprintId(loot.id)).toBe(true);
    expect(blueprintRecipeId(loot.id)).toBe("crossbow");
    expect(blueprintRecipeId("oak_log")).toBeNull();
  });
});
