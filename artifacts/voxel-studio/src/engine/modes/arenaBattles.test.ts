import { describe, it, expect } from "vitest";
import { orcArenaMode, pirateFortressMode, skullKingMode, MAX_ARENA_WAVES } from "./arenaBattles";
import type { ModeController, ModeDef } from "./types";
import type { WaveSpawn } from "./SpawnDirector";

// ---------------------------------------------------------------------------
// Behavioral tests for the themed arena battles: drive each ModeDef through a
// fake bounded ModeController (no engine, no DOM) and assert per-theme rosters,
// wave counts, pacing, rewards, and the Skull King finale.
// ---------------------------------------------------------------------------

interface Harness {
  ctl: ModeController;
  /** Every roster the mode asked the spawner for, in order. */
  waves: WaveSpawn[][];
  /** Direct creature spawns (finale boss path). */
  directSpawns: Array<{ kind: string; x: number; z: number }>;
  resources: Map<string, { label: string; value: number; max: number }>;
  score: () => number;
  setAlive: (n: number) => void;
  setHealth: (n: number) => void;
  result: () => { phase: "playing" | "won" | "lost"; message: string };
  totalWaves: () => number;
}

function makeHarness(difficulty: number): Harness {
  let alive = 0;
  let health = 100;
  let score = 0;
  let wave = 0;
  let totalWaves = 1;
  let phase: "playing" | "won" | "lost" = "playing";
  let message = "";
  const waves: WaveSpawn[][] = [];
  const directSpawns: Array<{ kind: string; x: number; z: number }> = [];
  const resources = new Map<string, { label: string; value: number; max: number }>();

  const ctl = {
    creatures: {
      spawn: (kind: string, x: number, z: number) => {
        directSpawns.push({ kind, x, z });
        alive += 1;
        return true;
      },
      trackKind: (kind: string) => {
        const isBossAlive = directSpawns.some((s) => s.kind === kind) && alive > 0;
        return { count: isBossAlive ? 1 : 0, hp: isBossAlive ? 110 : 0, maxHp: 110, pos: null };
      },
    },
    spawner: {
      spawnWave: (spawns: WaveSpawn[]) => {
        waves.push(spawns);
        for (const s of spawns) alive += Math.max(0, Math.round(s.count));
        return spawns.length;
      },
    },
    get difficulty() {
      return difficulty;
    },
    get wave() {
      return wave;
    },
    get totalWaves() {
      return totalWaves;
    },
    getHealth: () => health,
    aliveCreatures: () => alive,
    setTotalWaves: (n: number) => {
      totalWaves = n;
    },
    nextWave: () => ++wave,
    defineObjective: () => {},
    setObjectiveProgress: () => {},
    completeObjective: () => {},
    defineResource: (r: { key: string; label: string; value: number; max: number }) => {
      resources.set(r.key, { label: r.label, value: r.value, max: r.max });
    },
    setResource: (key: string, value: number) => {
      const r = resources.get(key);
      if (r) r.value = value;
    },
    addScore: (n: number) => {
      score += n;
    },
    getScore: () => score,
    win: (m = "") => {
      phase = "won";
      message = m;
    },
    lose: (m = "") => {
      phase = "lost";
      message = m;
    },
  } as unknown as ModeController;

  return {
    ctl,
    waves,
    directSpawns,
    resources,
    score: () => score,
    setAlive: (n: number) => {
      alive = n;
    },
    setHealth: (n: number) => {
      health = n;
    },
    result: () => ({ phase, message }),
    totalWaves: () => totalWaves,
  };
}

/** Play a mode to completion: clear each wave, tick through breathers. */
function playThrough(mode: ModeDef, h: Harness, maxTicks = 500): void {
  mode.setup(h.ctl);
  for (let i = 0; i < maxTicks && h.result().phase === "playing"; i++) {
    h.setAlive(0); // player clears whatever is out
    mode.update(h.ctl, 1);
  }
}

function kindsUsed(waves: WaveSpawn[][]): Set<string> {
  const out = new Set<string>();
  for (const w of waves) for (const s of w) out.add(s.kind);
  return out;
}

describe("themed arena rosters", () => {
  it("orc war pit spawns only horde-theme kinds", () => {
    const h = makeHarness(1);
    playThrough(orcArenaMode(), h);
    const allowed = new Set(["orc", "swarmling", "tusker-demon", "brute"]);
    for (const k of kindsUsed(h.waves)) expect(allowed).toContain(k);
    expect(kindsUsed(h.waves)).toContain("orc");
    expect(h.directSpawns).toHaveLength(0); // no finale boss here
  });

  it("pirate fortress spawns only boarding-crew kinds, led by pirates", () => {
    const h = makeHarness(1);
    playThrough(pirateFortressMode(), h);
    const allowed = new Set(["pirate", "invader-soldier", "invader-archer", "invader-brute"]);
    for (const k of kindsUsed(h.waves)) expect(allowed).toContain(k);
    // Pirates lead every regular wave.
    for (const w of h.waves) expect(w[0]?.kind).toBe("pirate");
    expect(h.directSpawns).toHaveLength(0);
  });

  it("skull king's court spawns only undead-court kinds", () => {
    const h = makeHarness(1);
    playThrough(skullKingMode(), h);
    const allowed = new Set(["skeleton", "pirate", "werewolf", "golem"]);
    for (const k of kindsUsed(h.waves)) expect(allowed).toContain(k);
    expect(kindsUsed(h.waves)).toContain("skeleton");
  });
});

