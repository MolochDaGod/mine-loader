import { describe, it, expect, beforeEach } from "vitest";
import {
  saveProject,
  loadProject,
  clearProject,
  loadWorldSeed,
  WORLDGEN_VERSION,
} from "./storage";

// Minimal localStorage stand-in for the node test environment.
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
}

const KEY = "voxelforge.project.v1";
const WGV_KEY = "voxelforge.worldgen.v1";

describe("project storage worldgen version gate", () => {
  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage();
    // Establish provenance for this session the way Studio does on mount:
    // loadProject always runs before any save.
    loadProject();
  });

  it("round-trips a save and stamps the current worldgen version", () => {
    saveProject('{"world":1}');
    expect(loadProject()).toBe('{"world":1}');
    expect(localStorage.getItem(WGV_KEY)).toBe(String(WORLDGEN_VERSION));
  });

  it("discards a saved world with a missing version key (pre-gate save)", () => {
    localStorage.setItem(KEY, '{"stale":true}');
    expect(loadProject()).toBeNull();
    // Both keys cleared so the next save starts clean.
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(WGV_KEY)).toBeNull();
  });

  it("discards a saved world with an outdated version", () => {
    localStorage.setItem(KEY, '{"stale":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION - 1));
    expect(loadProject()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("stashes a discarded stale world under a per-version backup key", () => {
    localStorage.setItem(KEY, '{"stale":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION - 1));
    expect(loadProject()).toBeNull();
    expect(
      localStorage.getItem(`voxelforge.project.backup.v${WORLDGEN_VERSION - 1}`),
    ).toBe('{"stale":true}');
  });

  it("keeps the old world loadable if the project write fails after the version write", () => {
    // saveProject writes WGV_KEY first; simulate the second write (KEY)
    // failing on quota — the previously saved world must survive the gate.
    localStorage.setItem(KEY, '{"old":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION));
    loadProject(); // re-establish provenance against this storage state
    const store = localStorage as unknown as MemoryStorage;
    const realSet = store.setItem.bind(store);
    store.setItem = (k: string, v: string) => {
      if (k === KEY) throw new Error("quota");
      realSet(k, v);
    };
    saveProject('{"new":true}');
    store.setItem = realSet;
    expect(loadProject()).toBe('{"old":true}');
  });

  it("saves after a discarded stale world stamp the current version", () => {
    localStorage.setItem(KEY, '{"old-world":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION - 1));
    expect(loadProject()).toBeNull(); // stale discarded → fresh regen follows
    saveProject('{"fresh":true}');
    expect(localStorage.getItem(WGV_KEY)).toBe(String(WORLDGEN_VERSION));
    expect(loadProject()).toBe('{"fresh":true}');
  });

  it("never re-stamps a save without load provenance (v2 poisoning hole)", async () => {
    // The poisoning vector: storage code with a NEW version constant gets
    // swapped into a session whose world was loaded under OLD code (module
    // state reset, loadProject never re-ran). A save from that session must
    // NOT overwrite the old stamp with the new version — the stale snapshot
    // would dodge the regeneration gate forever. Import a fresh module
    // instance so no loadProject() has run in its lifetime.
    const { vi } = await import("vitest");
    vi.resetModules();
    const fresh = await import("./storage");
    localStorage.setItem(KEY, '{"old-world":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION - 1));
    fresh.saveProject('{"old-world-resaved":true}');
    // Stamp untouched → the next load still discards it.
    expect(localStorage.getItem(WGV_KEY)).toBe(String(WORLDGEN_VERSION - 1));
    expect(fresh.loadProject()).toBeNull();
  });

  it("clearProject removes the saved world", () => {
    saveProject('{"world":1}');
    clearProject();
    expect(loadProject()).toBeNull();
  });
});

describe("world seed lifecycle", () => {
  const SEED_KEY = "voxelforge.worldseed.v1";

  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage();
  });

  it("rolls and persists a seed on first load, then reuses it", () => {
    const first = loadWorldSeed();
    expect(Number.isInteger(first) && first > 0).toBe(true);
    expect(localStorage.getItem(SEED_KEY)).toBe(String(first));
    expect(loadWorldSeed()).toBe(first);
  });

  it("New World (clearProject) rotates the seed", () => {
    const first = loadWorldSeed();
    // clearProject rolls a fresh seed; a collision is astronomically unlikely
    // but retry-tolerant assertion keeps the test non-flaky regardless.
    let changed = false;
    for (let i = 0; i < 5 && !changed; i++) {
      clearProject();
      changed = loadWorldSeed() !== first;
    }
    expect(changed).toBe(true);
  });

  it("worldgen version regeneration preserves the seed", () => {
    const seed = loadWorldSeed();
    // Simulate a stale save being discarded by the version gate.
    localStorage.setItem(KEY, '{"stale":true}');
    localStorage.setItem(WGV_KEY, String(WORLDGEN_VERSION - 1));
    expect(loadProject()).toBeNull();
    expect(loadWorldSeed()).toBe(seed);
  });

  it("rejects a corrupt stored seed and rolls a fresh one", () => {
    localStorage.setItem(SEED_KEY, "not-a-number");
    const seed = loadWorldSeed();
    expect(Number.isInteger(seed) && seed > 0).toBe(true);
    expect(localStorage.getItem(SEED_KEY)).toBe(String(seed));
  });
});
