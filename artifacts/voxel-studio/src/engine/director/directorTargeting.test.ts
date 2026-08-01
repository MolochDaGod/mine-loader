import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { DirectorSystem, PLAYER_ID, type CombatantRef } from "./DirectorSystem";
import { FACTION, type FactionId } from "./Factions";
import {
  basicInstance,
  defaultCombatStats,
  resolveDamage,
  type CombatStats,
  type DamageInstance,
  type DamageOutcome,
} from "../combat/stats";

// ---------------------------------------------------------------------------
// World-director targeting + damage broker (headless).
// ---------------------------------------------------------------------------
// Separate from the high-level beat scheduler (directorBeats.test.ts) and from
// the full creature sim (aiSimulation.test.ts), these cases drive the
// DirectorSystem's per-frame combat brain DIRECTLY through stub CombatantRefs:
//   - the faction-gated `damage` broker that enforces friendly fire and feeds
//     retaliation threat back onto the attacker,
//   - `acquireTarget` scoring (threat * BIAS - distance) + sight gating, and
//   - threat ageing (`decay`) and `forget` dropping a dead entity.
// Nothing renders or imports Engine.ts — pure deterministic core coverage.
// ---------------------------------------------------------------------------

/** A stub combatant whose `hurt` resolves real damage against an owned stat
 *  sheet, so the broker's "a landed hit reduces health" contract is exercised
 *  end-to-end. Exposes the live stats so assertions can read remaining health. */
interface StubCombatant {
  ref: CombatantRef;
  stats: CombatStats;
  /** Every DamageInstance the broker delivered to this combatant (in order). */
  hits: DamageInstance[];
}

function stubCombatant(
  id: string,
  factionId: FactionId,
  pos: [number, number, number],
  opts?: { alive?: boolean; canHurt?: boolean; stats?: Partial<CombatStats> },
): StubCombatant {
  const stats = defaultCombatStats(opts?.stats);
  const hits: DamageInstance[] = [];
  const canHurt = opts?.canHurt ?? true;
  const hurt = (dmg: DamageInstance): DamageOutcome | null => {
    hits.push(dmg);
    return resolveDamage(stats, dmg);
  };
  const ref: CombatantRef = {
    id,
    factionId,
    pos: new THREE.Vector3(...pos),
    alive: opts?.alive ?? true,
    ...(canHurt ? { hurt } : {}),
  };
  return { ref, stats, hits };
}

/** A fresh director with the player anchored at the origin this frame. */
function frame(playerPos: THREE.Vector3 | null = new THREE.Vector3(0, 0, 0)) {
  const director = new DirectorSystem();
  director.beginFrame(0); // dt=0 so threat doesn't decay inside a setup frame
  director.setPlayer(playerPos);
  return director;
}

