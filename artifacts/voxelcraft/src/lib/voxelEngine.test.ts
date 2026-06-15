import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// The engine creates a real THREE.WebGLRenderer, which needs a GPU/WebGL
// context that jsdom doesn't provide. Swap in a no-op renderer so the engine
// constructs headlessly; everything else (scene graph, listeners, mode logic)
// is real.
vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeRenderer {
    domElement: HTMLCanvasElement;
    shadowMap = { enabled: false, type: 0 };
    info = { render: { calls: 0, triangles: 0 } };
    constructor(params: { canvas: HTMLCanvasElement }) {
      this.domElement = params.canvas;
    }
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {}
    getContext() {
      return {};
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

import * as THREE from "three";
import { VoxelEngine, type EngineMode } from "./voxelEngine";
import { emptyScene, type SceneDoc, type TriggerObject } from "./editorTypes";
import type { TrapSpec } from "./gameTypes";

/**
 * Trigger checks read the (private) player position and run the (private)
 * per-frame `checkTriggers` step. The render loop that normally drives both is
 * RAF-bound and needs a real player walking the terrain, so for headless unit
 * coverage we reach the two internals directly: place the player, then step the
 * trigger check — exactly what one animation frame of Play mode does.
 */
type EngineTestHooks = {
  playPos: { set(x: number, y: number, z: number): void };
  checkTriggers: () => void;
  firedTriggers: Set<string>;
  insideTriggers: Set<string>;
};
function hooks(engine: VoxelEngine): EngineTestHooks {
  return engine as unknown as EngineTestHooks;
}

/** Move the player to a point and run one trigger-check step. */
function step(engine: VoxelEngine, x: number, y: number, z: number) {
  hooks(engine).playPos.set(x, y, z);
  hooks(engine).checkTriggers();
}

/** Track every add/remove on window + document so we can assert symmetry. */
type ListenerKey = string;
function key(target: string, type: string, fn: unknown): ListenerKey {
  return `${target}:${type}:${(fn as { name?: string })?.name ?? String(fn)}`;
}

describe("VoxelEngine lifecycle", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let added: Set<ListenerKey>;
  let removed: Set<ListenerKey>;
  let realWinAdd: typeof window.addEventListener;
  let realWinRemove: typeof window.removeEventListener;
  let realDocAdd: typeof document.addEventListener;
  let realDocRemove: typeof document.removeEventListener;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");

    added = new Set();
    removed = new Set();

    realWinAdd = window.addEventListener.bind(window);
    realWinRemove = window.removeEventListener.bind(window);
    realDocAdd = document.addEventListener.bind(document);
    realDocRemove = document.removeEventListener.bind(document);

    window.addEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      added.add(key("window", type, fn));
      return realWinAdd(type, fn as EventListener, opts as AddEventListenerOptions);
    }) as typeof window.addEventListener;
    window.removeEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      removed.add(key("window", type, fn));
      return realWinRemove(type, fn as EventListener, opts as EventListenerOptions);
    }) as typeof window.removeEventListener;
    document.addEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      added.add(key("document", type, fn));
      return realDocAdd(type, fn as EventListener, opts as AddEventListenerOptions);
    }) as typeof document.addEventListener;
    document.removeEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      removed.add(key("document", type, fn));
      return realDocRemove(type, fn as EventListener, opts as EventListenerOptions);
    }) as typeof document.removeEventListener;
  });

  afterEach(() => {
    window.addEventListener = realWinAdd;
    window.removeEventListener = realWinRemove;
    document.addEventListener = realDocAdd;
    document.removeEventListener = realDocRemove;
    vi.restoreAllMocks();
  });

  it("removes every window/document listener it added on dispose", () => {
    const engine = new VoxelEngine(canvas, sky);

    // Some listeners were registered during construction.
    expect(added.size).toBeGreaterThan(0);

    engine.dispose();

    // Every global (window/document) listener the engine added must have a
    // matching removal — otherwise a disposed instance keeps handling input.
    for (const k of added) {
      expect(removed.has(k), `listener not cleaned up: ${k}`).toBe(true);
    }
  });

  it("releases pointer lock on dispose when it holds the lock", () => {
    const engine = new VoxelEngine(canvas, sky);

    const exitPointerLock = vi.fn();
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => canvas,
    });
    document.exitPointerLock = exitPointerLock;

    engine.dispose();

    expect(exitPointerLock).toHaveBeenCalledTimes(1);

    // restore so later tests aren't affected
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => null,
    });
  });

  it("requests pointer lock entering play and releases it on exit", () => {
    const engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());

    const requestPointerLock = vi.fn();
    const exitPointerLock = vi.fn();
    canvas.requestPointerLock = requestPointerLock;
    document.exitPointerLock = exitPointerLock;

    const modes: EngineMode[] = [];
    engine.onModeChange = (m) => modes.push(m);

    engine.setMode("play");
    expect(engine.getMode()).toBe("play");
    expect(requestPointerLock).toHaveBeenCalledTimes(1);

    // Simulate the browser having granted the lock so exit can release it.
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => canvas,
    });

    engine.setMode("view");
    expect(engine.getMode()).toBe("view");
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    expect(modes).toEqual(["play", "view"]);

    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => null,
    });
    engine.dispose();
  });

  it("ignores play-mode key input after dispose (no stale handlers)", () => {
    const engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");

    engine.dispose();

    // Dispatching a key after dispose must not throw or be handled — the
    // listeners were removed. If a stale handler were still attached this
    // would still run against a torn-down engine.
    expect(() =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "w" })),
    ).not.toThrow();
  });
});

