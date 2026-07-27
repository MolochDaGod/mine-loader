import { describe, it, expect } from "vitest";
import {
  DEFAULT_BINDINGS,
  GAME_ACTIONS,
  normalizeBindings,
  actionsForToken,
  findConflicts,
  hotbarSlotForToken,
  inputLabel,
  type Bindings,
} from "./keybindings";

describe("normalizeBindings", () => {
  it("returns a full default map for empty/invalid input", () => {
    const b = normalizeBindings(undefined);
    for (const a of GAME_ACTIONS) expect(b[a]).toBe(DEFAULT_BINDINGS[a]);
  });

  it("keeps valid overrides and lowercases them, defaulting missing/invalid entries", () => {
    const b = normalizeBindings({ moveForward: "I", jump: 42, interact: "" });
    expect(b.moveForward).toBe("i"); // overridden + lowercased
    expect(b.jump).toBe(DEFAULT_BINDINGS.jump); // non-string falls back
    expect(b.interact).toBe(DEFAULT_BINDINGS.interact); // empty falls back
    expect(b.attack).toBe(DEFAULT_BINDINGS.attack); // missing falls back
  });
});

describe("actionsForToken", () => {
  it("finds every action bound to a token (case-insensitive)", () => {
    expect(actionsForToken("w", DEFAULT_BINDINGS)).toEqual(["moveForward"]);
    expect(actionsForToken("W", DEFAULT_BINDINGS)).toEqual(["moveForward"]);
    expect(actionsForToken("mouse0", DEFAULT_BINDINGS)).toEqual(["attack"]);
  });
});

describe("findConflicts", () => {
  it("reports no conflicts for the default scheme (Q/Tab multi-bind intentional)", () => {
    expect(findConflicts(DEFAULT_BINDINGS).size).toBe(0);
  });

  it("canonical defaults: E interact, T block, C parry, F class, R ult, RMB aim/focus, Tab lock", () => {
    expect(DEFAULT_BINDINGS.interact).toBe("e");
    expect(DEFAULT_BINDINGS.block).toBe("t");
    expect(DEFAULT_BINDINGS.parry).toBe("c");
    expect(DEFAULT_BINDINGS.classAbility).toBe("f");
    expect(DEFAULT_BINDINGS.ultimate).toBe("r");
    expect(DEFAULT_BINDINGS.aim).toBe("mouse2"); // focus — not R
    expect(DEFAULT_BINDINGS.modeHold).toBe("q");
    expect(DEFAULT_BINDINGS.weaponSwap).toBe("q");
    expect(DEFAULT_BINDINGS.roll).toBe("x");
    expect(DEFAULT_BINDINGS.sheath).toBe("z");
    expect(DEFAULT_BINDINGS.lockon).toBe("tab");
    expect(DEFAULT_BINDINGS.camera).toBe("v");
    // C is parry only — not shared with another combat action
    expect(actionsForToken("c", DEFAULT_BINDINGS)).toEqual(["parry"]);
    expect(actionsForToken("r", DEFAULT_BINDINGS)).toEqual(["ultimate"]);
    expect(actionsForToken("e", DEFAULT_BINDINGS)).toEqual(["interact"]);
    expect(actionsForToken("t", DEFAULT_BINDINGS)).toEqual(["block"]);
  });

  it("reports a token bound to more than one action", () => {
    const b: Bindings = { ...DEFAULT_BINDINGS, moveBack: "w" }; // collides with moveForward
    const conflicts = findConflicts(b);
    expect(conflicts.has("w")).toBe(true);
    expect(conflicts.get("w")?.sort()).toEqual(["moveBack", "moveForward"]);
  });
});

describe("hotbarSlotForToken", () => {
  it("maps the default number keys to 0-based slots", () => {
    expect(hotbarSlotForToken("1", DEFAULT_BINDINGS)).toBe(0);
    expect(hotbarSlotForToken("9", DEFAULT_BINDINGS)).toBe(8);
  });

  it("returns null for non-hotbar tokens", () => {
    expect(hotbarSlotForToken("w", DEFAULT_BINDINGS)).toBeNull();
  });

  it("follows a remapped hotbar slot", () => {
    const b: Bindings = { ...DEFAULT_BINDINGS, hotbar1: "z" };
    expect(hotbarSlotForToken("z", b)).toBe(0);
    expect(hotbarSlotForToken("1", b)).toBeNull();
  });
});

describe("inputLabel", () => {
  it("labels mouse, named keys, and single chars", () => {
    expect(inputLabel("mouse0")).toBe("LMB");
    expect(inputLabel("mouse2")).toBe("RMB");
    expect(inputLabel(" ")).toBe("Space");
    expect(inputLabel("shift")).toBe("Shift");
    expect(inputLabel("w")).toBe("W");
    expect(inputLabel("")).toBe("—");
  });
});
