import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { DirectorSystem, type CombatantRef } from "./DirectorSystem";
import { ThreatSystem } from "./ThreatSystem";
import { FACTION, type FactionId } from "./Factions";

// ---------------------------------------------------------------------------
// World-director defensive caps — "never spawn endless raids" (headless).
// ---------------------------------------------------------------------------
// Targeting, the friendly-fire gate, decay and forget live in
// directorTargeting.test.ts. This file pins the SAFETY RAILS that keep the
// combat brain from growing without limit under adversarial / runaway input:
//   - DirectorSystem.addCombatant stops indexing past MAX_COMBATANTS (1024)
//     but keeps updating already-known ids, and
//   - ThreatSystem's internal bounds — a single value clamps at MAX_THREAT
//     (1000), a seeker remembers at most MAX_TARGETS_PER_SEEKER (16) targets
//     (dropping its weakest grudge), the table count never exceeds MAX_SEEKERS
//     (512, oldest evicted first), and malformed input (NaN/Infinity/negative
//     amounts and dt) is rejected without corrupting any table.
// These constants are module-private; the literals below mirror the source.
// Nothing renders or imports Engine.ts — pure deterministic core coverage.
// ---------------------------------------------------------------------------

/** Mirrors DirectorSystem.MAX_COMBATANTS (module-private). */
const MAX_COMBATANTS = 1024;
/** Mirrors ThreatSystem.MAX_SEEKERS (module-private). */
const MAX_SEEKERS = 512;
/** Mirrors ThreatSystem.MAX_TARGETS_PER_SEEKER (module-private). */
const MAX_TARGETS_PER_SEEKER = 16;
/** Mirrors ThreatSystem.MAX_THREAT (module-private). */
const MAX_THREAT = 1000;

/** A minimal live combatant ref (no `hurt`; these tests only index, not damage). */
function combatant(id: string, factionId: FactionId = FACTION.MONSTER): CombatantRef {
  return { id, factionId, pos: new THREE.Vector3(0, 0, 0), alive: true };
}

describe("DirectorSystem.addCombatant — MAX_COMBATANTS cap (headless)", () => {
  it("stops indexing new ids once MAX_COMBATANTS are registered", () => {
    const director = new DirectorSystem();
    director.beginFrame(0);

    // Fill the index exactly to capacity with unique ids.
    for (let i = 0; i < MAX_COMBATANTS; i++) {
      director.addCombatant(combatant(`m-${i}`));
    }

    // One more brand-new id past the cap must be dropped: a seeker can still
    // find an in-cap foe but never the over-cap one.
    director.addCombatant(combatant("overflow"));

    // The over-cap id is not acquirable (it was never indexed). We prove this by
    // placing only the overflow combatant far away and everyone else co-located
    // at the origin, then confirming the overflow id is never the pick.
    // Simpler + exact: re-register a known in-cap id (update path) still works,
    // while a fresh over-cap id is rejected — asserted via acquireTarget below.
    const seeker = {
      id: "seeker",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 1000,
    };
    // Every indexed foe is at the origin (distance 0), so SOME foe is acquired.
    expect(director.acquireTarget(seeker)).not.toBeNull();

    // Now build a clean frame where ONLY the over-cap id would be in range, to
    // prove it was never indexed: fill the cap with far-away foes, then try to
    // add a near overflow foe — if it were indexed it would win on distance.
    director.beginFrame(0);
    for (let i = 0; i < MAX_COMBATANTS; i++) {
      const ref = combatant(`far-${i}`);
      ref.pos.set(900, 0, 0); // all far foes clustered far away
      director.addCombatant(ref);
    }
    const nearOverflow = combatant("near-overflow");
    nearOverflow.pos.set(1, 0, 0); // would be the closest foe IF indexed
    director.addCombatant(nearOverflow);

    const picked = director.acquireTarget(seeker);
    expect(picked).not.toBeNull();
    // The near overflow foe was dropped by the cap, so a far foe is chosen.
    expect(picked!.id).not.toBe("near-overflow");
    expect(picked!.id.startsWith("far-")).toBe(true);
  });

  it("still UPDATES an already-known id even when the index is full", () => {
    const director = new DirectorSystem();
    director.beginFrame(0);

    // Reserve slot 0 for a known foe placed far away.
    const known = combatant("known");
    known.pos.set(900, 0, 0);
    director.addCombatant(known);

    // Fill the rest of the index to capacity with other far foes.
    for (let i = 0; i < MAX_COMBATANTS - 1; i++) {
      const ref = combatant(`m-${i}`);
      ref.pos.set(900, 0, 0);
      director.addCombatant(ref);
    }

    // Index is now full. Re-register the KNOWN id (same id) with a new, near
    // position. addCombatant must take the update path (has(id) === true) and
    // overwrite the stored ref rather than reject it.
    const knownMoved = combatant("known");
    knownMoved.pos.set(1, 0, 0); // now the closest foe in the field
    director.addCombatant(knownMoved);

    const picked = director.acquireTarget({
      id: "seeker",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 1000,
    });
    expect(picked).not.toBeNull();
    // The updated near position wins on distance → the known id is the pick,
    // proving the update landed despite a full index.
    expect(picked!.id).toBe("known");
  });

  it("never indexes a dead combatant (cap aside)", () => {
    const director = new DirectorSystem();
    director.beginFrame(0);
    const dead: CombatantRef = {
      id: "dead",
      factionId: FACTION.MONSTER,
      pos: new THREE.Vector3(1, 0, 0),
      alive: false,
    };
    director.addCombatant(dead);
    expect(
      director.acquireTarget({
        id: "seeker",
        factionId: FACTION.VILLAGE,
        pos: new THREE.Vector3(0, 0, 0),
        sight: 1000,
      }),
    ).toBeNull();
  });
});