describe("VoxelEngine Play-mode triggers", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  /** A scene whose spawn sits outside every trigger box. */
  function sceneWith(triggers: TriggerObject[]): SceneDoc {
    const s = emptyScene();
    s.triggers = triggers;
    s.spawn = { x: 0, y: 50, z: 0 };
    return s;
  }

  function trigger(over: Partial<TriggerObject> & { id: string }): TriggerObject {
    return {
      kind: "trigger",
      pos: { x: 100, y: 50, z: 100 },
      size: { x: 4, y: 4, z: 4 },
      event: "message",
      message: "hello",
      once: false,
      ...over,
    };
  }

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("fires onTrigger with the full event payload when the player enters a volume", () => {
    const t = trigger({
      id: "t_msg",
      event: "message",
      message: "Welcome, traveler!",
      pos: { x: 100, y: 50, z: 100 },
      size: { x: 4, y: 4, z: 4 },
    });
    engine.setScene(sceneWith([t]));

    const fired: TriggerObject[] = [];
    engine.onTrigger = (x) => fired.push(x);

    engine.setMode("play");
    // Player spawns outside the box → no trigger yet.
    hooks(engine).checkTriggers();
    expect(fired).toHaveLength(0);

    // Walk into the volume → trigger fires once with its payload.
    step(engine, 100, 50, 100);
    expect(fired).toHaveLength(1);
    expect(fired[0]).toBe(t);
    expect(fired[0].event).toBe("message");
    expect(fired[0].message).toBe("Welcome, traveler!");
  });

  it("fires quest and teleport triggers with their authored fields", () => {
    const quest = trigger({
      id: "t_quest",
      event: "quest",
      questTitle: "Find the Lost Sword",
      questNpcId: "smith",
      pos: { x: 20, y: 50, z: 20 },
    });
    const tp = trigger({
      id: "t_tp",
      event: "teleport",
      teleport: { x: 200, y: 60, z: 200 },
      pos: { x: 40, y: 50, z: 40 },
    });
    engine.setScene(sceneWith([quest, tp]));

    const fired: TriggerObject[] = [];
    engine.onTrigger = (x) => fired.push(x);

    engine.setMode("play");

    step(engine, 20, 50, 20);
    expect(fired.at(-1)?.event).toBe("quest");
    expect(fired.at(-1)?.questTitle).toBe("Find the Lost Sword");
    expect(fired.at(-1)?.questNpcId).toBe("smith");

    step(engine, 40, 50, 40);
    const last = fired.at(-1)!;
    expect(last.event).toBe("teleport");
    expect(last.teleport).toEqual({ x: 200, y: 60, z: 200 });
  });

  it("re-fires a non-once trigger every time the player re-enters", () => {
    const t = trigger({ id: "t_repeat", once: false });
    engine.setScene(sceneWith([t]));
    const fired: TriggerObject[] = [];
    engine.onTrigger = (x) => fired.push(x);
    engine.setMode("play");

    step(engine, 100, 50, 100); // enter
    step(engine, 0, 50, 0); // leave
    step(engine, 100, 50, 100); // re-enter
    expect(fired).toHaveLength(2);
  });

  it("fires a once trigger only a single time even across re-entries", () => {
    const t = trigger({ id: "t_once", once: true });
    engine.setScene(sceneWith([t]));
    const fired: TriggerObject[] = [];
    engine.onTrigger = (x) => fired.push(x);
    engine.setMode("play");

    step(engine, 100, 50, 100); // enter → fires
    step(engine, 100, 50, 100); // still inside → no re-fire
    step(engine, 0, 50, 0); // leave
    step(engine, 100, 50, 100); // re-enter → still suppressed (once)
    expect(fired).toHaveLength(1);
  });

  it("resets fired/inside trigger state on each entry into Play mode", () => {
    const t = trigger({ id: "t_reset", once: true });
    engine.setScene(sceneWith([t]));
    const fired: TriggerObject[] = [];
    engine.onTrigger = (x) => fired.push(x);

    engine.setMode("play");
    step(engine, 100, 50, 100); // fires once
    expect(fired).toHaveLength(1);
    expect(hooks(engine).firedTriggers.has("t_reset")).toBe(true);

    engine.setMode("editor");
    // Leaving Play clears the latched state.
    expect(hooks(engine).firedTriggers.size).toBe(0);
    expect(hooks(engine).insideTriggers.size).toBe(0);

    // Re-entering Play lets the once trigger fire again — state was reset.
    engine.setMode("play");
    step(engine, 100, 50, 100);
    expect(fired).toHaveLength(2);
  });
});

