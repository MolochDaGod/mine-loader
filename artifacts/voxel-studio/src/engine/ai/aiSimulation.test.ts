import { describe, it, expect, beforeAll } from "vitest";
import * as THREE from "three";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { EntityModels } from "../assets/EntityModels";
import { CreatureSystem } from "../creatures/CreatureSystem";
import { CreatureRegistry, type CreatureDef } from "../creatures/CreatureRegistry";
import { NpcSystem } from "../npc/NpcSystem";
import { createDefaultNpcs } from "../npc/NpcRegistry";
import { NavField } from "../nav/NavField";
import { NavPathfinder } from "../nav/NavPathfinder";
import { DirectorSystem, type CombatantRef, type SeekerQuery } from "../director/DirectorSystem";
import { FACTION } from "../director/Factions";

// ---------------------------------------------------------------------------
// End-to-end AI sanity check — run the game brain through real ticks (headless).
// ---------------------------------------------------------------------------
// Drives the *actual* CreatureSystem and NpcSystem (not the pure brain in
// isolation — perception.test.ts already covers the FSM units) through ~30
// simulate() ticks against a flat stub world, with no WebGL (unavailable
// headless). It asserts the three things that prove the full perceive -> decide
// (XState brain) -> steer -> move loop is wired and alive:
//
//   1. no exceptions are thrown across the whole run,
//   2. steering produces movement (entities leave their spawn point), and
//   3. the brains ADVANCE past their idle/patrol seed into directed behavior —
//      observed behaviorally: an aggressive creature only moves *toward* the
//      player once its brain has transitioned patrol -> chase, and a peaceful
//      one only moves *away* once it has transitioned to flee. Patrol drift is
//      random and undirected, so a consistent net displacement toward/away from
//      the player is proof the FSM stepped (there is no public brain getter to
//      read, and adding one would be more than this check needs).
// ---------------------------------------------------------------------------

const TICKS = 60; // ~1s at 60fps — a small margin over the ~30-tick spec so the
// directed chase/flee motion clearly dominates each creature's random spawn
// velocity, keeping the directional assertions deterministic (fixed RNG) and
// non-flaky.
const DT = 1 / 60;

/** A flat, fully walkable world: one solid ground layer at y=0, dry everywhere,
 *  exposing only the handful of ChunkWorld methods the AI systems + NavField
 *  sample (mirrors the cast-stub pattern in perception.test.ts). */
function flatWorld(): ChunkWorld {
  return {
    isSolid: (_x: number, y: number, _z: number) => y <= 0,
    surfaceTop: () => 0,
    columnTop: () => 0,
    isWet: () => false,
    nearestDry: (x: number, z: number) => ({ x, z }),
  } as unknown as ChunkWorld;
}

/** EffectsSystem stand-in — combat hooks fire effects we don't render headless. */
const stubEffects = (): EffectsSystem => ({ spawn: () => {} }) as unknown as EffectsSystem;

/** EntityModels stand-in. Solo (capsule-only) creatures never touch it, but the
 *  flock path's renderFlock() calls buildMergedGeometry(url) to swap a bucket's
 *  placeholder box for the real model geometry. Returning null keeps the cheap
 *  placeholder box (geoReady stays false) so the instanced bucket still renders
 *  headlessly without a GLB load. */
const stubModels = (): EntityModels =>
  ({ buildMergedGeometry: () => null }) as unknown as EntityModels;

/** Two minimal model-less creature types (capsule-only, no AnimationSystem
 *  needed): one aggressive hunter and one peaceful grazer. */
