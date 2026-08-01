import { describe, it, expect, beforeEach } from "vitest";
import { loadProfile, saveProfile, sanitizePlayerName } from "./playerProfile";

// jsdom-free localStorage stub for the node test environment.
beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});

describe("sanitizePlayerName", () => {
  it("trims, strips control chars, and caps length", () => {
    expect(sanitizePlayerName("  Racalvin  ")).toBe("Racalvin");
    expect(sanitizePlayerName("bad\u0000name\u001f!")).toBe("badname!");
    expect(sanitizePlayerName("x".repeat(50))).toHaveLength(24);
  });
});

describe("profile persistence", () => {
  it("round-trips a saved name", () => {
    saveProfile({ name: " Pirate King " });
    expect(loadProfile()).toEqual({ name: "Pirate King" });
  });

  it("returns an empty profile on missing or corrupt data", () => {
    expect(loadProfile()).toEqual({ name: "" });
    localStorage.setItem("voxelforge.profile.v1", "{not json");
    expect(loadProfile()).toEqual({ name: "" });
    localStorage.setItem("voxelforge.profile.v1", JSON.stringify({ name: 5 }));
    expect(loadProfile()).toEqual({ name: "" });
  });
});