describe("DirectorSystem damage broker — friendly fire gate (headless)", () => {
  it("lands a hit only on a HOSTILE target and feeds retaliation threat onto the attacker", () => {
    const director = frame(null);
    const monster = stubCombatant("monster-1", FACTION.MONSTER, [3, 0, 0]);
    director.addCombatant(monster.ref);

    const out = director.damage(
      "village-1",
      FACTION.VILLAGE,
      "monster-1",
      basicInstance(20),
      monster.ref.pos,
    );

    // The hit landed: outcome returned, 20 dmg reached health, and the stub's
    // owned stat sheet was actually reduced (broker delegated to ref.hurt).
    expect(out).not.toBeNull();
    expect(out!.final).toBe(20);
    expect(monster.stats.health).toBe(80);
    expect(monster.hits.length).toBe(1);

    // Retaliation: the victim now holds threat toward its attacker equal to the
    // damage dealt, so it will fight back on the next acquireTarget.
    expect(director.threat.get("monster-1", "village-1")).toBe(20);
    // …but the attacker holds no fresh threat from merely striking.
    expect(director.threat.get("village-1", "monster-1")).toBe(0);
  });

  it("blocks SAME-faction friendly fire (returns null, no health lost, no threat)", () => {
    const director = frame(null);
    const ally = stubCombatant("monster-2", FACTION.MONSTER, [2, 0, 0]);
    director.addCombatant(ally.ref);

    const out = director.damage(
      "monster-1",
      FACTION.MONSTER,
      "monster-2",
      basicInstance(50),
      ally.ref.pos,
    );

    expect(out).toBeNull();
    expect(ally.stats.health).toBe(100); // untouched
    expect(ally.hits.length).toBe(0); // ref.hurt was never even called
    expect(director.threat.get("monster-2", "monster-1")).toBe(0);
  });

  it("blocks ALLIED cross-faction friendly fire (player faction striking village)", () => {
    const director = frame(null);
    const townsfolk = stubCombatant("village-1", FACTION.VILLAGE, [1, 0, 0]);
    director.addCombatant(townsfolk.ref);

    // player + village are allied in the default registry → no friendly fire.
    const out = director.damage(
      "ally-1",
      FACTION.PLAYER,
      "village-1",
      basicInstance(40),
      townsfolk.ref.pos,
    );

    expect(out).toBeNull();
    expect(townsfolk.stats.health).toBe(100);
    expect(townsfolk.hits.length).toBe(0);
  });

  it("returns null for an unregistered, dead, or un-hurtable target", () => {
    const director = frame(null);

    // (a) target never registered this frame.
    expect(
      director.damage("monster-1", FACTION.MONSTER, "ghost", basicInstance(10), new THREE.Vector3()),
    ).toBeNull();

    // (b) registered but dead — addCombatant drops the dead ref, so it is also
    // simply absent (the broker can't land a hit on it).
    const dead = stubCombatant("village-dead", FACTION.VILLAGE, [1, 0, 0], { alive: false });
    director.addCombatant(dead.ref);
    expect(
      director.damage("monster-1", FACTION.MONSTER, "village-dead", basicInstance(10), dead.ref.pos),
    ).toBeNull();
    expect(dead.stats.health).toBe(100);

    // (c) registered + hostile, but no `hurt` impl (e.g. its HP lives elsewhere):
    // the director may TARGET it but the broker can't hurt it.
    const noHurt = stubCombatant("village-nohurt", FACTION.VILLAGE, [1, 0, 0], { canHurt: false });
    director.addCombatant(noHurt.ref);
    expect(
      director.damage(
        "monster-1",
        FACTION.MONSTER,
        "village-nohurt",
        basicInstance(10),
        noHurt.ref.pos,
      ),
    ).toBeNull();
  });

  it("does not add retaliation threat when a hit deals zero final damage", () => {
    const director = frame(null);
    // A target whose armour fully soaks small hits: 1000 armour pool at 0.9
    // toughness cuts 90% of a tiny hit, but health still drops a little — so
    // instead make the incoming amount zero to prove the >0 gate.
    const target = stubCombatant("monster-1", FACTION.MONSTER, [2, 0, 0]);
    director.addCombatant(target.ref);

    const out = director.damage(
      "village-1",
      FACTION.VILLAGE,
      "monster-1",
      basicInstance(0),
      target.ref.pos,
    );

    expect(out).not.toBeNull();
    expect(out!.final).toBe(0);
    // No threat is fed back for a hit that reached no health.
    expect(director.threat.get("monster-1", "village-1")).toBe(0);
  });
});