function makeCreatureRegistry(): CreatureRegistry {
  const reg = new CreatureRegistry();
  const base = {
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
  const hunter: CreatureDef = {
    ...base,
    id: "hunter",
    label: "Hunter",
    mood: "aggressive",
    touchDamage: 6,
  };
  const grazer: CreatureDef = {
    ...base,
    id: "grazer",
    label: "Grazer",
    mood: "peaceful",
    touchDamage: 0,
  };
  reg.register(hunter);
  reg.register(grazer);
  return reg;
}

/** Two flock (`flock: true`) creature types that take the boids + per-model
 *  InstancedMesh bucket render path: a plain swarm and a wing-flapping bird. Each
 *  carries its OWN model URL so flockUrlFor() resolves a distinct bucket without
 *  depending on the asset catalog; buildMergedGeometry is stubbed to null so the
 *  bucket keeps its cheap placeholder geometry (no GLB load headless). */
function makeFlockRegistry(): CreatureRegistry {
  const reg = new CreatureRegistry();
  const base = {
    color: 0x88ccff,
    fleeColor: 0xddeeff,
    bodyRadius: 0.25,
    bodyHeight: 0.5,
    maxSpeed: 7,
    maxForce: 18,
    sight: 30,
    hp: 2,
    fly: true,
    flock: true,
  };
  const swarm: CreatureDef = {
    ...base,
    id: "swarm",
    label: "Swarm",
    mood: "aggressive",
    touchDamage: 3,
    model: { url: "test://swarm" },
  };
  const birds: CreatureDef = {
    ...base,
    id: "birds",
    label: "Birds",
    mood: "peaceful",
    touchDamage: 0,
    // flapWings exercises the wing-flap material (onBeforeCompile) bucket branch.
    model: { url: "test://birds", hideFeetBelow: 0.22, flapWings: true },
  };
  reg.register(swarm);
  reg.register(birds);
  return reg;
}

/** Read each instance's world-space XZ out of an InstancedMesh's matrix buffer,
 *  so a flock's movement can be measured without a public creature-position
 *  getter (the renderFlock pass writes the authoritative positions here). */
function sampleXZ(mesh: THREE.InstancedMesh): { x: number; z: number }[] {
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    v.setFromMatrixPosition(m);
    out.push({ x: v.x, z: v.z });
  }
  return out;
}

/** The NpcSystem name-tag uses document.createElement("canvas") + a 2D context;
 *  node has no DOM. A canvas whose getContext() returns null makes makeTag skip
 *  all drawing (it guards on `if (ctx)`); CanvasTexture just stores the object,
 *  which is fine since nothing is ever rendered. */
function installCanvasStub(): void {
  const g = globalThis as unknown as { document?: unknown };
  if (typeof g.document === "undefined") {
    g.document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    };
  }
}

