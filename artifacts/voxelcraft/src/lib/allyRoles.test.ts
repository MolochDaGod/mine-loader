import { describe, it, expect } from "vitest";
import {
  roleFromLoadout,
  roleStats,
  loadoutToStats,
  roleLabel,
  DEFAULT_PARTY_CREW,
  placePartyCrew,
  type AllyRole,
} from "./allyRoles";

describe("roleFromLoadout (the ally brain)", () => {
  it("maps healing/holy/staff skills + weapons to support", () => {
    expect(roleFromLoadout("Oak Staff", [])).toBe("support");
    expect(roleFromLoadout("Iron Sword", ["heal"])).toBe("support");
    expect(roleFromLoadout("Dagger", ["bless", "restore"])).toBe("support");
    expect(roleFromLoadout("Holy Wand", [])).toBe("support");
  });

  it("maps bows/crossbows/volley to ranged", () => {
    expect(roleFromLoadout("Crossbow", [])).toBe("ranged");
    expect(roleFromLoadout("Longbow", [])).toBe("ranged");
    expect(roleFromLoadout("Short Sword", ["volley"])).toBe("ranged");
  });

  it("maps shields/heavy blunt/guard-taunt to tank", () => {
    expect(roleFromLoadout("War Hammer", [])).toBe("tank");
    expect(roleFromLoadout("Mace", [])).toBe("tank");
    expect(roleFromLoadout("Iron Sword", ["shield", "taunt"])).toBe("tank");
    expect(roleFromLoadout("Sword & Board", ["guard"])).toBe("tank");
  });

  it("defaults to melee for plain swords/axes/unknown", () => {
    expect(roleFromLoadout("Iron Sword", [])).toBe("melee");
    expect(roleFromLoadout("Battle Axe", [])).toBe("melee");
    expect(roleFromLoadout("", [])).toBe("melee");
    expect(roleFromLoadout(undefined, undefined)).toBe("melee");
  });

  it("prioritizes a heal skill over the weapon class", () => {
    // a crossbow-carrying medic is still a healer
    expect(roleFromLoadout("Crossbow", ["heal"])).toBe("support");
    // a hammer-carrying medic too
    expect(roleFromLoadout("War Hammer", ["mend"])).toBe("support");
  });

  it("is case-insensitive", () => {
    expect(roleFromLoadout("CROSSBOW", [])).toBe("ranged");
    expect(roleFromLoadout("war HAMMER", [])).toBe("tank");
  });
});

describe("roleStats / loadoutToStats", () => {
  const roles: AllyRole[] = ["tank", "melee", "ranged", "support"];

  it("returns a coherent profile per role", () => {
    for (const r of roles) {
      const s = roleStats(r);
      expect(s.role).toBe(r);
      expect(s.hp).toBeGreaterThan(0);
      expect(s.dmg).toBeGreaterThan(0);
      expect(s.reach).toBeGreaterThan(0);
      expect(s.speed).toBeGreaterThan(0);
      expect(s.followDist).toBeGreaterThan(0);
      expect(Number.isInteger(s.tint)).toBe(true);
    }
  });

  it("encodes role identity in flags", () => {
    expect(roleStats("tank").taunts).toBe(true);
    expect(roleStats("ranged").ranged).toBe(true);
    expect(roleStats("support").heals).toBe(true);
    expect(roleStats("melee").taunts).toBe(false);
    expect(roleStats("melee").ranged).toBe(false);
    expect(roleStats("melee").heals).toBe(false);
    expect(roleStats("tank").blocks).toBe(true);
    expect(roleStats("tank").blockMitigation).toBeGreaterThan(0.5);
    expect(roleStats("ranged").dodges).toBe(true);
    expect(roleStats("ranged").blocks).toBe(false);
    expect(roleStats("support").dodges).toBe(true);
  });

  it("default 4-man crew is tank + ranged + healer", () => {
    expect(DEFAULT_PARTY_CREW).toHaveLength(3);
    const roles = DEFAULT_PARTY_CREW.map((c) =>
      roleFromLoadout(c.weapon, c.skills),
    );
    expect(roles).toEqual(["tank", "ranged", "support"]);
    const placed = placePartyCrew(64, 40);
    expect(placed).toHaveLength(3);
    expect(placed[0]!.name).toBe("Bulwark");
    expect(placed[1]!.name).toBe("Marksman");
    expect(placed[2]!.name).toBe("Mender");
  });

  it("tank is tankier than ranged/support; ranged outranges melee", () => {
    expect(roleStats("tank").hp).toBeGreaterThan(roleStats("ranged").hp);
    expect(roleStats("tank").hp).toBeGreaterThan(roleStats("support").hp);
    expect(roleStats("ranged").reach).toBeGreaterThan(roleStats("melee").reach);
  });

  it("loadoutToStats composes the brain + stats", () => {
    expect(loadoutToStats({ name: "A", weapon: "Crossbow", skills: [] }).role).toBe(
      "ranged",
    );
    expect(
      loadoutToStats({ name: "B", weapon: "Sword", skills: ["heal"] }).role,
    ).toBe("support");
  });
});

describe("roleLabel", () => {
  it("gives a friendly label per role", () => {
    expect(roleLabel("tank")).toBe("Guardian");
    expect(roleLabel("ranged")).toBe("Marksman");
    expect(roleLabel("support")).toBe("Healer");
    expect(roleLabel("melee")).toBe("Fighter");
  });
});
