// Contract test: every game-UI op the shared GAME_UI_SYSTEM prompt ADVERTISES
// must actually apply through the client reducer (applyGameUiOps).
//
// The prompt in @workspace/ai-prompts is the single source of truth for what
// the Game UX Architect is told it can emit. If someone adds a new op there
// without teaching the reducer, the model claims "done!" while the op is
// silently dropped. This test extracts the exact example objects from the
// prompt text and applies each one (after its prerequisites), failing loudly
// on any drift. The server-side half of the contract is locked by
// artifacts/api-server/src/routes/ai/promptOpContract.test.ts.

import { describe, it, expect } from "vitest";
import { extractOpExamples, GAME_UI_SYSTEM } from "@workspace/ai-prompts";
import { applyGameUiOps, type GameUiOp } from "./operations";
import { genrePreset } from "./presets";

const examples = extractOpExamples(GAME_UI_SYSTEM);
const byOp = new Map(examples.map((e) => [e.op, e.example as unknown as GameUiOp]));

// Some ops only make sense against prior state (you can't equip an item that
// was never defined). Each entry lists the advertised ops to apply first —
// the prompt's own examples chain correctly (defineItem iron_sword -> equip
// iron_sword, addResource mana -> setResource mana, ...).
const PREREQS: Record<string, string[]> = {
  giveItem: ["defineItem"],
  removeItem: ["defineItem"],
  equip: ["defineItem", "giveItem"],
  unequip: ["defineItem", "giveItem", "equip"],
  setResource: ["addResource"],
  removeResource: ["addResource"],
  removeHud: ["addHud"],
  removeMenu: ["setMenu"],
  setSetting: ["addSetting"],
  removeSetting: ["addSetting"],
};

describe("every op advertised in GAME_UI_SYSTEM is applied by the reducer", () => {
  it("extracts the advertised op vocabulary from the prompt", () => {
    expect(byOp.size).toBeGreaterThanOrEqual(18);
  });

  for (const { op, example } of examples) {
    it(`"${op}" example applies successfully`, () => {
      let state = genrePreset("sandbox");
      for (const pre of PREREQS[op] ?? []) {
        const preOp = byOp.get(pre);
        expect(preOp, `prompt no longer advertises prerequisite "${pre}"`).toBeDefined();
        const { state: next, applied } = applyGameUiOps(state, [preOp!]);
        expect(applied, `prerequisite "${pre}" failed to apply`).toBe(1);
        state = next;
      }
      const { applied } = applyGameUiOps(state, [example as unknown as GameUiOp]);
      expect(applied, `reducer dropped advertised op "${op}"`).toBe(1);
    });
  }

  it("an op advertised nowhere is dropped (guard that applied-count is honest)", () => {
    const { applied } = applyGameUiOps(genrePreset("sandbox"), [
      { op: "notARealOp" } as GameUiOp,
    ]);
    expect(applied).toBe(0);
  });
});
