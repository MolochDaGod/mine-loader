import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { createDefaultModes } from "./defaults";
import { BOSS_DEFS } from "./bosses";
import type { ModeController, ModeDef, ModeTerrain } from "./types";
import type { WaveSpawn } from "./SpawnDirector";
import { createDefaultCreatures } from "../creatures/CreatureRegistry";
import { createDefaultUnits, createDefaultStructures } from "../strategy/registry";
import { createDefaultNpcs } from "../npc/NpcRegistry";
import { ChunkWorld } from "../core/ChunkWorld";
import { createDefaultRegistry } from "../blocks/BlockRegistry";
import { BOUND_XZ, BOUND_Y } from "../core/constants";
import { buildBattlefield } from "../worldgen/Arenas";

// ---------------------------------------------------------------------------
// Registry-wide consistency audit. Every registered game mode is driven
// headlessly through a recording ModeController, and everything it references
// by name — creature kinds, strategy unit/structure kinds, NPC ids, terrain
// ids, camera rigs — is cross-checked against the registry that must be able
// to resolve it at runtime. This is the production gate that catches a mode
// shipping with a typo'd or unregistered kind (which would otherwise fail
// silently in a real session: no spawn, no error).
// ---------------------------------------------------------------------------

const VALID_TERRAINS: ReadonlySet<string> = new Set<ModeTerrain>([
  "flat",
  "arena",
  "wilderness",
  "orc-arena",
  "pirate-fortress",
  "skull-king",
  "dino-jungle",
  "frost-citadel",
  "dragon-spire",
]);

const VALID_VIEWS: ReadonlySet<string> = new Set(["fps", "strategy"]);
const VALID_CAMERAS: ReadonlySet<string> = new Set([
  "orbit",
  "firstPerson",
  "thirdPerson",
  "strategic",
  "cinematic",
]);

interface Recorded {
  creatureKinds: Set<string>;
  unitKinds: Set<string>;
  structureKinds: Set<string>;
  npcIds: Set<string>;
  threw: unknown | null;
}

/**
 * Drive a mode through setup + bounded updates with a permissive recording
 * controller: the "player" clears every spawn each tick so wave modes advance,
 * and the first tick replays every known action id so ability/train spawn
 * paths execute too. Records every kind/id the mode asks a registry for.
 *
 * SCOPE: this is registry-reference validation, not gameplay simulation — the
 * instant-clear bias drives modes down fast-win paths, so update-phase spawns
 * gated on long-lived state (e.g. boss phase adds) are pinned by the static
 * assertions below instead.
 */