describe("DirectorSystem acquireTarget — scoring + sight gating (headless)", () => {
  it("ignores allied / neutral combatants and only ever picks a HOSTILE foe", () => {
    const director = frame(null);
    const ally = stubCombatant("village-1", FACTION.VILLAGE, [2, 0, 0]); // allied → skip
    const neutral = stubCombatant("wild-1", FACTION.WILD, [2, 0, 0]); // neutral → skip
    const foe = stubCombatant("monster-1", FACTION.MONSTER, [5, 0, 0]); // hostile → pick
    director.addCombatant(ally.ref);
    director.addCombatant(neutral.ref);
    director.addCombatant(foe.ref);

    const target = director.acquireTarget({
      id: "village-2",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 50,
    });

    expect(target).not.toBeNull();
    expect(target!.id).toBe("monster-1");
  });

  it("prefers the CLOSER of two equal-threat foes", () => {
    const director = frame(null);
    const near = stubCombatant("monster-near", FACTION.MONSTER, [4, 0, 0]);
    const far = stubCombatant("monster-far", FACTION.MONSTER, [20, 0, 0]);
    director.addCombatant(near.ref);
    director.addCombatant(far.ref);

    const target = director.acquireTarget({
      id: "village-1",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 50,
    });

    expect(target!.id).toBe("monster-near");
  });

  it("prefers the HIGHER-threat of two equal-distance foes", () => {
    const director = frame(null);
    const calm = stubCombatant("monster-calm", FACTION.MONSTER, [10, 0, 0]);
    const hated = stubCombatant("monster-hated", FACTION.MONSTER, [-10, 0, 0]); // same distance
    director.addCombatant(calm.ref);
    director.addCombatant(hated.ref);

    // Seed aggro toward the "hated" foe so its threat term wins the tie.
    director.addThreat("village-1", "monster-hated", 100);

    const target = director.acquireTarget({
      id: "village-1",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 50,
    });

    expect(target!.id).toBe("monster-hated");
  });

  it("lets a high enough grudge override a closer foe (threat * BIAS - distance)", () => {
    const director = frame(null);
    const near = stubCombatant("monster-near", FACTION.MONSTER, [5, 0, 0]);
    const far = stubCombatant("monster-far", FACTION.MONSTER, [40, 0, 0]);
    director.addCombatant(near.ref);
    director.addCombatant(far.ref);

    // near score (no threat) = -5. far needs threat*0.6 - 40 > -5 → threat > ~58.
    director.addThreat("village-1", "monster-far", 100); // 100*0.6 - 40 = 20 > -5
    const target = director.acquireTarget({
      id: "village-1",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 50,
    });

    expect(target!.id).toBe("monster-far");
  });

  it("ignores foes beyond the seeker's sight radius", () => {
    const director = frame(null);
    const outOfSight = stubCombatant("monster-1", FACTION.MONSTER, [30, 0, 0]);
    director.addCombatant(outOfSight.ref);

    // sight 10 < distance 30 → nothing acquired even though it's hostile.
    expect(
      director.acquireTarget({
        id: "village-1",
        factionId: FACTION.VILLAGE,
        pos: new THREE.Vector3(0, 0, 0),
        sight: 10,
      }),
    ).toBeNull();

    // Widen sight past the foe and it is acquired.
    const target = director.acquireTarget({
      id: "village-1",
      factionId: FACTION.VILLAGE,
      pos: new THREE.Vector3(0, 0, 0),
      sight: 40,
    });
    expect(target!.id).toBe("monster-1");
  });

  it("targets the player when the player faction is hostile and in sight", () => {
    const director = frame(new THREE.Vector3(6, 0, 0));

    const target = director.acquireTarget({
      id: "monster-1",
      factionId: FACTION.MONSTER, // monster is hostile to player
      pos: new THREE.Vector3(0, 0, 0),
      sight: 50,
    });

    expect(target).not.toBeNull();
    expect(target!.isPlayer).toBe(true);
    expect(target!.id).toBe(PLAYER_ID);
  });

  it("never targets the player from an allied seeker", () => {
    const director = frame(new THREE.Vector3(2, 0, 0));

    // A village seeker (allied to the player) sees no hostile foes → null.
    expect(
      director.acquireTarget({
        id: "village-1",
        factionId: FACTION.VILLAGE,
        pos: new THREE.Vector3(0, 0, 0),
        sight: 50,
      }),
    ).toBeNull();
  });
});

describe("DirectorSystem threat ageing + forgetting the dead (headless)", () => {
  it("decay() ages aggro toward zero over time", () => {
    const director = new DirectorSystem();
    director.beginFrame(0);
    director.addThreat("village-1", "monster-1", 100);
    expect(director.threat.get("village-1", "monster-1")).toBe(100);

    // One second of decay (DECAY_PER_SEC 0.5 → factor e^-0.5 ≈ 0.6065).
    director.threat.decay(1);
    const after1s = director.threat.get("village-1", "monster-1");
    expect(after1s).toBeGreaterThan(60);
    expect(after1s).toBeLessThan(62);

    // beginFrame also ages threat by dt — a big step decays it further.
    director.beginFrame(2);
    const after = director.threat.get("village-1", "monster-1");
    expect(after).toBeLessThan(after1s);
  });

  it("decay() eventually prunes a faded grudge entirely (drops below FORGET_BELOW)", () => {
    const director = new DirectorSystem();
    director.addThreat("village-1", "monster-1", 10);

    // A very large dt collapses the value below the 0.5 forget floor → pruned.
    director.threat.decay(60);
    expect(director.threat.get("village-1", "monster-1")).toBe(0);
  });

  it("forget() drops a dead entity from BOTH the combatant index and threat tables", () => {
    const director = frame(null);
    const foe = stubCombatant("monster-1", FACTION.MONSTER, [4, 0, 0]);
    director.addCombatant(foe.ref);

    // The village both holds aggro toward the foe AND the foe holds aggro back.
    director.addThreat("village-1", "monster-1", 80);
    director.addThreat("monster-1", "village-1", 30);
    expect(director.threat.get("village-1", "monster-1")).toBe(80);

    // Before forgetting, the foe is acquirable.
    expect(
      director.acquireTarget({
        id: "village-1",
        factionId: FACTION.VILLAGE,
        pos: new THREE.Vector3(0, 0, 0),
        sight: 50,
      })!.id,
    ).toBe("monster-1");

    director.forget("monster-1");

    // The foe is gone from targeting…
    expect(
      director.acquireTarget({
        id: "village-1",
        factionId: FACTION.VILLAGE,
        pos: new THREE.Vector3(0, 0, 0),
        sight: 50,
      }),
    ).toBeNull();
    // …and from every threat table (its own table AND others' entries toward it).
    expect(director.threat.get("village-1", "monster-1")).toBe(0);
    expect(director.threat.get("monster-1", "village-1")).toBe(0);
  });
});