/**
 * Ranged-weapon fire gating + ammo. `fireProjectile` is private and normally
 * RAF-driven, so we reach the same internals the render loop uses: equip the
 * crossbow via the public `setHeldItem`, then read/poke the private ammo/stamina
 * pool and the projectile list while calling the (private) fire predicate
 * directly — exactly what one left-click in Play mode does.
 */
type RangedTestHooks = {
  heldRanged: boolean;
  playAmmo: number;
  playStamina: number;
  rangedCd: number;
  projectiles: unknown[];
  fireProjectile: () => void;
};
function ranged(engine: VoxelEngine): RangedTestHooks {
  return engine as unknown as RangedTestHooks;
}

describe("VoxelEngine ranged fire-gating + ammo", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("only a ranged weapon (crossbow) can fire a projectile", () => {
    const r = ranged(engine);
    r.playStamina = 100;
    r.rangedCd = 0;
    r.playAmmo = 10;

    // No ranged weapon equipped → left-click fires nothing.
    expect(r.heldRanged).toBe(false);
    r.fireProjectile();
    expect(r.projectiles).toHaveLength(0);

    // Equip a melee tool → still no ranged fire.
    engine.setHeldItem("sword_diamond");
    expect(r.heldRanged).toBe(false);
    r.fireProjectile();
    expect(r.projectiles).toHaveLength(0);

    // Equip the crossbow → fires a bolt.
    engine.setHeldItem("crossbow");
    expect(r.heldRanged).toBe(true);
    r.fireProjectile();
    expect(r.projectiles).toHaveLength(1);
  });

  it("depletes one bolt of ammo per shot", () => {
    const r = ranged(engine);
    engine.setHeldItem("crossbow");
    r.playStamina = 100;
    r.rangedCd = 0;
    r.playAmmo = 10;

    const before = r.playAmmo;
    r.fireProjectile();
    expect(r.playAmmo).toBe(before - 1);
  });

  it("blocks firing when the quiver is empty (out of ammo)", () => {
    const r = ranged(engine);
    engine.setHeldItem("crossbow");
    r.playStamina = 100;
    r.rangedCd = 0;
    r.playAmmo = 0;

    r.fireProjectile();
    expect(r.projectiles).toHaveLength(0);
    // ammo never goes negative
    expect(r.playAmmo).toBe(0);
  });

  it("blocks firing while the shot cooldown is still ticking", () => {
    const r = ranged(engine);
    engine.setHeldItem("crossbow");
    r.playStamina = 100;
    r.playAmmo = 10;
    r.rangedCd = 0.3; // mid-cooldown

    r.fireProjectile();
    expect(r.projectiles).toHaveLength(0);
    expect(r.playAmmo).toBe(10); // no bolt spent while gated
  });

  it("blocks firing without enough stamina", () => {
    const r = ranged(engine);
    engine.setHeldItem("crossbow");
    r.playAmmo = 10;
    r.rangedCd = 0;
    r.playStamina = 1; // below RANGED_COST

    r.fireProjectile();
    expect(r.projectiles).toHaveLength(0);
    expect(r.playAmmo).toBe(10);
  });

  it("reports ammo + readiness through the combat snapshot", () => {
    const r = ranged(engine);
    engine.setHeldItem("crossbow");
    r.playStamina = 100;
    r.rangedCd = 0;
    r.playAmmo = 5;

    let snapshot: { ranged: boolean; ammo: number; rangedReady: boolean } | null =
      null;
    engine.onCombat = (c) => {
      snapshot = c as typeof snapshot;
    };
    r.fireProjectile();

    expect(snapshot).not.toBeNull();
    expect(snapshot!.ranged).toBe(true);
    expect(snapshot!.ammo).toBe(4); // one bolt spent
    // a bolt was fired so we're now on cooldown → not ready to fire again
    expect(snapshot!.rangedReady).toBe(false);
  });
});