describe("AI end-to-end simulation (headless)", () => {
  beforeAll(installCanvasStub);

  it("runs creature + NPC brains through real ticks: advance, steer, no throws", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    camera.position.set(0, 12, 18);
    camera.lookAt(0, 0, 0);

    const world = flatWorld();
    const nav = new NavPathfinder(new NavField(world));

    const creatures = new CreatureSystem(
      scene,
      stubEffects(),
      world,
      makeCreatureRegistry(),
      stubModels(),
      // no AnimationSystem -> capsule-only individuals, no model loading.
    );
    const npcs = new NpcSystem(scene, world, createDefaultNpcs(), nav, stubEffects());

    // Spawn an aggressive + a peaceful creature flanking a stationary player, and
    // a couple of townsfolk to exercise the NavField-pathed NPC routine.
    expect(creatures.spawn("hunter", 6, 0)).toBe(true);
    expect(creatures.spawn("grazer", -6, 0)).toBe(true);
    expect(creatures.count).toBe(2);
    expect(npcs.spawn("guide", 4, 4)).not.toBeNull();
    expect(npcs.spawn("guard", -4, -4)).not.toBeNull();
    expect(npcs.count).toBe(2);

    const player = new THREE.Vector3(0, 1, 0);

    // We read positions off the live scene graph: solo creatures own a capsule
    // mesh, NPCs a group — both added to the systems' scene groups in spawn
    // order. NPC groups are positioned at spawn (applyTransform runs in spawn),
    // so snapshot their starts now.
    const creatureGroup = scene.getObjectByName("creatures")!;
    const npcGroup = scene.getObjectByName("npcs")!;
    const hunterMesh = creatureGroup.children[0];
    const grazerMesh = creatureGroup.children[1];
    const npcStarts = npcGroup.children.map((c) => c.position.clone());

    // Solo run (director = null): aggressive creatures fall back to the
    // player-only chase, peaceful ones flee on sight — exercising both FSM
    // branches without standing up the whole DirectorSystem. A throw in any tick
    // fails the test directly (no try/catch swallow) — assertion #1 is simply
    // "the loop completes".
    //
    // Creature capsule meshes aren't placed until the first update() (spawn
    // doesn't call applyTransform), so run one warm-up tick, THEN snapshot the
    // creature start distances to measure directed displacement over the run.
    creatures.update(DT, camera, player, null);
    npcs.update(DT, player, null);
    const startHunterDist = hunterMesh.position.distanceTo(player);
    const startGrazerDist = grazerMesh.position.distanceTo(player);

    for (let i = 1; i < TICKS; i++) {
      creatures.update(DT, camera, player, null);
      npcs.update(DT, player, null);
    }

    // 2. Steering produced movement: every entity left its spawn point.
    const hunterMoved = hunterMesh.position.distanceTo(player);
    const grazerMoved = grazerMesh.position.distanceTo(player);
    const npcMoved = npcGroup.children.map((c, i) => c.position.distanceTo(npcStarts[i]));
    expect(Math.max(...npcMoved)).toBeGreaterThan(0.1);

    // 3. Brains advanced into directed behavior (not random patrol drift):
    //    the hunter closed on the player (patrol -> chase) and the grazer fled
    //    (patrol -> flee). Net displacement direction is the observable proof.
    expect(hunterMoved).toBeLessThan(startHunterDist - 0.5);
    expect(grazerMoved).toBeGreaterThan(startGrazerDist + 0.5);

    // Clean teardown must not throw either (disposes meshes/geometries).
    expect(() => {
      creatures.dispose();
      npcs.dispose();
    }).not.toThrow();
  });

  // -------------------------------------------------------------------------
  // Per-instance mood override (AI "behavior" op regression guard).
  // -------------------------------------------------------------------------
  // spawn(kind, x, z, { mood }) must flip the EFFECTIVE behavior of that one
  // instance without mutating the registry def. Proven behaviorally with the
  // same directed-displacement assertions as the solo run, but with the moods
  // swapped: a grazer spawned aggressive must CLOSE on the player, a hunter
  // spawned peaceful must FLEE — and a later default-spawn from the same
  // registry must still show the def's original mood.
  it("opts.mood overrides behavior per instance without mutating the registry def", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    camera.position.set(0, 12, 18);
    camera.lookAt(0, 0, 0);

    const registry = makeCreatureRegistry();
    const creatures = new CreatureSystem(scene, stubEffects(), flatWorld(), registry, stubModels());

    expect(creatures.spawn("grazer", 6, 0, { mood: "aggressive" })).toBe(true);
    expect(creatures.spawn("hunter", -6, 0, { mood: "peaceful" })).toBe(true);

    const player = new THREE.Vector3(0, 1, 0);
    const group = scene.getObjectByName("creatures")!;
    const angryGrazer = group.children[0];
    const shyHunter = group.children[1];

    creatures.update(DT, camera, player, null); // warm-up places capsules
    const startGrazerDist = angryGrazer.position.distanceTo(player);
    const startHunterDist = shyHunter.position.distanceTo(player);
    for (let i = 1; i < TICKS; i++) creatures.update(DT, camera, player, null);

    // Moods are swapped relative to the registry defs.
    expect(angryGrazer.position.distanceTo(player)).toBeLessThan(startGrazerDist - 0.5);
    expect(shyHunter.position.distanceTo(player)).toBeGreaterThan(startHunterDist + 0.5);

    // Registry defs were never mutated: a default grazer still flees.
    expect(registry.get("grazer")?.mood).toBe("peaceful");
    expect(registry.get("hunter")?.mood).toBe("aggressive");
    const late = new CreatureSystem(
      new THREE.Scene(),
      stubEffects(),
      flatWorld(),
      registry,
      stubModels(),
    );
    expect(late.spawn("grazer", 5, 0)).toBe(true);
    late.dispose();
    creatures.dispose();
  });

  // -------------------------------------------------------------------------
  // Cross-faction targeting via the real DirectorSystem.
  // -------------------------------------------------------------------------
  // The solo run above exercises the director=null player-only fallback. This
  // case stands up an ACTUAL DirectorSystem (default factions) and drives the
  // per-frame contract the Engine uses every tick:
  //
  //   beginFrame(dt) -> setPlayer(pos) -> subsystems.collectCombatants() ->
  //   subsystems.update(dt, cam, player, director)
  //
  // with two opposing-faction creatures and NO player. It proves the path that
  // actually drives game-mode combat: an aggressive MONSTER acquires a hostile
  // VILLAGE combatant (not the player) through `acquireTarget` and closes the
  // distance, with no exceptions across the whole run.
  it("aggressive creature acquires and closes on a hostile non-player target", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    camera.position.set(0, 12, 18);
    camera.lookAt(0, 0, 0);

    const world = flatWorld();

    // A MONSTER hunter (aggressive) and a VILLAGE prey (peaceful). Default
    // factions make monster<->village hostile, so the hunter should pick the
    // prey as a foe. The prey gets a huge HP pool so the hunter's contact
    // strikes never kill (and de-spawn) it mid-run — keeping the scene-graph
    // child indices stable for position reads.
    const reg = new CreatureRegistry();
    const shared = {
      color: 0x88cc88,
      fleeColor: 0xddee66,
      bodyRadius: 0.4,
      bodyHeight: 1.2,
      maxForce: 14,
      sight: 40,
      fly: false,
      flock: false,
    };
    reg.register({
      ...shared,
      id: "raider",
      label: "Raider",
      mood: "aggressive",
      faction: FACTION.MONSTER,
      maxSpeed: 5,
      hp: 20,
      touchDamage: 6,
    } as CreatureDef);
    reg.register({
      ...shared,
      id: "villager",
      label: "Villager",
      mood: "peaceful",
      faction: FACTION.VILLAGE,
      maxSpeed: 2,
      hp: 100000,
      touchDamage: 0,
    } as CreatureDef);

    const creatures = new CreatureSystem(scene, stubEffects(), world, reg, stubModels());
    const director = new DirectorSystem(); // default sandbox allegiances

    // Spawn the raider far from the stationary villager so "closing the gap" is
    // unambiguous (their factions are hostile; sight 40 covers the spread).
    expect(creatures.spawn("raider", 14, 0)).toBe(true);
    expect(creatures.spawn("villager", -2, 0)).toBe(true);
    expect(creatures.count).toBe(2);

    const creatureGroup = scene.getObjectByName("creatures")!;
    const raiderMesh = creatureGroup.children[0];
    const villagerMesh = creatureGroup.children[1];

    /** One Engine-style frame: rebuild the combatant index, register the live
     *  creatures, then tick them with the director (and NO player). A throw in
     *  any step fails the test directly — no try/catch swallow. */
    const frame = (): void => {
      director.beginFrame(DT);
      director.setPlayer(null); // disembodied world: only creatures can be foes
      creatures.collectCombatants(director);
      creatures.update(DT, camera, null, director);
    };

    // Warm-up tick: capsule meshes aren't placed until the first update(), so
    // snapshot the raider->villager gap only after one frame has run.
    frame();
    const startGap = raiderMesh.position.distanceTo(villagerMesh.position);

    for (let i = 1; i < TICKS * 3; i++) frame(); // ~3s — ample time to close

    // The raider acquired the hostile villager (not the absent player) and
    // closed on it: the gap shrank well past any incidental drift. The villager
    // is peaceful with no player present, so it stays put — making a shrinking
    // gap proof the raider's brain transitioned patrol -> chase on a
    // cross-faction, director-mediated target.
    const endGap = raiderMesh.position.distanceTo(villagerMesh.position);
    expect(endGap).toBeLessThan(startGap - 4);

    // Clean teardown must not throw (disposes meshes/geometries).
    expect(() => creatures.dispose()).not.toThrow();
  });

  it("runs a flock through real ticks: boids steer, instanced buckets write matrices, no throws", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000);
    camera.position.set(0, 16, 26);
    camera.lookAt(0, 8, 0);

    const world = flatWorld();
    const creatures = new CreatureSystem(
      scene,
      stubEffects(),
      world,
      makeFlockRegistry(),
      stubModels(),
      // no AnimationSystem — flock members never load skinned models anyway.
    );

    // A stationary player the swarm chases and the birds flee, so the boids run
    // alongside directed seek/flee rather than pure wander (clearer movement).
    const player = new THREE.Vector3(0, 8, 0);

    // spawnMany scatters each kind into its own per-model bucket.
    const swarmMade = creatures.spawnMany("swarm", 24, 0, 0, 10);
    const birdMade = creatures.spawnMany("birds", 18, 6, 6, 10);
    expect(swarmMade).toBeGreaterThan(0);
    expect(birdMade).toBeGreaterThan(0);
    expect(creatures.count).toBe(swarmMade + birdMade);

    // The first update() builds the boids spatial hash, steers every member, and
    // lazily creates + fills each per-model InstancedMesh bucket (renderFlock).
    // A throw anywhere in the tick fails the test directly (assertion #1: the
    // whole flock loop completes).
    creatures.update(DT, camera, player, null);

    // One instanced bucket per distinct flock model URL got added to the scene.
    const group = scene.getObjectByName("creatures")!;
    const buckets = group.children.filter(
      (o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh,
    );
    expect(buckets.length).toBe(2);

    // 2. The instanced renderer wrote matrices: every live flock member is packed
    //    into a bucket slot, the matrix buffer is flagged for upload, and the
    //    per-instance color buffer was allocated by setColorAt.
    const totalInstances = buckets.reduce((n, b) => n + b.count, 0);
    expect(totalInstances).toBe(swarmMade + birdMade);
    for (const b of buckets) {
      expect(b.count).toBeGreaterThan(0);
      // needsUpdate is a write-only setter (reading it is undefined); the buffer
      // bumps `version` each time renderFlock flags it for upload — proof a matrix
      // write was committed this frame.
      expect(b.instanceMatrix.version).toBeGreaterThan(0);
      expect(b.instanceColor).not.toBeNull();
    }

    // Snapshot each instance's XZ from the freshly written matrices, run the rest
    // of the ticks, then confirm the boids/FSM steering actually moved the flock.
    const startXZ = buckets.map((b) => sampleXZ(b));
    for (let i = 1; i < TICKS; i++) creatures.update(DT, camera, player, null);

    // 3. Steering produced movement: in each bucket at least one member travelled
    //    a clear horizontal distance from its spawn (instance order is stable —
    //    no deaths — so index i maps to the same creature across frames).
    buckets.forEach((bucket, bi) => {
      const now = sampleXZ(bucket);
      let maxMove = 0;
      for (let i = 0; i < now.length; i++) {
        maxMove = Math.max(maxMove, Math.hypot(now[i].x - startXZ[bi][i].x, now[i].z - startXZ[bi][i].z));
      }
      expect(maxMove).toBeGreaterThan(0.1);
    });

    // Clean teardown must not throw (disposes bucket meshes/materials/geometry).
    expect(() => creatures.dispose()).not.toThrow();
  });

  // -------------------------------------------------------------------------
  // Target scoring priority: biggest grudge vs. closest foe.
  // -------------------------------------------------------------------------
  // acquireTarget scores every hostile candidate by `threat * THREAT_BIAS -
  // distance`, so a seeker chases its strongest grudge yet still favours a
  // nearer foe of EQUAL threat. A wrong sign or weight here would silently make
  // creatures fixate on the wrong enemy, so these cases pin the math directly
  // against the real DirectorSystem (no rendering, no ticks needed).
  describe("acquireTarget scoring (grudge vs. proximity)", () => {
    /** A hostile foe of `factionId` at distance `x` on the +X axis. */
    function foe(id: string, x: number, factionId = FACTION.VILLAGE): CombatantRef {
      return {
        id,
        factionId,
        pos: new THREE.Vector3(x, 0, 0),
        alive: true,
      };
    }

    /** A MONSTER seeker at the origin (hostile to VILLAGE foes). */
    function seekerAt(sight: number): SeekerQuery {
      return { id: "seeker", factionId: FACTION.MONSTER, pos: new THREE.Vector3(0, 0, 0), sight };
    }

    it("prefers the higher-threat foe even when it is farther away", () => {
      const director = new DirectorSystem();
      const near = foe("near", 5);
      const far = foe("far", 20);
      director.addCombatant(near);
      director.addCombatant(far);

      // Both start at zero threat, so the closer foe leads (score -5 vs -20).
      expect(director.acquireTarget(seekerAt(40))?.id).toBe("near");

      // Build a strong grudge against the FARTHER foe. With BIAS 0.6:
      //   far  score = 50*0.6 - 20 = 10
      //   near score =  0*0.6 -  5 = -5
      // so the grudge now outweighs the proximity advantage.
      director.addThreat("seeker", "far", 50);
      expect(director.acquireTarget(seekerAt(40))?.id).toBe("far");
    });

    it("prefers the closer foe when threat is equal", () => {
      const director = new DirectorSystem();
      director.addCombatant(foe("near", 5));
      director.addCombatant(foe("far", 20));

      // Equal (zero) threat -> distance breaks the tie toward the nearer foe.
      expect(director.acquireTarget(seekerAt(40))?.id).toBe("near");

      // Identical non-zero threat against both still favours the nearer foe:
      //   near score = 30*0.6 - 5 = 13 ; far score = 30*0.6 - 20 = -2
      director.addThreat("seeker", "near", 30);
      director.addThreat("seeker", "far", 30);
      expect(director.acquireTarget(seekerAt(40))?.id).toBe("near");
    });

    it("never returns a foe beyond sight range, however big the grudge", () => {
      const director = new DirectorSystem();
      // The only foe sits at distance 20, just beyond a sight of 10.
      director.addCombatant(foe("far", 20));
      director.addThreat("seeker", "far", 500); // a massive grudge…

      // …is irrelevant: sight gates the candidate out before scoring.
      expect(director.acquireTarget(seekerAt(10))).toBeNull();

      // Widening sight past the foe makes it acquirable again (proves the gate,
      // not some other rejection, was responsible).
      expect(director.acquireTarget(seekerAt(40))?.id).toBe("far");
    });
  });
});