describe("per-theme wave counts and pacing", () => {
  it("arenas have distinct wave counts and scale with difficulty, capped", () => {
    const counts = new Map<string, [number, number]>();
    for (const make of [orcArenaMode, pirateFortressMode, skullKingMode]) {
      const lo = makeHarness(0);
      make().setup(lo.ctl);
      const hi = makeHarness(1);
      make().setup(hi.ctl);
      counts.set(make.name, [lo.totalWaves(), hi.totalWaves()]);
      expect(hi.totalWaves()).toBeGreaterThan(lo.totalWaves());
      expect(hi.totalWaves()).toBeLessThanOrEqual(MAX_ARENA_WAVES);
    }
    // The orc horde runs longer than the pirate siege.
    expect(counts.get("orcArenaMode")![0]).toBeGreaterThan(counts.get("pirateFortressMode")![0]);
  });

  it("waves escalate: later waves field more enemies than the first", () => {
    for (const make of [orcArenaMode, pirateFortressMode, skullKingMode]) {
      const h = makeHarness(0.5);
      playThrough(make(), h);
      const sum = (w: WaveSpawn[]) => w.reduce((t, s) => t + s.count, 0);
      const first = sum(h.waves[0]!);
      const last = sum(h.waves[h.waves.length - 1]!);
      expect(last).toBeGreaterThan(first);
    }
  });
});

describe("rewards", () => {
  it("grants per-wave clear rewards plus a win purse", () => {
    for (const make of [orcArenaMode, pirateFortressMode]) {
      const h = makeHarness(0);
      const mode = make();
      mode.setup(h.ctl);
      h.setAlive(0);
      mode.update(h.ctl, 1); // clear wave 1
      const afterWaveOne = h.score();
      expect(afterWaveOne).toBeGreaterThan(0);
      playThrough(mode, h); // setup resets; full run
      expect(h.result().phase).toBe("won");
    }
  });

  it("pirate siege pays more per wave than the orc horde (fewer, heavier waves)", () => {
    const orc = makeHarness(0);
    const orcMode = orcArenaMode();
    orcMode.setup(orc.ctl);
    orc.setAlive(0);
    orcMode.update(orc.ctl, 1);

    const pirate = makeHarness(0);
    const pirateMode = pirateFortressMode();
    pirateMode.setup(pirate.ctl);
    pirate.setAlive(0);
    pirateMode.update(pirate.ctl, 1);

    expect(pirate.score()).toBeGreaterThan(orc.score());
  });

  it("full skull-king run pays the biggest total purse", () => {
    const totals = new Map<string, number>();
    for (const make of [orcArenaMode, pirateFortressMode, skullKingMode]) {
      const h = makeHarness(0);
      playThrough(make(), h);
      expect(h.result().phase).toBe("won");
      totals.set(make.name, h.score());
    }
    expect(totals.get("skullKingMode")!).toBeGreaterThan(totals.get("orcArenaMode")!);
    expect(totals.get("skullKingMode")!).toBeGreaterThan(totals.get("pirateFortressMode")!);
  });
});

describe("skull king finale", () => {
  it("spawns the Skull King with an HP bar and escort on the final wave", () => {
    const h = makeHarness(0);
    const mode = skullKingMode();
    mode.setup(h.ctl);
    // Clear waves until the final wave spawns.
    for (let i = 0; i < 200 && h.ctl.wave < h.totalWaves(); i++) {
      h.setAlive(0);
      mode.update(h.ctl, 1);
    }
    expect(h.directSpawns).toEqual([{ kind: "end-enforcer", x: 0, z: 22 }]);
    const bar = h.resources.get("finale");
    expect(bar).toBeDefined();
    expect(bar!.label).toBe("Skull King");
    // Escort spawned alongside the boss.
    const finaleWave = h.waves[h.waves.length - 1]!;
    expect(kindsUsed([finaleWave])).toContain("skeleton");
    // Clearing the finale wins with the themed message.
    h.setAlive(0);
    mode.update(h.ctl, 1);
    expect(h.result().phase).toBe("won");
    expect(h.result().message).toMatch(/Skull King/);
  });

  it("the other arenas never spawn a finale boss", () => {
    for (const make of [orcArenaMode, pirateFortressMode]) {
      const h = makeHarness(1);
      playThrough(make(), h);
      expect(h.directSpawns).toHaveLength(0);
      expect(h.resources.has("finale")).toBe(false);
    }
  });
});

describe("loss path", () => {
  it("loses with the themed message when the player falls", () => {
    const h = makeHarness(0);
    const mode = orcArenaMode();
    mode.setup(h.ctl);
    h.setHealth(0);
    mode.update(h.ctl, 1);
    expect(h.result().phase).toBe("lost");
    expect(h.result().message).toMatch(/horde/i);
  });
});
