import { describe, it, expect, vi } from "vitest";
import {
  DirectorSystem,
  type Directive,
  type DirectorHooks,
} from "./DirectorSystem";

// ---------------------------------------------------------------------------
// World-events director — the high-level "beat" scheduler (headless).
// ---------------------------------------------------------------------------
// Separate from per-frame target selection (covered in aiSimulation.test.ts)
// and from the creature FSM, the DirectorSystem also runs a slow beat layer
// that paces raids, travelling merchants, friendly reinforcements and an
// escalation dial during free play. These cases drive that layer directly
// through injected stub `DirectorHooks` (so nothing renders / imports Engine)
// and pin the cadence, the escalation→interval coupling, the boss-faction push,
// the bounded AI directive path, and the park/reset lifecycle.
// ---------------------------------------------------------------------------

/** Recording hooks plus the captured beat side-effects, so a test can assert
 *  exactly which effectful beats fired (and with what bounded arguments).
 *  `merchants` is a getter so callers always read the live count. */
interface RecordedHooks {
  hooks: DirectorHooks;
  raids: { strength: number; faction: "monster" | "boss" }[];
  reinforces: number[];
  readonly merchants: number;
}

function recordingHooks(): RecordedHooks {
  const raids: { strength: number; faction: "monster" | "boss" }[] = [];
  const reinforces: number[] = [];
  const state = { merchants: 0 };
  const hooks: DirectorHooks = {
    raid: (strength, faction) => raids.push({ strength, faction }),
    spawnMerchant: () => {
      state.merchants += 1;
    },
    reinforce: (count) => reinforces.push(count),
  };
  return {
    hooks,
    raids,
    reinforces,
    get merchants() {
      return state.merchants;
    },
  };
}

/** A fresh director wired with recording hooks, already orchestrating. */
function orchestratingDirector() {
  const rec = recordingHooks();
  const director = new DirectorSystem();
  director.setHooks(rec.hooks);
  director.setOrchestrating(true);
  return { director, rec };
}

// A dt comfortably larger than the maximum beat interval (BEAT_BASE_INTERVAL =
// 50s) so every tickDirector call fires exactly one beat — the scheduler only
// advances one beat per call regardless of how big dt is.
const BIG_DT = 60;

