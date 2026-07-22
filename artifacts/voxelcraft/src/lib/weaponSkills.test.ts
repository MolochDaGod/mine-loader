import { describe, it, expect } from "vitest";
import {
  skillBySlot,
  skillForHotbar,
  skillKitForStyle,
} from "./weaponSkills";

describe("weaponSkills", () => {
  it("fills 1–5 + class + ult for every style", () => {
    for (const style of ["sword", "bow", "magic", "gun", "unarmed"] as const) {
      const kit = skillKitForStyle(style);
      expect(kit).toHaveLength(7);
      expect(skillBySlot(style, 1)?.kind).toBe("standard");
      expect(skillBySlot(style, "class")?.kind).toBe("class");
      expect(skillBySlot(style, "ultimate")?.kind).toBe("ultimate");
    }
  });

  it("hotbar index maps to slots 1–5", () => {
    expect(skillForHotbar("sword", 0)?.slot).toBe(1);
    expect(skillForHotbar("sword", 4)?.slot).toBe(5);
    expect(skillForHotbar("sword", 5)).toBeNull();
  });
});