describe("ThreatSystem — MAX_THREAT clamp (headless)", () => {
  it("clamps a single grudge at MAX_THREAT no matter how much is added", () => {
    const threat = new ThreatSystem();
    // One huge add clamps immediately.
    threat.add("seeker", "target", 5_000);
    expect(threat.get("seeker", "target")).toBe(MAX_THREAT);

    // Many further adds cannot push it past the ceiling.
    for (let i = 0; i < 50; i++) threat.add("seeker", "target", 1_000);
    expect(threat.get("seeker", "target")).toBe(MAX_THREAT);
  });

  it("accumulates incrementally up to — but never beyond — MAX_THREAT", () => {
    const threat = new ThreatSystem();
    threat.add("seeker", "target", 600);
    expect(threat.get("seeker", "target")).toBe(600);
    threat.add("seeker", "target", 600); // 1200 → clamps to 1000
    expect(threat.get("seeker", "target")).toBe(MAX_THREAT);
  });
});

describe("ThreatSystem — MAX_TARGETS_PER_SEEKER cap + weakest-grudge eviction (headless)", () => {
  it("remembers at most MAX_TARGETS_PER_SEEKER targets, dropping the weakest grudge", () => {
    const threat = new ThreatSystem();

    // Seed the table to capacity with ASCENDING threat so target-0 is weakest.
    for (let i = 0; i < MAX_TARGETS_PER_SEEKER; i++) {
      threat.add("seeker", `t-${i}`, (i + 1) * 10); // t-0=10 (weakest) … t-15=160
    }
    // All capacity targets are present.
    for (let i = 0; i < MAX_TARGETS_PER_SEEKER; i++) {
      expect(threat.get("seeker", `t-${i}`)).toBe((i + 1) * 10);
    }

    // A brand-new target arrives → the weakest grudge (t-0) is evicted to make
    // room rather than letting the table grow past the cap.
    threat.add("seeker", "newcomer", 5);
    expect(threat.get("seeker", "t-0")).toBe(0); // weakest evicted
    expect(threat.get("seeker", "newcomer")).toBe(5); // newcomer kept
    // Every other prior grudge survives.
    for (let i = 1; i < MAX_TARGETS_PER_SEEKER; i++) {
      expect(threat.get("seeker", `t-${i}`)).toBe((i + 1) * 10);
    }
  });

  it("does not evict when updating an EXISTING target at capacity", () => {
    const threat = new ThreatSystem();
    for (let i = 0; i < MAX_TARGETS_PER_SEEKER; i++) {
      threat.add("seeker", `t-${i}`, (i + 1) * 10);
    }
    // Add more threat to an already-tracked target: no new key, so no eviction.
    threat.add("seeker", "t-0", 100); // 10 + 100 = 110
    expect(threat.get("seeker", "t-0")).toBe(110);
    // The full set is still intact (nothing dropped).
    for (let i = 1; i < MAX_TARGETS_PER_SEEKER; i++) {
      expect(threat.get("seeker", `t-${i}`)).toBe((i + 1) * 10);
    }
  });
});