/**
 * Crafting-driven combat: held-weapon damage metadata, placed-trap foe damage,
 * and equipped-armor incoming-damage reduction. These reach the same private
 * combat internals the render loop drives, after seeding a fake foe so the trap
 * + melee paths have a target.
 */
type CraftTestHooks = {
  weaponDamage: () => number;
  traps: unknown[];
  foes: ReturnType<typeof fakeFoe>[];
  playArmorDef: number;
  playHealth: number;
  playDead: boolean;
  playPos: THREE.Vector3;
  scene: THREE.Scene;
  updateTraps: (dt: number) => void;
  updateFoes: (dt: number) => void;
  damagePlayer: (amount: number) => void;
};
function craft(engine: VoxelEngine): CraftTestHooks {
  return engine as unknown as CraftTestHooks;
}

function fakeFoe(x: number, z: number, hp = 100) {
  const holder = new THREE.Object3D();
  holder.position.set(x, 0, z);
  return {
    holder,
    authored: false,
    isBoss: false,
    name: "Test Foe",
    homeX: x,
    homeZ: z,
    baseScale: 1,
    hp,
    maxHp: hp,
    stagger: 0,
    staggerMax: 1000,
    state: "idle",
    stateT: 0,
    attackCd: 0,
    dir: 0,
    hitDone: false,
    stage: 1,
    flashT: 0,
    deadT: 0,
    aggro: 0,
    reach: 1,
    speed: 1,
    dmg: 5,
    windup: 0,
    aoe: false,
    aoeRadius: 0,
    lastSeenX: x,
    lastSeenZ: z,
    alert: 0,
    style: "unarmed",
    // per-frame fields the combat AI (updateFoes) reads/writes
    kbX: 0,
    kbZ: 0,
    hitT: 0,
    hitMag: 0,
    groundY: undefined as number | undefined,
  };
}

describe("VoxelEngine foe vertical engagement gate", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  /** Drive a foe straight into its strike frame so updateFoes() applies (or
   *  withholds) the blow in a single tick, then read the player's health. */
  function strikeOnce(foeY: number, playerY: number): number {
    const c = craft(engine);
    c.playHealth = 100;
    c.playDead = false;
    c.playPos.set(5, playerY, 5);
    const foe = fakeFoe(5, 5);
    foe.holder.position.y = foeY;
    foe.state = "strike";
    foe.stateT = 0.18;
    foe.hitDone = false;
    c.foes.push(foe);
    c.updateFoes(0.01);
    return c.playHealth;
  }

  it("a foe at the player's level lands its strike", () => {
    // same Y → within the vertical band → 5 dmg applied
    expect(strikeOnce(0, 0)).toBe(95);
  });

  it("an underground foe cannot strike the player through the floor", () => {
    // foe pinned far below the surface player: horizontal dist is 0 but the
    // ~40-block vertical gap is outside FOE_VERT_RANGE → no damage
    expect(strikeOnce(0, 40)).toBe(100);
  });

  it("a foe far above cannot strike the player below it either", () => {
    expect(strikeOnce(40, 0)).toBe(100);
  });
});

