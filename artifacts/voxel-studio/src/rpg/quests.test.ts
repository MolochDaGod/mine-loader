// ---------------------------------------------------------------------------
// Quest data integrity — the static quest chain is pure data whose references
// (givers, reward items, craft recipes, chain links) must all resolve against
// the registries they point at. These tests catch a renamed NPC id, a reward
// item missing from the RPG preset, or a craft objective targeting a recipe
// that doesn't exist — each of which would silently break a quest at runtime.
// ---------------------------------------------------------------------------

import { describe, it, expect } from "vitest";
import { QUESTS, ROOT_QUESTS } from "./quests";
import { genrePreset } from "../game-ui/presets";
import { RECIPES } from "../game-ui/crafting";
import { createDefaultNpcs } from "../engine/npc/NpcRegistry";

const rpgPreset = genrePreset("rpg");
const rpgItemIds = new Set(rpgPreset.items.map((i) => i.id));
const recipeIds = new Set(RECIPES.map((r) => r.id));
const npcs = createDefaultNpcs();

describe("quest data integrity", () => {
  it("every quest giver is a registered NPC", () => {
    for (const q of QUESTS) {
      expect(npcs.has(q.giver), `giver "${q.giver}" of quest "${q.id}"`).toBe(true);
    }
  });

  it("every reward item id exists in the RPG preset", () => {
    for (const q of QUESTS) {
      for (const it of q.reward.items ?? []) {
        expect(rpgItemIds.has(it.itemId), `reward "${it.itemId}" of quest "${q.id}"`).toBe(
          true,
        );
      }
    }
  });

  it("craft objectives target real recipes whose IO exists in the RPG preset", () => {
    const craftQuests = QUESTS.filter((q) => q.objective.kind === "craft");
    expect(craftQuests.length).toBeGreaterThanOrEqual(2); // brew + forge tutorials
    for (const q of craftQuests) {
      expect(recipeIds.has(q.objective.target), `recipe "${q.objective.target}"`).toBe(true);
      const recipe = RECIPES.find((r) => r.id === q.objective.target)!;
      for (const input of recipe.inputs) {
        expect(rpgItemIds.has(input.itemId), `input "${input.itemId}"`).toBe(true);
      }
      expect(rpgItemIds.has(recipe.output.itemId), `output "${recipe.output.itemId}"`).toBe(
        true,
      );
    }
  });

  it("chest objectives use the wildcard target (any chest counts)", () => {
    for (const q of QUESTS) {
      if (q.objective.kind === "chest") expect(q.objective.target).toBe("");
    }
  });

  it("quest chain links resolve and only roots start available", () => {
    const ids = new Set(QUESTS.map((q) => q.id));
    expect(ids.size).toBe(QUESTS.length); // no duplicate ids
    for (const q of QUESTS) {
      if (q.next) expect(ids.has(q.next), `next "${q.next}" of quest "${q.id}"`).toBe(true);
    }
    // Every chained quest is reachable from a root.
    const chained = new Set(QUESTS.filter((q) => q.next).map((q) => q.next!));
    for (const q of QUESTS) {
      const isRoot = ROOT_QUESTS.includes(q.id);
      expect(isRoot || chained.has(q.id), `quest "${q.id}" unreachable`).toBe(true);
    }
  });

  it("objective counts are positive and bounded", () => {
    for (const q of QUESTS) {
      expect(q.objective.count).toBeGreaterThan(0);
      expect(q.objective.count).toBeLessThanOrEqual(50);
    }
  });
});
