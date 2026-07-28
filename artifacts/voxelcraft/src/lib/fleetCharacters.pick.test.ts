import { beforeEach, describe, expect, it } from "vitest";
import {
  GUEST_EXPLORER_ID,
  pickActiveCharacter,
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
});
