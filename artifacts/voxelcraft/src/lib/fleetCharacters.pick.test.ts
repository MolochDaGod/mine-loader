import { beforeEach, describe, expect, it } from "vitest";
import {
  GUEST_EXPLORER_ID,
  pickActiveCharacter,
  isPlayCharacterUuid,
  type FleetCharacter,
} from "./fleetCharacters";

const ROSTER: FleetCharacter[] = [
  { id: "hero-a", name: "Aria", raceId: "human", classId: "warrior" },
  { id: "hero-b", name: "Bram", raceId: "orc", classId: "barbarian" },
];

describe("pickActiveCharacter", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      /* jsdom */
    }
  });

  it("returns guest Explorer when roster empty", () => {
    const ch = pickActiveCharacter([], null, "GuestBob");
    expect(ch.id).toBe(GUEST_EXPLORER_ID);
    expect(ch.name).toBe("GuestBob");
    expect(ch.raceId).toBe("explorer");
  });

  it("prefers matching preferredId from roster", () => {
    const ch = pickActiveCharacter(ROSTER, "hero-b");
    expect(ch.id).toBe("hero-b");
    expect(ch.name).toBe("Bram");
  });

  it("falls back to first roster hero when preferred missing", () => {
    const ch = pickActiveCharacter(ROSTER, "missing-id");
    expect(ch.id).toBe("hero-a");
  });

  it("never returns null — always a playable body", () => {
    const a = pickActiveCharacter([], undefined);
    const b = pickActiveCharacter(ROSTER, null);
    expect(a.id).toBeTruthy();
    expect(b.id).toBeTruthy();
  });

  it("guest explorer uses Mixamo pipeline, not box_hero", () => {
    const ch = pickActiveCharacter([], null);
    expect(ch.config?.pipeline).toBe("explorer_mixamo");
    expect(ch.config?.avatarKey).toBe("grudge_explorer");
  });

  it("skips warlords-era rows for Realms play", () => {
    const mixed: FleetCharacter[] = [
      { id: "wl", name: "Duke", gameEra: "warlords", sourceEra: "warlords" },
      { id: "vx", name: "Scout", gameEra: "voxel", raceId: "explorer" },
    ];
    const ch = pickActiveCharacter(mixed, "wl");
    expect(ch.id).toBe("vx");
  });
});

describe("isPlayCharacterUuid", () => {
  it("accepts RFC UUID and rejects guest / stamps", () => {
    expect(isPlayCharacterUuid("3f1c8e2a-9b44-4d11-a2c0-7e5b1d4a9f10")).toBe(true);
    expect(isPlayCharacterUuid("guest_explorer")).toBe(false);
    expect(isPlayCharacterUuid("GRDG-XXXX")).toBe(false);
    expect(isPlayCharacterUuid(null)).toBe(false);
  });
});
