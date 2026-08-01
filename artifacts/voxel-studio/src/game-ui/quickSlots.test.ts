import { describe, expect, it } from "vitest";
import {
  QUICK_SLOT_COUNT,
  assignQuickSlot,
  normalizeQuickSlots,
  quickSlotForKeyEvent,
  quickSlotQty,
  quickSlotUseIndex,
} from "./quickSlots";

describe("normalizeQuickSlots", () => {
  it("coerces junk into a 3-null array", () => {
    expect(normalizeQuickSlots(null)).toEqual([null, null, null]);
    expect(normalizeQuickSlots("nope")).toEqual([null, null, null]);
    expect(normalizeQuickSlots([1, {}, ""])).toEqual([null, null, null]);
  });

  it("keeps valid ids and truncates extras", () => {
    expect(normalizeQuickSlots(["potion", null, "elixir", "extra"])).toEqual([
      "potion",
      null,
      "elixir",
    ]);
  });

  it("pads short arrays", () => {
    expect(normalizeQuickSlots(["potion"])).toEqual(["potion", null, null]);
  });
});

describe("assignQuickSlot", () => {
  it("assigns and clears without mutating the input", () => {
    const before = [null, null, null];
    const after = assignQuickSlot(before, 1, "potion");
    expect(after).toEqual([null, "potion", null]);
    expect(before).toEqual([null, null, null]);
    expect(assignQuickSlot(after, 1, null)).toEqual([null, null, null]);
  });

  it("removes the item from other slots (no double-binding)", () => {
    const slots = assignQuickSlot(["potion", null, null], 2, "potion");
    expect(slots).toEqual([null, null, "potion"]);
  });

  it("ignores out-of-range slots", () => {
    expect(assignQuickSlot([null, null, null], -1, "potion")).toEqual([null, null, null]);
    expect(assignQuickSlot([null, null, null], QUICK_SLOT_COUNT, "potion")).toEqual([
      null,
      null,
      null,
    ]);
  });
});

describe("quickSlotForKeyEvent", () => {
  const base = { repeat: false, editableFocused: false, uiOpen: false };

  it("maps B/N/M to slots 0/1/2", () => {
    expect(quickSlotForKeyEvent({ ...base, code: "KeyB" })).toBe(0);
    expect(quickSlotForKeyEvent({ ...base, code: "KeyN" })).toBe(1);
    expect(quickSlotForKeyEvent({ ...base, code: "KeyM" })).toBe(2);
    expect(quickSlotForKeyEvent({ ...base, code: "KeyA" })).toBeNull();
  });

  it("ignores key repeats — holding B consumes exactly one item", () => {
    expect(quickSlotForKeyEvent({ ...base, code: "KeyB", repeat: true })).toBeNull();
  });

  it("ignores keys while typing or while an overlay is open", () => {
    expect(
      quickSlotForKeyEvent({ ...base, code: "KeyB", editableFocused: true }),
    ).toBeNull();
    expect(quickSlotForKeyEvent({ ...base, code: "KeyB", uiOpen: true })).toBeNull();
  });
});

describe("quickSlotQty / quickSlotUseIndex", () => {
  const inv = [
    { itemId: "potion", qty: 2 },
    { itemId: null, qty: 0 },
    { itemId: "potion", qty: 3 },
    { itemId: "elixir", qty: 0 },
  ];

  it("sums quantity across stacks", () => {
    expect(quickSlotQty(inv, "potion")).toBe(5);
    expect(quickSlotQty(inv, "elixir")).toBe(0);
    expect(quickSlotQty(inv, "missing")).toBe(0);
  });

  it("uses the first non-empty stack", () => {
    expect(quickSlotUseIndex(inv, "potion")).toBe(0);
    expect(quickSlotUseIndex(inv, "elixir")).toBeNull();
    expect(quickSlotUseIndex(inv, "missing")).toBeNull();
  });
});
