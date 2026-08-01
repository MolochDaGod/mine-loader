import { describe, expect, it } from "vitest";
import {
  goalsToQuestEntries,
  applySessionProgress,
  sessionQuestId,
} from "./sessionGoals";

describe("sessionGoals", () => {
  it("builds survival quest chain", () => {
    const qs = goalsToQuestEntries("survival");
    expect(qs.length).toBeGreaterThanOrEqual(3);
    expect(qs.every((q) => q.id.startsWith("session_"))).toBe(true);
    expect(qs[0]!.accepted).toBe(true);
  });

  it("advances harvest progress and completes", () => {
    let qs = goalsToQuestEntries("island");
    const harvestId = sessionQuestId("harvest_tree");
    for (let i = 0; i < 5; i++) {
      const next = applySessionProgress(qs, { type: "harvest" });
      expect(next).not.toBeNull();
      qs = next!;
    }
    const h = qs.find((q) => q.id === harvestId)!;
    expect(h.completed).toBe(true);
    expect((h.progress ?? 0) >= (h.goal ?? 1)).toBe(true);
  });

  it("kill advances defeat_foe", () => {
    const qs = goalsToQuestEntries("island");
    const next = applySessionProgress(qs, { type: "kill" });
    const foe = next?.find((q) => q.id === sessionQuestId("defeat_foe"));
    expect(foe?.completed).toBe(true);
  });

  it("night completes survive_dusk", () => {
    const qs = goalsToQuestEntries("survival");
    const next = applySessionProgress(qs, { type: "night" });
    const dusk = next?.find((q) => q.id === sessionQuestId("survive_dusk"));
    expect(dusk?.completed).toBe(true);
  });
});

