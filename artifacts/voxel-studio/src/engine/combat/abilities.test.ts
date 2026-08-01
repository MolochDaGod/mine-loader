import { describe, it, expect } from "vitest";
import {
  CHARGE_SHOT,
  ELEMENTS,
  GRENADE,
  SUPER,
  chargeFraction,
  chargedShotSpec,
  weaponElement,
} from "./abilities";
import { ARSENAL } from "./weapons";
import { BUILTIN_SPELLS } from "../effects/spellPresets";

// ---------------------------------------------------------------------------
// Destiny-style ability kit — locks the pure-data contracts: every element is
// fully defined (colors, damage type, VFX preset ids that actually exist in
// the spell library), weapon→element pairing is stable, and the charge-shot
// math behaves at the boundaries.
// ---------------------------------------------------------------------------

describe("elements", () => {
  it("defines all three elements with existing VFX presets", () => {
    const spellIds = new Set(BUILTIN_SPELLS.map((s) => s.id));
    for (const el of Object.values(ELEMENTS)) {
      expect(el.color).toBeGreaterThan(0);
      expect(el.css).toMatch(/^#[0-9a-f]{6}$/i);
      expect(spellIds.has(el.grenadeSpell), el.grenadeSpell).toBe(true);
      expect(spellIds.has(el.superSpell), el.superSpell).toBe(true);
    }
  });

  it("pairs every arsenal weapon with a stable element", () => {
    for (const w of ARSENAL) {
      const el = weaponElement(w.name);
      expect(ELEMENTS[el]).toBeDefined();
      expect(weaponElement(w.name)).toBe(el); // deterministic
    }
    // The arsenal should not collapse onto a single element.
    const used = new Set(ARSENAL.map((w) => weaponElement(w.name)));
    expect(used.size).toBeGreaterThan(1);
  });
});

describe("ability tuning", () => {
  it("grenade and super deal real AoE damage on sane cooldowns", () => {
    expect(GRENADE.damage).toBeGreaterThan(0);
    expect(GRENADE.aoe).toBeGreaterThan(0);
    expect(GRENADE.cooldownMs).toBeGreaterThanOrEqual(3000);
    expect(SUPER.damage).toBeGreaterThan(GRENADE.damage);
    expect(SUPER.aoe).toBeGreaterThan(GRENADE.aoe);
    expect(SUPER.gainPerKill).toBeGreaterThan(SUPER.gainPerHit);
  });
});

describe("charged shot", () => {
  it("a tap never charges; a full hold caps at 1", () => {
    expect(chargeFraction(0)).toBe(0);
    expect(chargeFraction(CHARGE_SHOT.minHoldMs)).toBe(0);
    expect(chargeFraction(CHARGE_SHOT.minHoldMs + CHARGE_SHOT.chargeMs)).toBe(1);
    expect(chargeFraction(999999)).toBe(1);
  });

  it("scales damage linearly up to the max multiplier and adds AoE", () => {
    expect(chargedShotSpec(20, 0)).toEqual({ damage: 20, aoe: 0 });
    const full = chargedShotSpec(20, 1);
    expect(full.damage).toBe(Math.round(20 * CHARGE_SHOT.maxMultiplier));
    expect(full.aoe).toBe(CHARGE_SHOT.maxAoe);
    const half = chargedShotSpec(20, 0.5);
    expect(half.damage).toBeGreaterThan(20);
    expect(half.damage).toBeLessThan(full.damage);
    // Out-of-range fractions clamp.
    expect(chargedShotSpec(20, 2).damage).toBe(full.damage);
    expect(chargedShotSpec(20, -1)).toEqual({ damage: 20, aoe: 0 });
  });
});
