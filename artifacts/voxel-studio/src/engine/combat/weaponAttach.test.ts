import { describe, expect, it } from "vitest";
import { ARSENAL } from "./weapons";

/** Locks the third-person hand-attach selection in toWeaponDef():
 *   - melee/shield weapons carry their per-name ATTACH entry (blade -> thumb),
 *   - guns with a resolved voxel-arsenal equip model share GUN_ATTACH
 *     (barrel(+Z) -> fingers, top(+Y) -> thumb),
 *   - guns WITHOUT an equip model leave attach unset so the Engine falls back
 *     to PLAYER_GUN_ATTACH (toon-shooter GLBs, barrel along -X).
 *  The euler values themselves are the ground truth from
 *  scripts/src/audit-weapon-pose.mjs (hand bone +Y = fingers/forward,
 *  +X = thumb/up in every hold clip) — see that script before "fixing" them. */
describe("weapon hand-attach selection", () => {
  const melee = ARSENAL.filter((w) => w.melee);
  // Bow is ranged but hand-held like a melee prop — it keeps its own ATTACH
  // entry instead of the shared gun grip, so it is checked with the melee set.
  const modeledGuns = ARSENAL.filter((w) => !w.melee && w.model && w.name !== "Bow");
  const fallbackGuns = ARSENAL.filter((w) => !w.melee && !w.model);

  it("covers all three classes", () => {
    expect(melee.length).toBeGreaterThan(0);
    expect(modeledGuns.length).toBeGreaterThan(0);
    expect(fallbackGuns.length).toBeGreaterThan(0);
  });

  it("every melee weapon has an attach with a grip anchor", () => {
    for (const w of melee) {
      expect(w.attach, w.name).toBeDefined();
      expect(w.attach?.grip, w.name).toBeGreaterThanOrEqual(0);
      expect(w.attach?.grip, w.name).toBeLessThanOrEqual(1);
      expect(w.attach?.fitWorldSize, w.name).toBeGreaterThan(0);
    }
  });

  it("non-shield melee blades map +Y -> bone +X (thumb): euler (0,0,-90deg)", () => {
    const shields = new Set(["Shield", "Round Shield"]);
    const bow = ARSENAL.find((w) => w.name === "Bow");
    if (bow) expect(bow.attach?.euler).toEqual({ x: 0, y: 0, z: -Math.PI / 2 });
    for (const w of melee.filter((m) => !shields.has(m.name))) {
      expect(w.attach?.euler, w.name).toEqual({ x: 0, y: 0, z: -Math.PI / 2 });
    }
  });

  it("modeled guns share the arsenal grip: euler (-90deg,0,-90deg)", () => {
    for (const w of modeledGuns) {
      expect(w.attach?.euler, w.name).toEqual({ x: -Math.PI / 2, y: 0, z: -Math.PI / 2 });
      // Arsenal gun origins already sit at the grip — no grip override.
      expect(w.attach?.grip, w.name).toBeUndefined();
    }
  });

  it("model-less guns leave attach unset for the Engine toon fallback", () => {
    for (const w of fallbackGuns) {
      expect(w.attach, w.name).toBeUndefined();
    }
  });
});
