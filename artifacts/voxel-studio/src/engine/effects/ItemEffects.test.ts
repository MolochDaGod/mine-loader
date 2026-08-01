import { describe, it, expect } from "vitest";
import type { EffectTrigger } from "@workspace/items";
import { ItemEffects, MAX_TRIGGERS_PER_EVENT } from "./ItemEffects";
import type { EffectOptions, EffectsSystem } from "./EffectsSystem";

// ---------------------------------------------------------------------------
// ItemEffects — the bounded trigger processor. Headless: it only maps declared
// EffectTriggers onto EffectsSystem.spawn() calls, so we drive it with a tiny
// recording fake EffectsSystem and assert on the spawn calls it makes.
// ---------------------------------------------------------------------------

interface Spawn {
  name: string;
  opts: EffectOptions;
}

/** A recording EffectsSystem stub. `known` lists effect names that "exist"
 *  (spawn returns true); anything else returns false, mirroring the real
 *  registry's behaviour for an unknown effect name. */
function fakeEffects(known: string[]): { sys: EffectsSystem; calls: Spawn[] } {
  const calls: Spawn[] = [];
  const set = new Set(known.map((n) => n.toLowerCase()));
  const sys = {
    spawn(name: string, opts: EffectOptions): boolean {
      calls.push({ name, opts });
      return set.has(name.toLowerCase());
    },
  } as unknown as EffectsSystem;
  return { sys, calls };
}

describe("ItemEffects.fire", () => {
  it("spawns only the triggers whose event matches", () => {
    const { sys, calls } = fakeEffects(["muzzle", "tracer", "impact"]);
    const fx = new ItemEffects(sys);
    const triggers: EffectTrigger[] = [
      { event: "onFire", effect: "muzzle" },
      { event: "onShot", effect: "tracer" },
      { event: "onImpact", effect: "impact" },
    ];

    const n = fx.fire(triggers, "onFire", {});
    expect(n).toBe(1);
    expect(calls.map((c) => c.name)).toEqual(["muzzle"]);
  });

  it("returns 0 for undefined triggers or no match", () => {
    const { sys, calls } = fakeEffects(["muzzle"]);
    const fx = new ItemEffects(sys);
    expect(fx.fire(undefined, "onFire", {})).toBe(0);
    expect(fx.fire([{ event: "onShot", effect: "tracer" }], "onFire", {})).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("lets a trigger's color/scale/count override the context fallback", () => {
    const { sys, calls } = fakeEffects(["impact"]);
    const fx = new ItemEffects(sys);
    fx.fire([{ event: "onImpact", effect: "impact", color: 0x112233, count: 9 }], "onImpact", {
      color: 0xffffff,
      scale: 2,
      count: 1,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].opts.color).toBe(0x112233); // trigger wins
    expect(calls[0].opts.count).toBe(9); // trigger wins
    expect(calls[0].opts.scale).toBe(2); // falls back to ctx (trigger omits)
  });

  it("forwards positional + text/crit context to the spawn", () => {
    const { sys, calls } = fakeEffects(["popup"]);
    const fx = new ItemEffects(sys);
    fx.fire([{ event: "onHit", effect: "popup" }], "onHit", {
      text: "42",
      crit: true,
    });
    expect(calls[0].opts.text).toBe("42");
    expect(calls[0].opts.crit).toBe(true);
  });

  it("counts only effects that actually spawned (unknown names are no-ops)", () => {
    const { sys, calls } = fakeEffects(["muzzle"]); // "ghost" is unknown
    const fx = new ItemEffects(sys);
    const n = fx.fire(
      [
        { event: "onFire", effect: "muzzle" },
        { event: "onFire", effect: "ghost" },
      ],
      "onFire",
      {},
    );
    expect(n).toBe(1); // muzzle spawned, ghost did not
    expect(calls).toHaveLength(2); // but both were attempted
  });

  it("never processes more than MAX_TRIGGERS_PER_EVENT in one call", () => {
    const { sys, calls } = fakeEffects(["impact"]);
    const fx = new ItemEffects(sys);
    const many: EffectTrigger[] = Array.from({ length: MAX_TRIGGERS_PER_EVENT + 5 }, () => ({
      event: "onImpact" as const,
      effect: "impact",
    }));
    fx.fire(many, "onImpact", {});
    expect(calls.length).toBe(MAX_TRIGGERS_PER_EVENT);
  });
});
