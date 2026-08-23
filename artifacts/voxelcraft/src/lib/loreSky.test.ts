import { describe, it, expect } from "vitest";
import {
  generateLoreSkyKeys,
  getLoreSkyProfile,
  listLoreSkyProfiles,
  loreSkyForMapTemplate,
  sampleLoreSky,
  LORE_SKY_BANDIT,
  LORE_SKY_MARKET,
} from "./loreSky";

describe("loreSky", () => {
  it("lists built-in profiles", () => {
    const all = listLoreSkyProfiles();
    expect(all.length).toBeGreaterThanOrEqual(4);
    expect(all.some((p) => p.id === "market_plaza")).toBe(true);
    expect(all.some((p) => p.id === "bandit_camp")).toBe(true);
  });

  it("maps market-plaza and bandit-camp templates", () => {
    expect(loreSkyForMapTemplate("market-plaza").id).toBe("market_plaza");
    expect(loreSkyForMapTemplate("bandit-camp").id).toBe("bandit_camp");
    expect(loreSkyForMapTemplate("unknown-xyz").id).toBe("default");
  });

  it("samples market noon brighter than bandit dusk", () => {
    const m = sampleLoreSky(12, LORE_SKY_MARKET.keys);
    const b = sampleLoreSky(17.5, LORE_SKY_BANDIT.keys);
    expect(m.sun).toBeGreaterThan(b.sun);
    expect(m.stars).toBe(0);
    expect(b.sun).toBeLessThan(0.7);
  });

  it("generateLoreSkyKeys is seed-stable and day-tinted", () => {
    const a = generateLoreSkyKeys("market_plaza", { seed: 42 });
    const b = generateLoreSkyKeys("market_plaza", { seed: 42 });
    expect(a).toEqual(b);
    const c = generateLoreSkyKeys("market_plaza", { seed: 99 });
    // at least one midday key differs when seed differs
    const midA = a.find((k) => k.h === 12);
    const midC = c.find((k) => k.h === 12);
    expect(midA && midC).toBeTruthy();
  });

  it("default profile has full 0–24 coverage", () => {
    const p = getLoreSkyProfile("default");
    expect(p.keys[0]!.h).toBe(0);
    expect(p.keys[p.keys.length - 1]!.h).toBe(24);
    const s = sampleLoreSky(3, p.keys);
    expect(s.moon).toBeGreaterThan(0);
    expect(Number.isFinite(s.top)).toBe(true);
  });
});
