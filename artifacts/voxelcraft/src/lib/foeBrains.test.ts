import { describe, it, expect } from "vitest";
import {
  foeBrainFromLoadout,
  foeClipPack,
  roleFromFoeLoadout,
  styleFromFoeLoadout,
} from "./foeBrains";

describe("foeBrains", () => {
  it("maps boss names to boss role", () => {
    expect(roleFromFoeLoadout({ name: "Fallen King", isBoss: true })).toBe(
      "boss",
    );
    expect(roleFromFoeLoadout({ name: "Dragon Usurper" })).toBe("boss");
  });

  it("maps archers and casters", () => {
    expect(roleFromFoeLoadout({ name: "Goblin Archer", weapon: "Bow" })).toBe(
      "skirmisher",
    );
    expect(roleFromFoeLoadout({ name: "Dark Mage", weapon: "Staff" })).toBe(
      "caster",
    );
  });

  it("stages scale boss hp and shorten windup", () => {
    const s1 = foeBrainFromLoadout({ name: "Boss", isBoss: true, stage: 1 });
    const s3 = foeBrainFromLoadout({ name: "Boss", isBoss: true, stage: 3 });
    expect(s3.hp).toBeGreaterThan(s1.hp);
    expect(s3.windup).toBeLessThan(s1.windup);
    expect(s3.telegraphs).toBe(true);
  });

  it("clip packs include Idle + strike candidates", () => {
    for (const style of ["sword", "punch", "magic", "bow"] as const) {
      const p = foeClipPack(style);
      expect(p.idle.length).toBeGreaterThan(0);
      expect(p.strike.length).toBeGreaterThan(0);
    }
  });

  it("style follows weapon hints", () => {
    expect(
      styleFromFoeLoadout({ name: "Z", weapon: "Crossbow" }, "skirmisher"),
    ).toBe("bow");
    expect(styleFromFoeLoadout({ name: "Zombie" }, "swarm")).toBe("punch");
  });
});
