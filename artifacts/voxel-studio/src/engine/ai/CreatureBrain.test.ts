import { describe, it, expect } from "vitest";
import {
  spawnCreatureBrain,
  stepCreatureBrain,
  creatureState,
} from "./CreatureBrain";

const sense = (hasTarget: boolean, inSight: boolean, roll = 1) =>
  ({ type: "SENSE", hasTarget, inSight, roll }) as const;

describe("CreatureBrain FSM", () => {
  it("seeds at patrol for both moods", () => {
    expect(creatureState(spawnCreatureBrain("aggressive"))).toBe("patrol");
    expect(creatureState(spawnCreatureBrain("peaceful"))).toBe("patrol");
  });

  it("aggressive creature chases an acquired target, not a mere sighting", () => {
    let b = spawnCreatureBrain("aggressive");
    // inSight alone (peaceful trigger) must NOT move an aggressive creature.
    b = stepCreatureBrain(b, sense(false, true));
    expect(creatureState(b)).not.toBe("chase");
    // A director-handed target acquires chase.
    b = stepCreatureBrain(b, sense(true, false));
    expect(creatureState(b)).toBe("chase");
    // Losing the target falls back to patrol.
    b = stepCreatureBrain(b, sense(false, false));
    expect(creatureState(b)).toBe("patrol");
  });

  it("peaceful creature flees a sighting but never chases", () => {
    let b = spawnCreatureBrain("peaceful");
    // hasTarget is the aggressive trigger; a peaceful creature ignores it.
    b = stepCreatureBrain(b, sense(true, false));
    expect(creatureState(b)).not.toBe("chase");
    b = stepCreatureBrain(b, sense(false, true));
    expect(creatureState(b)).toBe("flee");
    // Threat gone → rejoin patrol.
    b = stepCreatureBrain(b, sense(false, false));
    expect(creatureState(b)).toBe("patrol");
  });

  it("HURT makes aggressive chase and peaceful flee", () => {
    expect(creatureState(stepCreatureBrain(spawnCreatureBrain("aggressive"), { type: "HURT" }))).toBe(
      "chase",
    );
    expect(creatureState(stepCreatureBrain(spawnCreatureBrain("peaceful"), { type: "HURT" }))).toBe(
      "flee",
    );
  });

  it("a HURT reaction is the snapshot the next think tick transitions from", () => {
    // Guards the bug where damage() wrote c.state directly and the next
    // decideState advanced a STALE brain, dropping the hurt reaction. The brain
    // must carry the hurt state forward so the following SENSE resolves from it.
    let b = spawnCreatureBrain("aggressive"); // patrol
    b = stepCreatureBrain(b, { type: "HURT" });
    expect(creatureState(b)).toBe("chase");
    // From chase, a SENSE that still sees the target stays in chase...
    b = stepCreatureBrain(b, sense(true, false));
    expect(creatureState(b)).toBe("chase");

    let p = spawnCreatureBrain("peaceful"); // patrol
    p = stepCreatureBrain(p, { type: "HURT" });
    expect(creatureState(p)).toBe("flee");
    // From flee, still-spotted keeps fleeing rather than resetting.
    p = stepCreatureBrain(p, sense(false, true));
    expect(creatureState(p)).toBe("flee");
  });

  it("ALERT (a packmate's call-to-arms) makes aggressive chase and peaceful flee", () => {
    expect(
      creatureState(stepCreatureBrain(spawnCreatureBrain("aggressive"), { type: "ALERT" })),
    ).toBe("chase");
    expect(
      creatureState(stepCreatureBrain(spawnCreatureBrain("peaceful"), { type: "ALERT" })),
    ).toBe("flee");
  });

  it("ALERT wakes a creature from every calm state", () => {
    // idle (after a flip) and patrol must both respond to a group alert.
    let idle = spawnCreatureBrain("aggressive");
    idle = stepCreatureBrain(idle, sense(false, false, 0.0)); // patrol -> idle
    expect(creatureState(idle)).toBe("idle");
    idle = stepCreatureBrain(idle, { type: "ALERT" });
    expect(creatureState(idle)).toBe("chase");

    const patrol = spawnCreatureBrain("aggressive"); // seeds at patrol
    expect(creatureState(stepCreatureBrain(patrol, { type: "ALERT" }))).toBe("chase");
  });

  it("an ALERT reaction is the snapshot the next think tick transitions from", () => {
    // Mirrors the HURT-persistence guard: a woken creature must carry the chase
    // state into the next SENSE so the inherited alert isn't dropped on the very
    // next tick before its own perception (or the alertTtl) can take over.
    let b = spawnCreatureBrain("aggressive"); // patrol
    b = stepCreatureBrain(b, { type: "ALERT" });
    expect(creatureState(b)).toBe("chase");
    // The system keeps hasTarget=true while alertTtl>0, so chase persists.
    b = stepCreatureBrain(b, sense(true, false));
    expect(creatureState(b)).toBe("chase");

    let p = spawnCreatureBrain("peaceful"); // patrol
    p = stepCreatureBrain(p, { type: "ALERT" });
    expect(creatureState(p)).toBe("flee");
    p = stepCreatureBrain(p, sense(false, true));
    expect(creatureState(p)).toBe("flee");
  });

  it("idle<->patrol drift only flips below the flip chance", () => {
    let b = spawnCreatureBrain("aggressive"); // starts patrol
    b = stepCreatureBrain(b, sense(false, false, 0.0)); // roll < 0.35 → flip
    expect(creatureState(b)).toBe("idle");
    b = stepCreatureBrain(b, sense(false, false, 0.99)); // roll >= 0.35 → stay
    expect(creatureState(b)).toBe("idle");
    b = stepCreatureBrain(b, sense(false, false, 0.1)); // flip back
    expect(creatureState(b)).toBe("patrol");
  });

  it("survives a multi-tick perception sequence deterministically", () => {
    let b = spawnCreatureBrain("aggressive");
    const trace: string[] = [];
    const ticks = [
      sense(false, false, 0.1), // patrol -> idle (flip)
      sense(true, false), // idle -> chase (acquire)
      sense(true, false), // stay chase
      sense(false, false, 0.99), // lose target -> patrol
    ];
    for (const t of ticks) {
      b = stepCreatureBrain(b, t);
      trace.push(creatureState(b));
    }
    expect(trace).toEqual(["idle", "chase", "chase", "patrol"]);
  });
});
