import { describe, it, expect } from "vitest";
import { spawnNpcBrain, stepNpcBrain, npcState, type NpcEvent } from "./NpcBrain";

const run = (...events: NpcEvent[]) => {
  let b = spawnNpcBrain();
  for (const e of events) b = stepNpcBrain(b, e);
  return npcState(b);
};

describe("NpcBrain FSM", () => {
  it("seeds at wander", () => {
    expect(npcState(spawnNpcBrain())).toBe("wander");
  });

  it("routes named events to their states from any roaming state", () => {
    expect(run({ type: "WORK" })).toBe("work");
    expect(run({ type: "REST" })).toBe("idle");
    expect(run({ type: "ENGAGE" })).toBe("engage");
    expect(run({ type: "FLEE" })).toBe("flee");
    expect(run({ type: "WANDER" })).toBe("wander");
  });

  it("CALM resumes the wander routine after a threat", () => {
    expect(run({ type: "ENGAGE" }, { type: "CALM" })).toBe("wander");
    expect(run({ type: "FLEE" }, { type: "CALM" })).toBe("wander");
  });

  it("talking is sticky: threats cannot interrupt a conversation", () => {
    // Once talking, ENGAGE/FLEE/WORK are not legal transitions and are ignored.
    expect(run({ type: "TALK_START" })).toBe("talking");
    expect(run({ type: "TALK_START" }, { type: "ENGAGE" })).toBe("talking");
    expect(run({ type: "TALK_START" }, { type: "FLEE" })).toBe("talking");
    expect(run({ type: "TALK_START" }, { type: "WORK" })).toBe("talking");
    // Only ending the talk releases it.
    expect(run({ type: "TALK_START" }, { type: "TALK_END" })).toBe("wander");
  });

  it("ignores illegal events without throwing (unchanged snapshot)", () => {
    // TALK_END is only legal from talking; from wander it is a no-op.
    expect(run({ type: "TALK_END" })).toBe("wander");
  });
});
