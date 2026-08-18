import { describe, expect, it } from "vitest";
import {
  bannedRecipeIdsFromScene,
  mergeLearned,
  paintRecipe,
  sanitizeRecipeId,
} from "./recipeBookLaw";

describe("recipeBookLaw", () => {
  it("sanitizes recipe ids", () => {
    expect(sanitizeRecipeId("Sticks")).toBe("sticks");
    expect(sanitizeRecipeId("no spaces")).toBeNull();
    expect(sanitizeRecipeId("x")).toBeNull();
  });

  it("merges local + remote without dupes", () => {
    expect(mergeLearned(["sticks"], ["STICKS", "planks"])).toEqual([
      "sticks",
      "planks",
    ]);
  });

  it("paints known / hidden / banned", () => {
    expect(paintRecipe("sticks", ["sticks"], [])).toBe("known");
    expect(paintRecipe("sticks", [], [])).toBe("hidden");
    expect(paintRecipe("sticks", ["sticks"], ["sticks"])).toBe("banned");
  });

  it("reads bans from scene.rules", () => {
    expect(
      bannedRecipeIdsFromScene({ rules: { bannedRecipeIds: ["Sword_Gold"] } }),
    ).toEqual(["sword_gold"]);
    expect(bannedRecipeIdsFromScene({})).toEqual([]);
  });
});