describe("DirectorSystem beat scheduler (headless)", () => {
  // -------------------------------------------------------------------------
  // Deterministic pacing under a QUIET field: raids, climbing escalation that
  // tightens the beat interval, and the eventual boss-faction push.
  // -------------------------------------------------------------------------
  it("paces raids when the field is quiet, climbing escalation tightens the interval, and a boss push fires", () => {
    const { director, rec } = orchestratingDirector();

    // The freshly-armed scheduler counts down a full base interval (50s).
    expect(director.status().active).toBe(true);
    expect(director.status().nextBeatIn).toBe(50);

    // Drive 8 beats with the live-hostile count held BELOW RAID_FLOOR (3): the
    // quiet field should make every beat a raid and creep escalation upward.
    const intervals: number[] = [];
    const escalations: number[] = [];
    for (let i = 0; i < 8; i++) {
      director.tickDirector(BIG_DT, 0);
      intervals.push(director.status().nextBeatIn);
      escalations.push(director.status().escalation);
    }

    // Only raids fired (a quiet field never triggers merchant / reinforce).
    expect(rec.raids.length).toBe(8);
    expect(rec.merchants).toBe(0);
    expect(rec.reinforces.length).toBe(0);

    // Escalation climbed monotonically up to the MAX_ESCALATION (5) cap…
    expect(escalations[0]).toBe(1);
    expect(Math.max(...escalations)).toBe(5);
    // …and the boss-faction push relaxes it by one when it fires, so the dial
    // settles back below the peak afterwards.
    expect(director.status().escalation).toBe(4);

    // Climbing escalation tightened the beat interval: the interval armed after
    // the first beat (escalation 0 → 50s) is strictly longer than the one armed
    // once escalation has built up (escalation 5 → 20s). The series is monotone
    // non-increasing and bottoms out at 20s, never below the 18s floor.
    expect(intervals[0]).toBe(50);
    expect(intervals[intervals.length - 1]).toBe(20);
    expect(intervals[intervals.length - 1]).toBeLessThan(intervals[0]);
    for (let i = 1; i < intervals.length; i++) {
      expect(intervals[i]).toBeLessThanOrEqual(intervals[i - 1]);
      expect(intervals[i]).toBeGreaterThanOrEqual(18);
    }

    // Raid strength scaled up with escalation (clamped to 1..3) and the heavier
    // boss-faction push fired only once escalation was high enough.
    expect(rec.raids[0].strength).toBe(1);
    expect(Math.max(...rec.raids.map((r) => r.strength))).toBe(3);
    const bossRaids = rec.raids.filter((r) => r.faction === "boss");
    expect(bossRaids.length).toBeGreaterThanOrEqual(1);
    // The boss push only appears after escalation has climbed (never on beat 1).
    expect(rec.raids[0].faction).toBe("monster");
  });

  // -------------------------------------------------------------------------
  // A BUSY field instead paces support beats — reinforcements + a merchant —
  // and never spawns a raid on top of an already-crowded battlefield.
  // -------------------------------------------------------------------------
  it("paces reinforcements and a merchant (never a raid) when the field is busy", () => {
    const { director, rec } = orchestratingDirector();

    // Hold the live-hostile count ABOVE RAID_FLOOR for 4 beats.
    for (let i = 0; i < 4; i++) director.tickDirector(BIG_DT, 10);

    // No raids while the field is crowded; reinforcements rallied and exactly
    // one merchant arrived on the 3rd beat (beatCount % 3 === 0).
    expect(rec.raids.length).toBe(0);
    expect(rec.merchants).toBe(1);
    expect(rec.reinforces.length).toBe(3);
    // Reinforcement counts are bounded (1..4).
    for (const c of rec.reinforces) {
      expect(c).toBeGreaterThanOrEqual(1);
      expect(c).toBeLessThanOrEqual(4);
    }
    // Escalation still climbed off the support beats.
    expect(director.status().escalation).toBeGreaterThan(0);
  });

  // -------------------------------------------------------------------------
  // The bounded AI directive path: only valid ops run, the list is clamped to
  // MAX_AI_DIRECTIVES, and a successful AI beat re-arms the deterministic clock.
  // -------------------------------------------------------------------------
  it("applyDirectives runs only valid bounded beats and drops out-of-vocabulary ops", () => {
    const { director, rec } = orchestratingDirector();

    // A short list mixing valid ops with an out-of-vocabulary one.
    const list = [
      { op: "raid", strength: 2 },
      { op: "frobnicate" } as unknown as Directive, // unknown → dropped
      { op: "merchant" },
      { op: "reinforce", count: 3 },
    ] as Directive[];

    const ran = director.applyDirectives(list);

    // The bogus op was dropped; the three valid beats ran and reached the hooks.
    expect(ran).toBe(3);
    expect(rec.raids.length).toBe(1);
    expect(rec.raids[0]).toEqual({ strength: 2, faction: "monster" });
    expect(rec.merchants).toBe(1);
    expect(rec.reinforces).toEqual([3]);
  });

  it("applyDirectives clamps the list to MAX_AI_DIRECTIVES (6)", () => {
    const { director, rec } = orchestratingDirector();

    // Ten valid raids — only the first MAX_AI_DIRECTIVES (6) may run.
    const list: Directive[] = Array.from({ length: 10 }, () => ({ op: "raid" }));
    const ran = director.applyDirectives(list);

    expect(ran).toBe(6);
    expect(rec.raids.length).toBe(6);
  });

  it("a successful AI beat re-arms the deterministic clock", () => {
    const { director } = orchestratingDirector();

    // Burn part of the armed interval without firing a deterministic beat
    // (50s armed − 20s elapsed = 30s remaining, > 0 so nothing fires).
    director.tickDirector(20, 5);
    expect(director.status().nextBeatIn).toBe(30);

    // Running an AI beat (raid leaves escalation untouched) resets the clock to
    // a full interval so the two cadences don't double up.
    expect(director.applyDirectives([{ op: "raid" }])).toBe(1);
    expect(director.status().nextBeatIn).toBe(50);
  });

  it("applyDirectives is inert while the scheduler is parked", () => {
    const rec = recordingHooks();
    const director = new DirectorSystem();
    director.setHooks(rec.hooks);
    // Never orchestrating → directives must not run.
    expect(director.applyDirectives([{ op: "raid" }])).toBe(0);
    expect(rec.raids.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Lifecycle: parking the scheduler freezes beats but preserves escalation,
  // and reset() clears the transient beat state.
  // -------------------------------------------------------------------------
  it("setOrchestrating(false) parks the scheduler while preserving escalation", () => {
    const { director, rec } = orchestratingDirector();

    // Build up some escalation with a few quiet-field beats.
    for (let i = 0; i < 3; i++) director.tickDirector(BIG_DT, 0);
    const builtEscalation = director.status().escalation;
    const raidsBefore = rec.raids.length;
    expect(builtEscalation).toBeGreaterThan(0);

    // Park the scheduler: no further beats fire even across a long dt, and the
    // status reports inactive — but the escalation dial is preserved.
    director.setOrchestrating(false);
    director.tickDirector(BIG_DT * 5, 0);
    expect(director.status().active).toBe(false);
    expect(director.status().nextBeatIn).toBe(0);
    expect(rec.raids.length).toBe(raidsBefore);
    expect(director.status().escalation).toBe(builtEscalation);

    // Re-enabling resumes from the preserved escalation (its tightened interval),
    // not from the base interval.
    director.setOrchestrating(true);
    expect(director.status().escalation).toBe(builtEscalation);
    expect(director.status().nextBeatIn).toBeLessThan(50);
  });

  // -------------------------------------------------------------------------
  // The narrated world-events feed: capped to the last MAX_LOG (8) beats in
  // oldest-first order, each tagged with its source, with status() handing back
  // an independent copy React readers can't mutate into the internal state.
  // -------------------------------------------------------------------------
  it("caps the feed to the LAST MAX_LOG (8) beats (drops oldest), oldest first, newest matching status().beat", () => {
    const { director } = orchestratingDirector();

    // Drive a fake clock forward one second per beat so every beat gets a unique,
    // strictly-increasing timestamp. That makes the retained entries individually
    // identifiable, so we can prove the feed keeps the LAST 8 (not the first 8).
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);

      // Fire well past MAX_LOG (8) beats, recording the entry appended by each
      // beat as we go (snapshotting the newest log entry right after each tick).
      const BEATS = 12;
      const fired: { message: string; source: string; t: number }[] = [];
      for (let i = 0; i < BEATS; i++) {
        vi.setSystemTime(1_000_000 + i * 1000);
        director.tickDirector(BIG_DT, 0);
        const snap = director.status().log;
        const newest = snap[snap.length - 1];
        fired.push({ message: newest.message, source: newest.source, t: newest.t });
      }

      const s = director.status();

      // The feed is capped to the last 8 entries even though 12 beats fired.
      expect(s.log.length).toBe(8);

      // The retained entries are exactly the LAST 8 beats that fired — the four
      // oldest were dropped. (A buggy "keep first 8" would fail this since the
      // unique timestamps make every beat individually identifiable.)
      expect(s.log.map((e) => ({ message: e.message, source: e.source, t: e.t }))).toEqual(
        fired.slice(-8),
      );

      // Oldest-first (chronological): timestamps strictly increase through the
      // feed, and the final (newest) entry's message matches the live beat label.
      for (let i = 1; i < s.log.length; i++) {
        expect(s.log[i].t).toBeGreaterThan(s.log[i - 1].t);
      }
      expect(s.log[s.log.length - 1].message).toBe(s.beat);
      expect(s.log[s.log.length - 1].t).toBe(fired[fired.length - 1].t);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tags deterministic and AI-sourced beats in the feed and at the top level", () => {
    const { director } = orchestratingDirector();

    // A deterministic beat (via the offline scheduler) is tagged "deterministic"
    // in both the feed entry and the top-level status().source.
    director.tickDirector(BIG_DT, 0);
    let s = director.status();
    expect(s.source).toBe("deterministic");
    expect(s.log[s.log.length - 1].source).toBe("deterministic");

    // An AI beat (via applyDirectives) is tagged "ai" in the freshly-appended
    // feed entry and flips the top-level source over to "ai".
    expect(director.applyDirectives([{ op: "merchant" }])).toBe(1);
    s = director.status();
    expect(s.source).toBe("ai");
    expect(s.log[s.log.length - 1].source).toBe("ai");

    // Both sources coexist in the feed in arrival order.
    expect(s.log.map((e) => e.source)).toEqual(["deterministic", "ai"]);
  });

  it("status().log is an independent copy that callers cannot mutate", () => {
    const { director } = orchestratingDirector();

    director.tickDirector(BIG_DT, 0);
    const first = director.status();
    const lengthBefore = first.log.length;

    // Mutate the returned snapshot every way a careless React reader might.
    (first.log as unknown[]).push({ message: "tampered", source: "ai", t: 0 });
    (first.log as unknown[]).length = 0;

    // A later snapshot is unaffected — the internal feed kept growing cleanly.
    director.tickDirector(BIG_DT, 0);
    const second = director.status();
    expect(second.log.length).toBe(lengthBefore + 1);
    expect(second.log.every((e) => e.message !== "tampered")).toBe(true);
  });

  it("reset() clears transient beat state (escalation, beat label, log)", () => {
    const { director } = orchestratingDirector();

    // Fire several beats so escalation, the last-beat label and the feed are
    // all non-trivial before the reset.
    for (let i = 0; i < 5; i++) director.tickDirector(BIG_DT, 0);
    expect(director.status().escalation).toBeGreaterThan(0);
    expect(director.status().log.length).toBeGreaterThan(0);
    expect(director.status().beat).not.toBe("Quiet");

    director.reset();

    const s = director.status();
    expect(s.escalation).toBe(0);
    expect(s.beat).toBe("Quiet");
    expect(s.source).toBe("deterministic");
    expect(s.log.length).toBe(0);
  });
});
