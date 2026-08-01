import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { CombatSystem, type WeaponDef } from "./CombatSystem";
import type { EffectsSystem, EffectOptions } from "../effects/EffectsSystem";
import type { Hittable } from "../creatures/CreatureSystem";
import { basicInstance, type DamageInstance, type DamageOutcome } from "./stats";

// ---------------------------------------------------------------------------
// Skill-bar impact resolution — headless. Locks the weapon-deployed skill
// damage contract: full damage to every hittable inside the AoE radius,
// dedupe by entity `owner` (body + limb proxies = ONE hit), instanced flock
// meshes skipped, and the damage amount comes from the CALLER's cast-time
// snapshot (CombatSystem must not re-read the live weapon at landing time).
// ---------------------------------------------------------------------------

function fakeEffects(): EffectsSystem {
  return {
    spawn(_name: string, _opts: EffectOptions): boolean {
      return true;
    },
  } as unknown as EffectsSystem;
}

/** A minimal hittable at a world position that records the damage it takes. */
function makeHittable(
  x: number,
  y: number,
  z: number,
  opts?: { owner?: unknown; hp?: number; instanced?: boolean },
): { h: Hittable; taken: DamageInstance[] } {
  const taken: DamageInstance[] = [];
  let hp = opts?.hp ?? 100;
  const object = opts?.instanced
    ? new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1)
    : new THREE.Object3D();
  object.position.set(x, y, z);
  object.updateMatrixWorld(true);
  const h: Hittable = {
    object,
    owner: opts?.owner,
    onHit(_point, _instanceId, damage): DamageOutcome | null {
      taken.push(damage);
      hp = Math.max(0, hp - damage.amount);
      return {
        raw: damage.amount,
        blocked: 0,
        absorbed: 0,
        final: damage.amount,
        crit: damage.crit,
        type: damage.type,
        lethal: hp <= 0,
        remaining: hp,
      } satisfies DamageOutcome;
    },
  };
  return { h, taken };
}

const HEAVY: WeaponDef = {
  name: "Test Cannon",
  cooldownMs: 100,
  range: 100,
  damage: 40,
  tracerColor: 0xffffff,
  muzzleColor: 0xffffff,
  impactColor: 0xffffff,
} as unknown as WeaponDef;

function makeCombat(): CombatSystem {
  return new CombatSystem(new THREE.Scene(), fakeEffects(), HEAVY);
}

describe("CombatSystem.skillImpact", () => {
  it("deals full damage to every hittable inside the radius and skips those outside", () => {
    const combat = makeCombat();
    const near = makeHittable(1, 0, 0);
    const alsoNear = makeHittable(0, 0, 2.5);
    const far = makeHittable(10, 0, 0);
    const res = combat.skillImpact(
      new THREE.Vector3(0, 0, 0),
      { damage: 20, aoe: 3 },
      [near.h, alsoNear.h, far.h],
    );
    expect(res.hit).toBe(true);
    expect(near.taken).toHaveLength(1);
    expect(alsoNear.taken).toHaveLength(1);
    expect(far.taken).toHaveLength(0);
    // Both in-radius entities take FULL damage (area resolve, not half-splash).
    expect(near.taken[0].amount).toBe(alsoNear.taken[0].amount);
  });

  it("uses the caller's cast-time damage — no live-weapon dependency at landing", () => {
    const combat = makeCombat();
    const a = makeHittable(0, 0, 0);
    combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 20, aoe: 3 }, [a.h]);
    // HEAVY.damage = 40; if skillImpact re-read the weapon this would be 40+.
    expect(a.taken[0].amount).toBe(20);
  });

  it("dedupes by owner: body + limb proxies of one creature take ONE hit", () => {
    const combat = makeCombat();
    const owner = {};
    const body = makeHittable(0.5, 0, 0, { owner });
    const limb = makeHittable(0.5, 1, 0, { owner });
    combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 15, aoe: 4 }, [body.h, limb.h]);
    expect(body.taken.length + limb.taken.length).toBe(1);
  });

  it("skips instanced flock meshes", () => {
    const combat = makeCombat();
    const flock = makeHittable(0, 0, 0, { instanced: true });
    const res = combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 30, aoe: 5 }, [flock.h]);
    expect(flock.taken).toHaveLength(0);
    expect(res.hit).toBe(false);
  });

  it("single-point casts (aoe 0) still connect via the small direct radius", () => {
    const combat = makeCombat();
    const onPoint = makeHittable(0.5, 0, 0);
    const nearby = makeHittable(3, 0, 0);
    combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 18, aoe: 0 }, [onPoint.h, nearby.h]);
    expect(onPoint.taken).toHaveLength(1);
    expect(nearby.taken).toHaveLength(0);
  });

  it("reports killed and is a no-op for zero-damage (utility) casts", () => {
    const combat = makeCombat();
    const weak = makeHittable(0, 0, 0, { hp: 5 });
    const res = combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 25, aoe: 2 }, [weak.h]);
    expect(res.killed).toBe(true);

    const untouched = makeHittable(0, 0, 0);
    const res2 = combat.skillImpact(new THREE.Vector3(0, 0, 0), { damage: 0, aoe: 3 }, [untouched.h]);
    expect(res2.hit).toBe(false);
    expect(untouched.taken).toHaveLength(0);
  });

  it("carries the damage type and source through to the instance", () => {
    const combat = makeCombat();
    const a = makeHittable(0, 0, 0);
    combat.skillImpact(
      new THREE.Vector3(0, 0, 0),
      { damage: 12, aoe: 2, type: "fire", source: "fireball" },
      [a.h],
    );
    expect(a.taken[0].type).toBe("fire");
    expect(a.taken[0].source).toBe("fireball");
    // Sanity: matches the shape basicInstance produces.
    expect(a.taken[0].area).toBe(basicInstance(12).area);
  });
});
