import { describe, it, expect, beforeAll } from "vitest";
import * as THREE from "three";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { EntityModels } from "../assets/EntityModels";
import type { TargetRef } from "../director/DirectorSystem";
import { FACTION } from "../director/Factions";
import { CreatureSystem, ALERT_RADIUS, ALERT_FANOUT } from "../creatures/CreatureSystem";
import { CreatureRegistry, type CreatureDef } from "../creatures/CreatureRegistry";
import { NpcSystem, NPC_ALERT_RADIUS, NPC_ALERT_FANOUT } from "../npc/NpcSystem";
import { NpcRegistry, type NpcDef } from "../npc/NpcRegistry";
import { NavField } from "../nav/NavField";
import { NavPathfinder } from "../nav/NavPathfinder";

// ---------------------------------------------------------------------------
// Live alarm spread — white-box tests of the wiring that drives a "call to
// arms" through nearby kin.
// ---------------------------------------------------------------------------
// The pure selection step (selectAlertTargets, in alert.test.ts) and the brain
// ALERT transitions (CreatureBrain/NpcBrain tests) are already covered. What was
// only exercised indirectly is the SYSTEM wiring that sits on top of them:
//
//   - CreatureSystem.propagateAlerts — cooldown gating, faction/mood/eligibility
//     filtering, the inherited foe + CLONED last-known point, and the TTL window.
//   - NpcSystem.broadcastAlarm / reactToAlert — the same cooldown gate, faction
//     filter, cloned threat point, and TTL decay back to the daily routine.
//
// These run headless against a flat stub world (no WebGL). They reach into the
// systems' private state/methods deliberately: the alarm bookkeeping (alertCd /
// alertTtl / alertPos / inherited target) has no public getter, and asserting it
// directly is what locks the bounded behavior in against regressions — the whole
// point of the spread being capped on every axis.
// ---------------------------------------------------------------------------

/** A flat, fully walkable world: one solid ground layer at y=0, dry everywhere,
 *  exposing only the handful of ChunkWorld methods the AI systems + NavField
 *  sample. */
function flatWorld(): ChunkWorld {
  return {
    isSolid: (_x: number, y: number, _z: number) => y <= 0,
    surfaceTop: () => 0,
    columnTop: () => 0,
    isWet: () => false,
    nearestDry: (x: number, z: number) => ({ x, z }),
  } as unknown as ChunkWorld;
}

const stubEffects = (): EffectsSystem => ({ spawn: () => {} }) as unknown as EffectsSystem;
const stubModels = (): EntityModels => ({}) as unknown as EntityModels;

/** Squared distance on the XZ plane (height ignored) — the metric the alert
 *  radius + fan-out ranking use. */
function xzDist2(a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

/** Node has no DOM; the NPC name-tag's getContext() returning null makes makeTag
 *  skip drawing (it guards on `if (ctx)`). */
function installCanvasStub(): void {
  const g = globalThis as unknown as { document?: unknown };
  if (typeof g.document === "undefined") {
    g.document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    };
  }
}

// --------------------------------------------------------------------------
// Creature fixtures
// --------------------------------------------------------------------------

const CREATURE_BASE = {
  color: 0x88cc88,
  fleeColor: 0xddee66,
  bodyRadius: 0.4,
  bodyHeight: 1.2,
  maxSpeed: 4,
  maxForce: 14,
  sight: 40,
  hp: 5,
  fly: false,
  flock: false,
};

/** Two aggressive types that share the (default, mood-derived) MONSTER faction,
 *  plus a third aggressive type pinned to a DIFFERENT faction so the faction
 *  filter can be isolated. */