describe("ThreatSystem — MAX_SEEKERS cap + oldest-first eviction (headless)", () => {
  it("never tracks more than MAX_SEEKERS tables, evicting the oldest first", () => {
    const threat = new ThreatSystem();

    // Fill the seeker tables exactly to capacity.
    for (let i = 0; i < MAX_SEEKERS; i++) {
      threat.add(`s-${i}`, "foe", 100);
    }
    // The oldest (s-0) and newest (s-511) are both present.
    expect(threat.get("s-0", "foe")).toBe(100);
    expect(threat.get(`s-${MAX_SEEKERS - 1}`, "foe")).toBe(100);

    // A brand-new seeker forces eviction of the OLDEST table (insertion order).
    threat.add("s-new", "foe", 100);
    expect(threat.get("s-0", "foe")).toBe(0); // oldest evicted
    expect(threat.get("s-new", "foe")).toBe(100); // newest kept
    // The second-oldest survived (only ONE table was evicted).
    expect(threat.get("s-1", "foe")).toBe(100);
  });

  it("updating an EXISTING seeker at capacity does not evict anyone", () => {
    const threat = new ThreatSystem();
    for (let i = 0; i < MAX_SEEKERS; i++) {
      threat.add(`s-${i}`, "foe", 100);
    }
    // Re-add to an existing seeker (no new table) → oldest must survive.
    threat.add("s-5", "foe", 50);
    expect(threat.get("s-5", "foe")).toBe(150);
    expect(threat.get("s-0", "foe")).toBe(100); // not evicted
  });
});

describe("ThreatSystem — malformed input is rejected without corrupting tables (headless)", () => {
  it("ignores NaN / Infinity / non-positive amounts on add()", () => {
    const threat = new ThreatSystem();
    threat.add("seeker", "target", NaN);
    threat.add("seeker", "target", Infinity);
    threat.add("seeker", "target", -Infinity);
    threat.add("seeker", "target", 0);
    threat.add("seeker", "target", -50);
    // None of the above created a table or an entry.
    expect(threat.get("seeker", "target")).toBe(0);

    // A subsequent VALID add still works cleanly on top of the rejected ones.
    threat.add("seeker", "target", 25);
    expect(threat.get("seeker", "target")).toBe(25);

    // A bad add against an existing entry leaves it untouched.
    threat.add("seeker", "target", NaN);
    threat.add("seeker", "target", Infinity);
    expect(threat.get("seeker", "target")).toBe(25);
  });

  it("ignores NaN / Infinity / non-positive dt on decay() (no corruption)", () => {
    const threat = new ThreatSystem();
    threat.add("seeker", "target", 100);

    threat.decay(NaN);
    threat.decay(Infinity);
    threat.decay(-Infinity);
    threat.decay(0);
    threat.decay(-1);
    // The grudge is unchanged by every malformed decay step.
    expect(threat.get("seeker", "target")).toBe(100);

    // A valid decay still ages it (proves the table wasn't corrupted).
    threat.decay(1); // factor e^-0.5 ≈ 0.6065
    const aged = threat.get("seeker", "target");
    expect(aged).toBeGreaterThan(60);
    expect(aged).toBeLessThan(62);
  });

  it("decay() on an empty system is a no-op (no throw)", () => {
    const threat = new ThreatSystem();
    expect(() => threat.decay(1)).not.toThrow();
    expect(threat.get("seeker", "target")).toBe(0);
  });
});
