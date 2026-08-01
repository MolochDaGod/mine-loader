import { describe, it, expect } from "vitest";
import { triggersForEvent } from "@workspace/items";
import { ARSENAL } from "./weapons";

// ---------------------------------------------------------------------------
// Weapon trigger derivation — every arsenal weapon must carry the declarative
// VFX triggers derived from its catalog colors (so combat spawns effects as
// DATA, not inline names). Headless: just inspects the assembled ARSENAL data.
// ---------------------------------------------------------------------------

describe("ARSENAL weapon triggers", () => {
  it("gives every ranged weapon onFire/onShot/onImpact triggers matching its colors", () => {
    const ranged = ARSENAL.filter((w) => !w.melee);
    expect(ranged.length).toBeGreaterThan(0);
    for (const w of ranged) {
      const fire = triggersForEvent(w.triggers, "onFire");
      const shot = triggersForEvent(w.triggers, "onShot");
      const impact = triggersForEvent(w.triggers, "onImpact");
      expect(fire).toHaveLength(1);
      expect(shot).toHaveLength(1);
      expect(impact).toHaveLength(1);
      expect(fire[0].effect).toBe("muzzle");
      expect(shot[0].effect).toBe("tracer");
      expect(impact[0].effect).toBe("impact");
      expect(fire[0].color).toBe(w.muzzleColor);
      expect(shot[0].color).toBe(w.tracerColor);
      expect(impact[0].color).toBe(w.impactColor);
    }
  });

  it("gives melee weapons no shot-VFX triggers (swing is fired by CombatSystem)", () => {
    const melee = ARSENAL.filter((w) => w.melee);
    expect(melee.length).toBeGreaterThan(0);
    for (const w of melee) {
      expect(w.triggers ?? []).toHaveLength(0);
    }
  });
});
