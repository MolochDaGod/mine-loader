import { describe, it, expect } from "vitest";
import {
  normalizeVillagers,
  defaultVillagerRoster,
  resolveRoster,
  isDefaultEntry,
  resolveHomeVillage,
  rosterForVillage,
  fillerVillagerCount,
  groupRosterByVillage,
  villageName,
  villagerColor,
  VILLAGER_MODELS,
  MAX_VILLAGERS,
  MIN_VILLAGE_POP,
  type VillagerEntry,
} from "./villagers";

function entry(over: Partial<VillagerEntry> = {}): VillagerEntry {
  return {
    id: over.id ?? "v1",
    name: "Test Villager",
    role: "Tester",
    personality: "You are a test villager.",
    greeting: "Hi.",
    emoji: "🙂",
    model: "villager0",
    homeVillage: 0,
    enabled: true,
    ...over,
  };
}

describe("normalizeVillagers", () => {
  it("returns null for absent/garbage input (default roster applies)", () => {
    expect(normalizeVillagers(undefined)).toBeNull();
    expect(normalizeVillagers(null)).toBeNull();
    expect(normalizeVillagers("junk")).toBeNull();
    expect(normalizeVillagers({ a: 1 })).toBeNull();
  });

  it("preserves an empty array (deliberately empty roster)", () => {
    expect(normalizeVillagers([])).toEqual([]);
  });

  it("passes through a valid entry", () => {
    const out = normalizeVillagers([entry()]);
    expect(out).toHaveLength(1);
    expect(out![0]).toMatchObject({ id: "v1", name: "Test Villager" });
  });

  it("drops non-object items and entries without a name", () => {
    const out = normalizeVillagers([null, 42, "x", entry({ id: "ok" }), { id: "noname" }]);
    expect(out).toHaveLength(1);
    expect(out![0].id).toBe("ok");
  });

  it("caps the roster length", () => {
    const raw = Array.from({ length: MAX_VILLAGERS + 20 }, (_, i) =>
      entry({ id: `v${i}` }),
    );
    expect(normalizeVillagers(raw)).toHaveLength(MAX_VILLAGERS);
  });

  it("clamps string lengths", () => {
    const out = normalizeVillagers([
      entry({ personality: "p".repeat(2000), greeting: "g".repeat(2000) }),
    ]);
    expect(out![0].personality.length).toBeLessThanOrEqual(500);
    expect(out![0].greeting.length).toBeLessThanOrEqual(200);
  });

  it("whitelists the model and falls back to villager0", () => {
    const out = normalizeVillagers([
      entry({ model: "box_hero" }),
      entry({ id: "v2", model: "villager5" }),
    ]);
    expect(out![0].model).toBe("villager0");
    expect(out![1].model).toBe("villager5");
  });

  it("clamps hostile homeVillage numbers", () => {
    const out = normalizeVillagers([
      entry({ homeVillage: -9 }),
      entry({ id: "v2", homeVillage: 9999 }),
      entry({ id: "v3", homeVillage: Number.NaN }),
    ]);
    expect(out![0].homeVillage).toBe(0);
    expect(out![1].homeVillage).toBe(MAX_VILLAGERS - 1);
    expect(out![2].homeVillage).toBe(0);
  });

  it("dedupes ids and generates missing ids", () => {
    const out = normalizeVillagers([
      entry({ id: "dup" }),
      entry({ id: "dup" }),
      entry({ id: "" }),
    ]);
    expect(out).toHaveLength(2);
    expect(out![1].id).toMatch(/^vill_/);
  });

  it("defaults enabled to true unless explicitly false", () => {
    const out = normalizeVillagers([
      { ...entry(), enabled: undefined },
      entry({ id: "v2", enabled: false }),
    ]);
    expect(out![0].enabled).toBe(true);
    expect(out![1].enabled).toBe(false);
  });
});

describe("default roster", () => {
  it("has the five classic personas with valid models", () => {
    const roster = defaultVillagerRoster();
    expect(roster.map((e) => e.id)).toEqual([
      "blacksmith",
      "witch",
      "explorer",
      "librarian",
      "trader",
    ]);
    for (const e of roster) {
      expect(VILLAGER_MODELS).toContain(e.model);
      expect(e.enabled).toBe(true);
      expect(e.personality.length).toBeGreaterThan(0);
    }
  });

  it("round-trips through normalizeVillagers unchanged", () => {
    const roster = defaultVillagerRoster();
    expect(normalizeVillagers(roster)).toEqual(roster);
  });

  it("resolveRoster: null → defaults, [] stays empty", () => {
    expect(resolveRoster(null)).toEqual(defaultVillagerRoster());
    expect(resolveRoster(undefined)).toEqual(defaultVillagerRoster());
    expect(resolveRoster([])).toEqual([]);
  });

  it("isDefaultEntry flags unmodified defaults only", () => {
    const [first] = defaultVillagerRoster();
    expect(isDefaultEntry(first)).toBe(true);
    expect(isDefaultEntry({ ...first, personality: "edited" })).toBe(false);
    expect(isDefaultEntry(entry({ id: "custom" }))).toBe(false);
  });
});

describe("village assignment", () => {
  it("resolves home village modulo the village count", () => {
    expect(resolveHomeVillage(entry({ homeVillage: 7 }), 3)).toBe(1);
    expect(resolveHomeVillage(entry({ homeVillage: 2 }), 3)).toBe(2);
    expect(resolveHomeVillage(entry({ homeVillage: 5 }), 0)).toBe(0);
  });

  it("rosterForVillage filters by resolved village and enabled flag", () => {
    const roster = [
      entry({ id: "a", homeVillage: 0 }),
      entry({ id: "b", homeVillage: 3 }), // 3 % 3 = 0
      entry({ id: "c", homeVillage: 1 }),
      entry({ id: "d", homeVillage: 0, enabled: false }),
    ];
    expect(rosterForVillage(roster, 0, 3).map((e) => e.id)).toEqual(["a", "b"]);
    expect(rosterForVillage(roster, 1, 3).map((e) => e.id)).toEqual(["c"]);
    expect(rosterForVillage(roster, 2, 3)).toEqual([]);
  });

  it("groupRosterByVillage groups everything (disabled included) sorted", () => {
    const roster = [
      entry({ id: "a", homeVillage: 2 }),
      entry({ id: "b", homeVillage: 0, enabled: false }),
      entry({ id: "c", homeVillage: 2 }),
    ];
    const groups = groupRosterByVillage(roster, 4);
    expect([...groups.keys()]).toEqual([0, 2]);
    expect(groups.get(2)!.map((e) => e.id)).toEqual(["a", "c"]);
  });

  it("filler tops up only below the minimum population", () => {
    expect(fillerVillagerCount(0)).toBe(MIN_VILLAGE_POP);
    expect(fillerVillagerCount(1)).toBe(MIN_VILLAGE_POP - 1);
    expect(fillerVillagerCount(MIN_VILLAGE_POP)).toBe(0);
    expect(fillerVillagerCount(10)).toBe(0);
  });

  it("village names are deterministic and unique-ish", () => {
    expect(villageName(0)).toBe(villageName(0));
    expect(villageName(0)).not.toBe(villageName(1));
    expect(villageName(12)).toContain("2");
  });

  it("villagerColor maps variants to hex colors", () => {
    expect(villagerColor("villager0")).toMatch(/^#[0-9a-f]{6}$/);
    expect(villagerColor("unknown")).toMatch(/^#[0-9a-f]{6}$/);
  });
});