function driveMode(def: ModeDef, ticks = 400, dt = 5): Recorded {
  const rec: Recorded = {
    creatureKinds: new Set(),
    unitKinds: new Set(),
    structureKinds: new Set(),
    npcIds: new Set(),
    threw: null,
  };

  const alive = new Map<string, number>();
  const addAlive = (kind: string, n: number) => {
    alive.set(kind, (alive.get(kind) ?? 0) + Math.max(0, Math.round(n)));
  };

  let wave = 0;
  let totalWaves = 1;
  let phase: "playing" | "won" | "lost" = "playing";
  let clock = 0;
  let firstActions = true;
  const resources = new Map<string, number>();
  const hero = { pos: new THREE.Vector3(0, 2, 0), hp: 100, maxHp: 100 };

  const strategy = {
    begin: () => {},
    end: () => {},
    spawnUnit: (_team: string, kind: string) => {
      rec.unitKinds.add(kind);
      return 1;
    },
    spawnStructure: (_team: string, kind: string) => {
      rec.structureKinds.add(kind);
      return 1;
    },
    setHero: () => {},
    heroView: () => hero,
    orderAttackMove: () => {},
    resourcesOf: () => 1000,
    addResource: () => {},
    spendResource: () => true,
    structureCount: () => 1,
    unitCount: () => 1,
  };

  const ctl = {
    creatures: {
      spawn: (kind: string) => {
        rec.creatureKinds.add(kind);
        addAlive(kind, 1);
        return true;
      },
      spawnMany: (kind: string, n: number) => {
        rec.creatureKinds.add(kind);
        addAlive(kind, n);
        return n;
      },
      trackKind: (kind: string) => {
        const count = alive.get(kind) ?? 0;
        return {
          count,
          hp: count > 0 ? 100 : 0,
          maxHp: 100,
          pos: count > 0 ? new THREE.Vector3(0, 2, 0) : null,
        };
      },
    },
    combat: {},
    spawner: {
      spawnWave: (spawns: WaveSpawn[]) => {
        for (const s of spawns) {
          rec.creatureKinds.add(s.kind);
          addAlive(s.kind, s.count);
        }
        return spawns.length;
      },
      spawnAround: (kind: string, n: number) => {
        rec.creatureKinds.add(kind);
        addAlive(kind, n);
        return n;
      },
    },
    effects: { spawn: () => {} },
    strategy,
    rpg: {
      begin: () => {},
      end: () => {},
      placeContainer: () => {},
    },
    difficulty: 0.5,
    get wave() {
      return wave;
    },
    get totalWaves() {
      return totalWaves;
    },
    playerPos: () => null,
    getHealth: () => 100,
    damagePlayer: () => {},
    setTimeOfDay: () => {},
    defineObjective: () => {},
    setObjectiveProgress: () => {},
    completeObjective: () => {},
    defineResource: (r: { key: string; value: number }) => {
      resources.set(r.key, r.value);
    },
    setResource: (key: string, value: number) => {
      resources.set(key, value);
    },
    adjustResource: (key: string, delta: number) => {
      resources.set(key, (resources.get(key) ?? 0) + delta);
    },
    getResource: (key: string) => resources.get(key) ?? 0,
    startCountdown: () => {},
    startStopwatch: () => {},
    timeLeft: () => 0,
    elapsed: () => clock,
    setTotalWaves: (n: number) => {
      totalWaves = n;
    },
    nextWave: () => ++wave,
    addScore: () => {},
    getScore: () => 0,
    aliveCreatures: () => {
      let sum = 0;
      for (const n of alive.values()) sum += n;
      return sum;
    },
    spawnNpc: (defId: string) => {
      rec.npcIds.add(defId);
    },
    clearNpcs: () => {},
    setActions: () => {},
    consumeActions: () => {
      if (!firstActions) return [];
      firstActions = false;
      return [
        "train:worker",
        "train:soldier",
        "train:archer",
        "ability:1",
        "ability:2",
        "ability:3",
      ];
    },
    centerCamera: () => {},
    win: () => {
      phase = "won";
    },
    lose: () => {
      phase = "lost";
    },
  } as unknown as ModeController;

  try {
    def.setup(ctl);
    for (let i = 0; i < ticks && phase === "playing"; i++) {
      // The player clears everything on the field, then the mode ticks.
      alive.clear();
      clock += dt;
      def.update(ctl, dt);
    }
    def.teardown?.(ctl);
  } catch (err) {
    rec.threw = err;
  }
  return rec;
}

describe("mode registry shape", () => {
  const modes = createDefaultModes().list();

  it("registers every built-in mode exactly once", () => {
    const ids = modes.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 5 core genres + one boss fight per BOSS_DEF + 6 themed arenas.
    expect(ids).toHaveLength(5 + BOSS_DEFS.length + 6);
    for (const id of [
      "pve-onslaught",
      "survival",
      "rts-skirmish",
      "moba-lane",
      "rpg",
      "arena-orc",
      "arena-pirate",
      "arena-skull-king",
      "arena-dino",
      "arena-frost",
      "arena-dragon",
    ]) {
      expect(ids).toContain(id);
    }
    for (const b of BOSS_DEFS) expect(ids).toContain(b.id);
  });

  it("every mode has a non-empty label and description", () => {
    for (const m of modes) {
      expect(m.label.trim().length, m.id).toBeGreaterThan(0);
      expect(m.description.trim().length, m.id).toBeGreaterThan(0);
    }
  });

  it("view / camera / terrain fields are valid registry values", () => {
    for (const m of modes) {
      if (m.view !== undefined) expect(VALID_VIEWS, `${m.id}.view`).toContain(m.view);
      if (m.camera !== undefined)
        expect(VALID_CAMERAS, `${m.id}.camera`).toContain(m.camera);
      if (m.terrain !== undefined)
        expect(VALID_TERRAINS, `${m.id}.terrain`).toContain(m.terrain);
    }
  });

  it("strategy modes declare the strategy view; rpg goes third-person", () => {
    const byId = new Map(modes.map((m) => [m.id, m]));
    expect(byId.get("rts-skirmish")?.view).toBe("strategy");
    expect(byId.get("moba-lane")?.view).toBe("strategy");
    expect(byId.get("rpg")?.camera).toBe("thirdPerson");
  });
});