function makeCreatureRegistry(): CreatureRegistry {
  const reg = new CreatureRegistry();
  const wolf: CreatureDef = {
    ...CREATURE_BASE,
    id: "wolf",
    label: "Wolf",
    mood: "aggressive",
    touchDamage: 6,
  };
  const wolfKin: CreatureDef = { ...wolf, id: "wolfKin", label: "Wolf Kin" };
  // Same aggressive mood, but a different faction (BOSS) — must NOT be woken by
  // a wolf's shout even when standing right next to it.
  const ogre: CreatureDef = {
    ...wolf,
    id: "ogre",
    label: "Ogre",
    faction: FACTION.BOSS,
  };
  reg.register(wolf);
  reg.register(wolfKin);
  reg.register(ogre);
  return reg;
}

interface CreatureSys {
  individuals: Array<{
    id: string;
    state: string;
    target: TargetRef | null;
    alertCd: number;
    alertTtl: number;
    alertPos?: THREE.Vector3;
  }>;
  propagateAlerts(dt: number): void;
}

function makeCreatures(): CreatureSystem {
  const scene = new THREE.Scene();
  return new CreatureSystem(scene, stubEffects(), flatWorld(), makeCreatureRegistry(), stubModels());
}

/** Reach into a CreatureSystem's private individuals + propagateAlerts. */
function asCreatureSys(c: CreatureSystem): CreatureSys {
  return c as unknown as CreatureSys;
}

/** Put a creature into the "broadcasting" state: an aggressive mind locked onto a
 *  foe at `threatPos`. Returns the live threat ref (so tests can mutate it). */
function arm(b: CreatureSys["individuals"][number], threatPos: THREE.Vector3): TargetRef {
  const threat: TargetRef = { id: "foe", pos: threatPos, factionId: FACTION.PLAYER };
  b.state = "chase";
  b.target = threat;
  b.alertCd = 0;
  return threat;
}

// --------------------------------------------------------------------------
// NPC fixtures
// --------------------------------------------------------------------------

const NPC_BASE = {
  name: "Townsfolk",
  role: "Villager",
  personality: "p",
  knowledge: "k",
  greeting: "g",
  color: 0x888888,
  accent: 0x999999,
  allowedIntents: ["none" as const],
};

function makeNpcRegistry(): NpcRegistry {
  const reg = new NpcRegistry();
  const town: NpcDef = { ...NPC_BASE, id: "town" };
  const townKin: NpcDef = { ...NPC_BASE, id: "townKin" };
  // A hostile NPC: different faction, so a villager's alarm must skip it.
  const raider: NpcDef = { ...NPC_BASE, id: "raider", faction: FACTION.MONSTER };
  reg.register(town);
  reg.register(townKin);
  reg.register(raider);
  return reg;
}

interface NpcSys {
  npcs: Array<{
    uid: number;
    state: string;
    alarmed: boolean;
    alertCd: number;
    alertTtl: number;
    alertPos?: THREE.Vector3;
    factionId: string;
  }>;
  broadcastAlarm(n: NpcSys["npcs"][number], threat: TargetRef): void;
}

function makeNpcs(): NpcSystem {
  const scene = new THREE.Scene();
  const world = flatWorld();
  const nav = new NavPathfinder(new NavField(world));
  return new NpcSystem(scene, world, makeNpcRegistry(), nav, stubEffects());
}

function asNpcSys(s: NpcSystem): NpcSys {
  return s as unknown as NpcSys;
}

// --------------------------------------------------------------------------

