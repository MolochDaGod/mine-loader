// ---------------------------------------------------------------------------
// Locks the melee swing-direction contract: how combo steps resolve a swing
// direction (explicit `dir` vs the defaultSwingDir fallback), how swingState()
// reports phase/progress for the first-person viewmodel, and that the resolved
// direction reaches the MeleeStrikeEvent that orients the world slash VFX.
// ---------------------------------------------------------------------------

import { describe, expect, it } from "vitest";
import {
  MeleeSystem,
  defaultSwingDir,
  type MeleeProfile,
} from "./MeleeSystem";

const PROFILE: MeleeProfile = {
  reach: 3,
  arcDeg: 60,
  knockback: 10,
  staminaCost: 0, // free swings so chaining in tests never stalls on stamina
  comboWindowMs: 500,
  combo: [
    { windupMs: 100, activeMs: 100, recoverMs: 200, damageMul: 1 },
    { windupMs: 100, activeMs: 100, recoverMs: 200, damageMul: 1 },
    { windupMs: 100, activeMs: 100, recoverMs: 200, damageMul: 1.5 },
  ],
};

describe("defaultSwingDir", () => {
  it("alternates right/left and finishes multi-step chains overhead", () => {
    expect(defaultSwingDir(0, 3)).toBe("right");
    expect(defaultSwingDir(1, 3)).toBe("left");
    expect(defaultSwingDir(2, 3)).toBe("overhead"); // finisher
    // Single-step chains are a plain right swing, not an overhead.
    expect(defaultSwingDir(0, 1)).toBe("right");
  });
});

describe("swingState", () => {
  it("is null when idle and tracks phase + clamped progress through a swing", () => {
    const m = new MeleeSystem();
    m.setProfile(PROFILE);
    expect(m.swingState()).toBeNull();

    expect(m.requestAttack()).toBe(true);
    m.update(50); // halfway through the 100ms windup
    const windup = m.swingState();
    expect(windup?.phase).toBe("windup");
    expect(windup?.dir).toBe("right");
    expect(windup?.progress).toBeCloseTo(0.5, 5);

    m.update(50); // windup ends → active opens (strike fires)
    const active = m.swingState();
    expect(active?.phase).toBe("active");
    expect(active?.comboIndex).toBe(0);

    m.update(100); // active ends → recover
    expect(m.swingState()?.phase).toBe("recover");

    m.update(200); // recover ends without a buffered attack → idle
    m.update(600); // let the combo window lapse too
    expect(m.swingState()).toBeNull();
  });

  it("never reports progress above 1 even when a frame overshoots the phase", () => {
    const m = new MeleeSystem();
    m.setProfile(PROFILE);
    m.requestAttack();
    m.update(99.9); // one tick shy of the windup end
    const s = m.swingState();
    expect(s?.phase).toBe("windup");
    expect(s!.progress).toBeLessThanOrEqual(1);
    expect(s!.progress).toBeGreaterThanOrEqual(0);
  });
});

describe("MeleeStrikeEvent.dir", () => {
  /** Drive one full swing to its strike event, buffering the next combo step
   *  mid-swing so the chain continues, and return the event's dir. */
  const strikeDir = (m: MeleeSystem): string => {
    m.requestAttack();
    for (let i = 0; i < 50; i++) {
      const ev = m.update(10);
      if (ev) return ev.dir;
      m.requestAttack(); // buffer the next step (no-op while already buffered)
    }
    throw new Error("swing never produced a strike event");
  };

  it("emits the defaultSwingDir sequence (right, left, overhead finisher)", () => {
    const m = new MeleeSystem();
    m.setProfile(PROFILE);
    expect(strikeDir(m)).toBe("right");
    expect(strikeDir(m)).toBe("left");
    expect(strikeDir(m)).toBe("overhead");
  });

  it("prefers an explicit per-step dir annotation over the fallback", () => {
    const m = new MeleeSystem();
    m.setProfile({
      ...PROFILE,
      combo: [{ windupMs: 100, activeMs: 100, recoverMs: 200, damageMul: 1, dir: "thrust" }],
    });
    expect(strikeDir(m)).toBe("thrust");
  });
});