describe("every mode terrain is buildable with a valid spawn", () => {
  const modes = createDefaultModes().list();
  const terrains = [...new Set(modes.filter((m) => m.terrain).map((m) => m.terrain!))];

  for (const kind of terrains) {
    it(`buildBattlefield("${kind}") yields an in-bounds spawn`, () => {
      const world = new ChunkWorld(createDefaultRegistry());
      world.suppressEdits = true;
      const res = buildBattlefield(kind, world);
      world.suppressEdits = false;
      expect(Number.isFinite(res.playerSpawn.x)).toBe(true);
      expect(Number.isFinite(res.playerSpawn.z)).toBe(true);
      expect(Math.abs(res.playerSpawn.x)).toBeLessThanOrEqual(BOUND_XZ);
      expect(Math.abs(res.playerSpawn.z)).toBeLessThanOrEqual(BOUND_XZ);
      // The spawn column must resolve to solid, non-liquid ground.
      const top = world.surfaceTop(
        Math.round(res.playerSpawn.x),
        Math.round(res.playerSpawn.z),
      );
      expect(top, `${kind} spawn column has no dry ground`).not.toBeNull();
      expect(top!).toBeGreaterThanOrEqual(0);
      expect(top!).toBeLessThanOrEqual(BOUND_Y);
    });
  }
});

describe("every kind a mode references resolves in its registry", () => {
  const modes = createDefaultModes().list();
  const creatures = createDefaultCreatures();
  const units = createDefaultUnits();
  const structures = createDefaultStructures();
  const npcs = createDefaultNpcs();

  for (const m of modes) {
    it(`${m.id} spawns only registered kinds (headless playthrough)`, () => {
      const rec = driveMode(m);
      expect(rec.threw, `${m.id} threw during headless playthrough`).toBeNull();
      for (const kind of rec.creatureKinds) {
        expect(creatures.has(kind), `creature "${kind}" in ${m.id}`).toBe(true);
      }
      for (const kind of rec.unitKinds) {
        expect(units.get(kind), `unit "${kind}" in ${m.id}`).toBeDefined();
      }
      for (const kind of rec.structureKinds) {
        expect(structures.get(kind), `structure "${kind}" in ${m.id}`).toBeDefined();
      }
      for (const id of rec.npcIds) {
        expect(npcs.get(id), `npc "${id}" in ${m.id}`).toBeDefined();
      }
    });
  }

  it("boss creatures and phase adds are registered even off the driven path", () => {
    // Update-phase spawns that a fast headless win can skip: boss phase cores,
    // every BOSS_DEF's own creature, and every phase's reinforcement adds must
    // still resolve.
    expect(creatures.has("boss-node")).toBe(true);
    for (const b of BOSS_DEFS) {
      expect(creatures.has(b.creatureId), `BOSS_DEF ${b.id}`).toBe(true);
      for (const phase of b.phases) {
        for (const add of phase.adds) {
          expect(creatures.has(add.defId), `${b.id} phase add "${add.defId}"`).toBe(true);
        }
      }
    }
    // MOBA ability adds (exercised via the replayed action ids, but pin them).
    expect(units.get("caster")).toBeDefined();
    expect(units.get("minion")).toBeDefined();
  });
});