describe("CreatureSystem.propagateAlerts (live alarm spread)", () => {
  it("a broadcaster wakes eligible same-faction kin: inherits the foe + a fresh TTL", () => {
    const sys = makeCreatures();
    expect(sys.spawn("wolf", 0, 0)).toBe(true);
    expect(sys.spawn("wolfKin", 3, 0)).toBe(true);
    const cs = asCreatureSys(sys);
    const [b, r] = cs.individuals;
    expect(r.state).toBe("patrol"); // eligible: calm

    const threat = arm(b, new THREE.Vector3(10, 1, 10));
    cs.propagateAlerts(1 / 60);

    expect(r.alertTtl).toBeGreaterThan(0); // woken for the ALERT_TTL window
    expect(r.state).toBe("chase"); // ALERT -> chase for an aggressive mind
    expect(r.target).toBe(threat); // inherited the broadcaster's live foe
    expect(b.alertCd).toBeGreaterThan(0); // broadcaster's shout is now on cooldown
    sys.dispose();
  });

  it("the woken kin stores a CLONE of the threat point, not a live reference", () => {
    const sys = makeCreatures();
    sys.spawn("wolf", 0, 0);
    sys.spawn("wolfKin", 3, 0);
    const cs = asCreatureSys(sys);
    const [b, r] = cs.individuals;

    const threatPos = new THREE.Vector3(10, 1, 10);
    arm(b, threatPos);
    cs.propagateAlerts(1 / 60);
    expect(r.alertPos).toBeDefined();
    expect(r.alertPos!.x).toBe(10);
    expect(r.alertPos!.z).toBe(10);

    // Move the source point AFTER the broadcast — the woken kin's last-known
    // point must not follow it (it is a clone, not a shared ref).
    threatPos.set(99, 99, 99);
    expect(r.alertPos!.x).toBe(10);
    expect(r.alertPos!.z).toBe(10);
    sys.dispose();
  });

  it("a broadcaster on cooldown wakes nobody (its shout is suppressed)", () => {
    const sys = makeCreatures();
    sys.spawn("wolf", 0, 0);
    sys.spawn("wolfKin", 3, 0);
    const cs = asCreatureSys(sys);
    const [b, r] = cs.individuals;

    arm(b, new THREE.Vector3(10, 1, 10));
    b.alertCd = 1.0; // still cooling down from a previous shout
    cs.propagateAlerts(1 / 60);

    expect(r.alertTtl).toBe(0); // not woken
    expect(r.target).toBeFalsy(); // foe not inherited
    expect(b.alertCd).toBeLessThan(1.0); // cooldown still ticks down
    sys.dispose();
  });

  it("only same-faction, eligible kin are woken (wrong faction + busy kin are skipped)", () => {
    const sys = makeCreatures();
    sys.spawn("wolf", 0, 0); // broadcaster (MONSTER)
    sys.spawn("wolfKin", 2, 0); // same faction, calm -> woken
    sys.spawn("ogre", -2, 0); // different faction (BOSS) -> skipped
    sys.spawn("wolfKin", 0, 2); // same faction but already busy -> skipped
    const cs = asCreatureSys(sys);
    const [b, kinSame, kinFaction, kinBusy] = cs.individuals;

    // The busy kin is mid-chase with no foe (so it is not itself a broadcaster).
    kinBusy.state = "chase";
    kinBusy.target = null;

    arm(b, new THREE.Vector3(8, 1, 0));
    cs.propagateAlerts(1 / 60);

    expect(kinSame.alertTtl).toBeGreaterThan(0); // eligible -> woken
    expect(kinFaction.alertTtl).toBe(0); // wrong faction -> skipped
    expect(kinBusy.alertTtl).toBe(0); // not calm (idle/patrol) -> skipped
    sys.dispose();
  });

  it("one shout wakes at most ALERT_FANOUT kin — the nearest — and no more", () => {
    const sys = makeCreatures();
    // Pack many eligible same-faction kin well inside the shout radius, at
    // strictly increasing distances so "nearest" is unambiguous. The broadcaster
    // is spawned LAST so the propagateAlerts sweep reaches it only after every
    // (still-calm) kin, isolating a SINGLE shout: woken kin become chasers, but
    // they sit earlier in the list and are never revisited this sweep.
    const COUNT = ALERT_FANOUT + 4;
    for (let i = 1; i <= COUNT; i++) {
      expect(sys.spawn("wolfKin", i, 0)).toBe(true); // x = 1..COUNT, all < ALERT_RADIUS
    }
    expect(sys.spawn("wolf", 0, 0)).toBe(true); // broadcaster at the origin, last in list
    const cs = asCreatureSys(sys);
    const list = cs.individuals;
    const b = list[list.length - 1];

    arm(b, new THREE.Vector3(40, 1, 40));
    cs.propagateAlerts(1 / 60);

    const kin = list.slice(0, COUNT);
    const woken = kin.filter((k) => k.alertTtl > 0);
    expect(woken.length).toBe(ALERT_FANOUT); // capped — never the whole crowd
    // The woken set is exactly the ALERT_FANOUT nearest (by XZ distance to the
    // broadcaster); every farther kin stays calm and untouched.
    const ranked = [...kin].sort((p, q) => xzDist2(p.pos, b.pos) - xzDist2(q.pos, b.pos));
    ranked.forEach((k, idx) => {
      const woke = k.alertTtl > 0;
      expect(woke).toBe(idx < ALERT_FANOUT);
      if (!woke) expect(k.state).toBe("patrol"); // untouched
    });
    sys.dispose();
  });

  it("kin just outside ALERT_RADIUS are never woken; kin just inside are", () => {
    const sys = makeCreatures();
    // Two lone kin straddling the radius boundary on the XZ plane. Broadcaster
    // spawned last again so only its single shout fires (no cascade relay).
    // Spawn snaps to integer columns (pos = round(x)+0.5) and the broadcaster
    // sits at x=0.5, so a kin spawned at x maps to an XZ distance of round(x).
    expect(sys.spawn("wolfKin", ALERT_RADIUS - 1, 0)).toBe(true); // dist ~13 < 14: inside
    expect(sys.spawn("wolfKin", ALERT_RADIUS + 1, 0)).toBe(true); // dist ~15 > 14: outside
    expect(sys.spawn("wolf", 0, 0)).toBe(true);
    const cs = asCreatureSys(sys);
    const [inside, outside, b] = cs.individuals;

    arm(b, new THREE.Vector3(40, 1, 40));
    cs.propagateAlerts(1 / 60);

    expect(inside.alertTtl).toBeGreaterThan(0); // within reach -> woken
    expect(outside.alertTtl).toBe(0); // beyond reach -> calm
    expect(outside.state).toBe("patrol");
    sys.dispose();
  });

  it("the radius is measured on the XZ plane, ignoring vertical separation", () => {
    const sys = makeCreatures();
    // XZ distance inside the radius but parked atop a tall column, so the 3D
    // distance is well beyond ALERT_RADIUS. A shout is a flat ground-plane wave:
    // height must not exclude it.
    expect(sys.spawn("wolfKin", ALERT_RADIUS - 1, 0)).toBe(true);
    expect(sys.spawn("wolf", 0, 0)).toBe(true);
    const cs = asCreatureSys(sys);
    const [kin, b] = cs.individuals;
    (kin as unknown as { pos: THREE.Vector3 }).pos.y = 100;

    arm(b, new THREE.Vector3(40, 1, 40));
    cs.propagateAlerts(1 / 60);

    expect(kin.alertTtl).toBeGreaterThan(0); // vertical gap ignored
    sys.dispose();
  });

  it("a woken creature stops reacting once its TTL lapses", () => {
    const sys = makeCreatures();
    sys.spawn("wolf", 0, 0);
    sys.spawn("wolfKin", 3, 0);
    const cs = asCreatureSys(sys);
    const [b, r] = cs.individuals;

    arm(b, new THREE.Vector3(10, 1, 10));
    cs.propagateAlerts(1 / 60);
    expect(r.state).toBe("chase");
    expect(r.alertTtl).toBeGreaterThan(0);

    // Run real ticks with no player and no director: nothing re-broadcasts, so
    // the woken creature's TTL simply decays and it stands back down.
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    for (let i = 0; i < 60; i++) sys.update(0.2, camera, null, null);

    expect(r.alertTtl).toBe(0); // window elapsed
    expect(r.state).not.toBe("chase"); // returned to patrol/idle
    sys.dispose();
  });
});