describe("VoxelEngine held-weapon damage metadata", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("uses the recipe damage value passed via setHeldItem meta", () => {
    engine.setHeldItem("sword_diamond", { damage: 27 });
    expect(craft(engine).weaponDamage()).toBe(27);
  });

  it("falls back to the string-matched damage when no meta is supplied", () => {
    engine.setHeldItem("sword_diamond");
    // "sword" → 22 by the keyword table
    expect(craft(engine).weaponDamage()).toBe(22);
  });
});

describe("VoxelEngine placed-trap foe damage", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("a spike trap damages a foe standing within its radius", () => {
    const c = craft(engine);
    const foe = fakeFoe(5, 5);
    c.foes.push(foe);
    const spec: TrapSpec = { type: "spike", damage: 16, radius: 1.8 };
    c.traps.push({
      mesh: new THREE.Object3D(),
      spec,
      x: 5,
      z: 5,
      y: 0,
      cooldown: 0,
      burnT: 0,
    });
    c.updateTraps(0.1);
    expect(foe.hp).toBe(84); // 100 - 16
  });

  it("leaves a foe outside the radius untouched", () => {
    const c = craft(engine);
    const foe = fakeFoe(20, 20);
    c.foes.push(foe);
    const spec: TrapSpec = { type: "spike", damage: 16, radius: 1.8 };
    c.traps.push({
      mesh: new THREE.Object3D(),
      spec,
      x: 5,
      z: 5,
      y: 0,
      cooldown: 0,
      burnT: 0,
    });
    c.updateTraps(0.1);
    expect(foe.hp).toBe(100);
  });

  it("a bomb trap is consumed after it detonates", () => {
    const c = craft(engine);
    c.foes.push(fakeFoe(5, 5));
    const spec: TrapSpec = { type: "bomb", damage: 40, radius: 3.5, explode: true };
    c.traps.push({
      mesh: new THREE.Object3D(),
      spec,
      x: 5,
      z: 5,
      y: 0,
      cooldown: 0,
      burnT: 0,
    });
    c.updateTraps(0.1);
    expect(c.traps).toHaveLength(0);
  });
});

describe("VoxelEngine armor damage reduction", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("equipped defense reduces incoming damage on the player", () => {
    const c = craft(engine);
    engine.setArmorDefense(5); // 20% mitigation
    c.playHealth = 100;
    c.playDead = false;
    c.damagePlayer(20);
    // 20 * (1 - 0.2) = 16 → health 100 - 16 = 84
    expect(c.playHealth).toBe(84);
  });

  it("takes full damage with no armor equipped", () => {
    const c = craft(engine);
    engine.setArmorDefense(0);
    c.playHealth = 100;
    c.playDead = false;
    c.damagePlayer(20);
    expect(c.playHealth).toBe(80);
  });

  it("reports the equipped defense through the combat snapshot", () => {
    let snapshot: { defense: number } | null = null;
    engine.onCombat = (s) => {
      snapshot = s as unknown as { defense: number };
    };
    engine.setArmorDefense(7);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.defense).toBe(7);
  });
});

type CoopTestHooks = {
  foes: ReturnType<typeof fakeFoe>[];
  playPos: THREE.Vector3;
  playDead: boolean;
  playHealth: number;
  playParryT: number;
  applyMeleeHit: () => void;
  updateFoes: (dt: number) => void;
};
function coopHooks(engine: VoxelEngine): CoopTestHooks {
  return engine as unknown as CoopTestHooks;
}

