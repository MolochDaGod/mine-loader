import { describe, it, expect } from "vitest";
import {
  locomotionClassFor,
  isFlyerKey,
  flyerWorldY,
  usesFeetOnTerrain,
  usesFlight,
} from "./locomotionClass";

describe("locomotionClass", () => {
  it("classifies biped characters", () => {
    expect(locomotionClassFor("character", "box_hero")).toBe("biped");
    expect(locomotionClassFor("character", "grudge6_human")).toBe("biped");
    expect(locomotionClassFor("character", "knight")).toBe("biped");
  });

  it("classifies flyers separately from bipeds", () => {
    expect(isFlyerKey("owl")).toBe(true);
    expect(isFlyerKey("ender_dragon")).toBe(true);
    expect(isFlyerKey("mini_dragon")).toBe(true);
    expect(locomotionClassFor("animal", "owl")).toBe("flyer");
    expect(locomotionClassFor("character", "ender_dragon")).toBe("flyer");
    expect(usesFlight("flyer")).toBe(true);
    expect(usesFeetOnTerrain("flyer")).toBe(false);
  });

  it("classifies ground animals", () => {
    expect(locomotionClassFor("animal", "horse")).toBe("ground_animal");
    expect(locomotionClassFor("animal", "wolf")).toBe("ground_animal");
    expect(usesFeetOnTerrain("ground_animal")).toBe(true);
    expect(usesFlight("ground_animal")).toBe(false);
  });

  it("flyerWorldY stays above terrain feet", () => {
    const y = flyerWorldY(40, "owl", 0);
    expect(y).toBeGreaterThan(40 + 2);
  });
});