describe("NpcSystem.broadcastAlarm / reactToAlert (village alarm spread)", () => {
  beforeAll(installCanvasStub);

  it("a villager's alarm wakes eligible same-faction kin with a fresh react window", () => {
    const sys = makeNpcs();
    expect(sys.spawn("town", 0, 0)).not.toBeNull();
    expect(sys.spawn("townKin", 3, 0)).not.toBeNull();
    const ns = asNpcSys(sys);
    const [b, r] = ns.npcs;

    const threat: TargetRef = {
      id: "raid",
      pos: new THREE.Vector3(20, 1, 20),
      factionId: FACTION.MONSTER,
    };
    ns.broadcastAlarm(b, threat);

    expect(r.alertTtl).toBeGreaterThan(0); // woken for NPC_ALERT_TTL
    expect(r.alarmed).toBe(true); // routine dropped so CALM resets cleanly later
    expect(b.alertCd).toBeGreaterThan(0); // broadcaster on cooldown
    sys.dispose();
  });

  it("the woken villager stores a CLONE of the threat point, not a live reference", () => {
    const sys = makeNpcs();
    sys.spawn("town", 0, 0);
    sys.spawn("townKin", 3, 0);
    const ns = asNpcSys(sys);
    const [b, r] = ns.npcs;

    const threatPos = new THREE.Vector3(20, 1, 20);
    ns.broadcastAlarm(b, { id: "raid", pos: threatPos, factionId: FACTION.MONSTER });
    expect(r.alertPos).toBeDefined();
    expect(r.alertPos!.x).toBe(20);
    expect(r.alertPos!.z).toBe(20);

    threatPos.set(99, 99, 99); // move the source AFTER the broadcast
    expect(r.alertPos!.x).toBe(20);
    expect(r.alertPos!.z).toBe(20);
    sys.dispose();
  });

  it("a villager on cooldown raises nobody (its alarm is suppressed)", () => {
    const sys = makeNpcs();
    sys.spawn("town", 0, 0);
    sys.spawn("townKin", 3, 0);
    const ns = asNpcSys(sys);
    const [b, r] = ns.npcs;

    b.alertCd = 1.0; // still cooling down
    ns.broadcastAlarm(b, { id: "raid", pos: new THREE.Vector3(20, 1, 20), factionId: FACTION.MONSTER });

    expect(r.alertTtl).toBe(0); // not woken
    expect(r.alarmed).toBe(false);
    sys.dispose();
  });

  it("only same-faction, eligible kin are alarmed (foes, talkers + already-alerted skipped)", () => {
    const sys = makeNpcs();
    sys.spawn("town", 0, 0); // broadcaster (VILLAGE)
    sys.spawn("townKin", 2, 0); // same faction, calm -> woken
    sys.spawn("raider", -2, 0); // hostile faction -> skipped
    sys.spawn("townKin", 0, 2); // same faction but talking -> skipped
    sys.spawn("townKin", 0, -2); // same faction but already alerted -> skipped
    const ns = asNpcSys(sys);
    const [b, kinSame, kinFoe, kinTalking, kinAlerted] = ns.npcs;

    kinTalking.state = "talking";
    kinAlerted.alertTtl = 2; // already reacting to an earlier shout

    ns.broadcastAlarm(b, { id: "raid", pos: new THREE.Vector3(8, 1, 0), factionId: FACTION.MONSTER });

    expect(kinSame.alertTtl).toBeGreaterThan(0); // eligible -> woken
    expect(kinFoe.alertTtl).toBe(0); // wrong faction -> skipped
    expect(kinTalking.alertTtl).toBe(0); // talking -> skipped
    expect(kinAlerted.alertTtl).toBe(2); // unchanged (was not eligible to re-wake)
    sys.dispose();
  });

  it("one alarm wakes at most NPC_ALERT_FANOUT kin — the nearest — and no more", () => {
    const sys = makeNpcs();
    // Pack many eligible same-faction kin inside the alarm radius at increasing
    // distances. broadcastAlarm is a single direct call (not a sweep), so it
    // raises one alarm whose fan-out is the only bound under test.
    const COUNT = NPC_ALERT_FANOUT + 4;
    expect(sys.spawn("town", 0, 0)).not.toBeNull(); // broadcaster
    for (let i = 1; i <= COUNT; i++) {
      expect(sys.spawn("townKin", i, 0)).not.toBeNull(); // x = 1..COUNT, all < NPC_ALERT_RADIUS
    }
    const ns = asNpcSys(sys);
    const b = ns.npcs[0];
    const kin = ns.npcs.slice(1);

    ns.broadcastAlarm(b, { id: "raid", pos: new THREE.Vector3(40, 1, 40), factionId: FACTION.MONSTER });

    const woken = kin.filter((k) => k.alertTtl > 0);
    expect(woken.length).toBe(NPC_ALERT_FANOUT); // capped — never the whole village
    // Exactly the NPC_ALERT_FANOUT nearest (by XZ distance) are alarmed.
    const ranked = [...kin].sort((p, q) => xzDist2(p.pos, b.pos) - xzDist2(q.pos, b.pos));
    ranked.forEach((k, idx) => {
      const woke = k.alertTtl > 0;
      expect(woke).toBe(idx < NPC_ALERT_FANOUT);
      if (!woke) expect(k.alarmed).toBe(false); // untouched
    });
    sys.dispose();
  });

  it("kin just outside NPC_ALERT_RADIUS are never alarmed; kin just inside are", () => {
    const sys = makeNpcs();
    expect(sys.spawn("town", 0, 0)).not.toBeNull(); // broadcaster
    expect(sys.spawn("townKin", NPC_ALERT_RADIUS - 1, 0)).not.toBeNull(); // dist ~11 < 12: inside
    expect(sys.spawn("townKin", NPC_ALERT_RADIUS + 1, 0)).not.toBeNull(); // dist ~13 > 12: outside
    const ns = asNpcSys(sys);
    const [b, inside, outside] = ns.npcs;

    ns.broadcastAlarm(b, { id: "raid", pos: new THREE.Vector3(40, 1, 40), factionId: FACTION.MONSTER });

    expect(inside.alertTtl).toBeGreaterThan(0); // within reach -> woken
    expect(outside.alertTtl).toBe(0); // beyond reach -> calm
    expect(outside.alarmed).toBe(false);
    sys.dispose();
  });

  it("the alarm radius is measured on the XZ plane, ignoring vertical separation", () => {
    const sys = makeNpcs();
    expect(sys.spawn("town", 0, 0)).not.toBeNull();
    expect(sys.spawn("townKin", NPC_ALERT_RADIUS - 1, 0)).not.toBeNull();
    const ns = asNpcSys(sys);
    const [b, kin] = ns.npcs;
    (kin as unknown as { pos: THREE.Vector3 }).pos.y = 100; // far above, same XZ

    ns.broadcastAlarm(b, { id: "raid", pos: new THREE.Vector3(40, 1, 40), factionId: FACTION.MONSTER });

    expect(kin.alertTtl).toBeGreaterThan(0); // vertical gap ignored
    sys.dispose();
  });

  it("a woken villager stands down once its react window lapses", () => {
    const sys = makeNpcs();
    sys.spawn("town", 0, 0);
    sys.spawn("townKin", 3, 0);
    const ns = asNpcSys(sys);
    const [, r] = ns.npcs;

    ns.broadcastAlarm(ns.npcs[0], {
      id: "raid",
      pos: new THREE.Vector3(20, 1, 20),
      factionId: FACTION.MONSTER,
    });
    expect(r.alertTtl).toBeGreaterThan(0);
    expect(r.alarmed).toBe(true);

    // Real ticks with no player + no director: alarmTarget() returns null, so the
    // react window just decays and the villager resumes its routine (CALM).
    for (let i = 0; i < 60; i++) sys.update(0.2, null, null);

    expect(r.alertTtl).toBe(0); // window elapsed
    expect(r.alarmed).toBe(false); // resumed daily routine
    expect(r.state).not.toBe("flee"); // no longer scattering
    sys.dispose();
  });
});