describe("VoxelEngine co-op combat sync", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("a peer renders the host's foe snapshot instead of running its own AI", () => {
    engine.setCoopRole(true, false); // co-op peer
    const c = coopHooks(engine);
    const foe = fakeFoe(5, 5);
    foe.state = "idle";
    c.foes.push(foe);
    // host says this foe is now chasing, several blocks away
    engine.applyRemoteFoes([
      { i: 0, x: 10, y: 0, z: 5, ry: 0, hp: 80, st: 1, stg: 1, bz: false },
    ]);
    // one frame: updateFoes routes to the remote-render path for peers
    c.updateFoes(0.05);
    // position lerps toward the host's snapshot (not driven by local AI)
    expect(foe.holder.position.x).toBeGreaterThan(5);
    expect(foe.holder.position.x).toBeLessThan(10);
    // state + hp adopt the host's authority
    expect(foe.state).toBe("chase");
    expect(foe.hp).toBe(80);
  });

  it("a peer reports melee hits to the host instead of applying damage", () => {
    engine.setCoopRole(true, false); // co-op peer
    const hits: { i: number; dmg: number }[] = [];
    engine.onCoopHit = (h) => hits.push(h);
    const c = coopHooks(engine);
    c.playDead = false;
    c.playPos.set(5, 0, 5);
    const foe = fakeFoe(5, 5); // co-located → inside the melee cone
    c.foes.push(foe);
    c.applyMeleeHit();
    // the hit is reported to the host (the foe authority)…
    expect(hits.length).toBe(1);
    expect(hits[0].i).toBe(0);
    expect(hits[0].dmg).toBeGreaterThan(0);
    // …and NOT applied locally — the peer never damages its own foes
    expect(foe.hp).toBe(foe.maxHp);
  });

  it("the host applies a peer's relayed hit to the foe", () => {
    engine.setCoopRole(true, true); // co-op host (foe authority)
    const c = coopHooks(engine);
    const foe = fakeFoe(5, 5, 100);
    c.foes.push(foe);
    engine.applyRemoteHit({ i: 0, dmg: 30 });
    expect(foe.hp).toBe(70);
  });

  it("the host's foe strikes a connected peer and relays the damage to them", () => {
    engine.setCoopRole(true, true); // host = foe authority
    const c = coopHooks(engine);
    // host's own player is out of the fight (dead) so the foe targets the peer
    c.playDead = true;
    c.playPos.set(40, 0, 40);
    // a peer standing right on top of the foe (embodied + alive)
    engine.setRemoteState("peerA", {
      x: 5,
      y: 0,
      z: 5,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vz: 0,
      held: null,
      inWater: false,
      dead: false,
      embodied: true,
      party: null,
    });
    const hits: { id: string; foeIdx: number; dmg: number; aoe: boolean }[] = [];
    engine.onCoopPlayerHit = (id, foeIdx, dmg, aoe) =>
      hits.push({ id, foeIdx, dmg, aoe });
    const foe = fakeFoe(5, 5);
    foe.state = "strike";
    foe.stateT = 0.18;
    foe.hitDone = false;
    foe.reach = 2;
    foe.dmg = 7;
    c.foes.push(foe);
    c.updateFoes(0.02);
    // the foe's blow is routed to the peer it hit, not the host's local player,
    // tagged with the striking foe's index so the peer can report a parry back
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe("peerA");
    expect(hits[0].foeIdx).toBe(0);
    expect(hits[0].dmg).toBe(7);
    expect(hits[0].aoe).toBe(false);
  });

  it("a peer applies a relayed foe hit to its own local player", () => {
    engine.setCoopRole(true, false); // peer
    const c = coopHooks(engine);
    c.playDead = false;
    c.playHealth = 100;
    engine.setArmorDefense(0);
    engine.applyRemotePlayerHit(0, 20);
    expect(c.playHealth).toBe(80);
  });

  it("a peer's well-timed parry negates the blow and reports it to the host", () => {
    engine.setCoopRole(true, false); // peer
    const c = coopHooks(engine);
    c.playDead = false;
    c.playHealth = 100;
    engine.setArmorDefense(0);
    const parried: number[] = [];
    engine.onCoopPlayerParry = (i) => parried.push(i);
    c.playParryT = 0.2; // parry window open when the relayed blow arrives
    engine.applyRemotePlayerHit(3, 20, false);
    // the blow is fully negated…
    expect(c.playHealth).toBe(100);
    // …and the parry is reported to the host, tagged with the foe index
    expect(parried).toEqual([3]);
  });

  it("a peer cannot parry an unblockable AOE slam (takes the damage)", () => {
    engine.setCoopRole(true, false); // peer
    const c = coopHooks(engine);
    c.playDead = false;
    c.playHealth = 100;
    engine.setArmorDefense(0);
    const parried: number[] = [];
    engine.onCoopPlayerParry = (i) => parried.push(i);
    c.playParryT = 0.2; // parry window open, but AOE ignores it
    engine.applyRemotePlayerHit(1, 20, true);
    expect(c.playHealth).toBe(80);
    expect(parried).toEqual([]);
  });

  it("the host staggers the foe when a peer reports a parry", () => {
    engine.setCoopRole(true, true); // host = foe authority
    const c = coopHooks(engine);
    const foe = fakeFoe(5, 5);
    foe.state = "strike";
    c.foes.push(foe);
    engine.applyRemotePlayerParry(0);
    expect(foe.state).toBe("stagger");
  });

  it("the host snapshots only live foes for broadcast", () => {
    engine.setCoopRole(true, true);
    const c = coopHooks(engine);
    const alive = fakeFoe(2, 2, 50);
    const dead = fakeFoe(8, 8, 0);
    dead.holder.visible = false; // a sunk corpse is no longer broadcast
    c.foes.push(alive, dead);
    const snaps = engine.getFoeSnapshots();
    expect(snaps.length).toBe(1);
    expect(snaps[0].i).toBe(0);
    expect(snaps[0].hp).toBe(50);
  });
});

function remotePlayer(
  x: number,
  z: number,
  party: string | null,
): Parameters<VoxelEngine["setRemoteState"]>[1] {
  return {
    x,
    y: 0,
    z,
    yaw: 0,
    pitch: 0,
    vx: 0,
    vz: 0,
    held: null,
    inWater: false,
    dead: false,
    embodied: true,
    party,
  };
}

describe("VoxelEngine co-op PvP / party", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let engine: VoxelEngine;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");
    engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");
    engine.setCoopRole(true, false); // any role works for symmetric PvP
  });

  afterEach(() => {
    engine.dispose();
    vi.restoreAllMocks();
  });

  it("a melee swing damages a non-party player and relays the hit", () => {
    const c = coopHooks(engine);
    c.playDead = false;
    c.playPos.set(5, 0, 5);
    const hits: { id: string; dmg: number }[] = [];
    engine.onCoopPvpHit = (id, dmg) => hits.push({ id, dmg });
    // a player with no party, co-located → inside the melee cone
    engine.setRemoteState("enemy", remotePlayer(5, 5, null));
    c.applyMeleeHit();
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe("enemy");
    expect(hits[0].dmg).toBeGreaterThan(0);
  });

  it("a melee swing never damages a same-party teammate", () => {
    const c = coopHooks(engine);
    c.playDead = false;
    c.playPos.set(5, 0, 5);
    engine.setLocalParty("redteam");
    const hits: { id: string; dmg: number }[] = [];
    engine.onCoopPvpHit = (id, dmg) => hits.push({ id, dmg });
    // a teammate sharing our party, co-located inside the cone → no damage
    engine.setRemoteState("mate", remotePlayer(5, 5, "REDTEAM"));
    c.applyMeleeHit();
    expect(hits.length).toBe(0);
  });

  it("an enemy in a DIFFERENT party is still hit", () => {
    const c = coopHooks(engine);
    c.playDead = false;
    c.playPos.set(5, 0, 5);
    engine.setLocalParty("redteam");
    const hits: { id: string; dmg: number }[] = [];
    engine.onCoopPvpHit = (id, dmg) => hits.push({ id, dmg });
    engine.setRemoteState("blue", remotePlayer(5, 5, "BLUETEAM"));
    c.applyMeleeHit();
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe("blue");
  });

  it("a relayed PvP hit damages our own local player", () => {
    const c = coopHooks(engine);
    c.playDead = false;
    c.playHealth = 100;
    engine.setArmorDefense(0);
    engine.applyRemotePvpHit(25);
    expect(c.playHealth).toBe(75);
  });
});
