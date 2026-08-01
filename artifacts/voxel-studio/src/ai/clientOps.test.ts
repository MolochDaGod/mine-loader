// ---------------------------------------------------------------------------
// The client-resolved AI ops (quest / savefx / effect-preset expansion) run in
// the browser for BOTH the server path and the Puter backup path. These tests
// feed hostile payloads straight into the resolver and assert that everything
// reaching the quest handler and the preset store is clamped — even if a
// payload somehow skipped the shared sanitizer entirely.
// ---------------------------------------------------------------------------

import { describe, expect, it, vi } from "vitest";
import { resolveClientActions, type AiQuestRequest } from "./clientOps";
import {
  FX_SCALE_MAX,
  FX_COUNT_MAX,
  FX_TEXT_MAX,
  type EffectConfig,
  type EffectPreset,
} from "../effects/presets";

const GIANT = "x".repeat(100_000);

describe("resolveClientActions — quest ops", () => {
  it("clamps every quest field from a hostile payload", () => {
    const seen: AiQuestRequest[] = [];
    const { forward, applied } = resolveClientActions(
      [
        {
          op: "quest",
          title: GIANT,
          note: GIANT,
          goal: GIANT,
          kind: GIANT,
          count: Number.MAX_SAFE_INTEGER,
          xp: Infinity,
        },
      ],
      { onQuest: (q) => (seen.push(q), true) },
    );
    expect(applied).toBe(1);
    expect(forward).toHaveLength(0); // never reaches the engine
    const q = seen[0];
    expect(q.title.length).toBeLessThanOrEqual(60);
    expect(q.summary.length).toBeLessThanOrEqual(200);
    expect(q.goal).toBe("kill"); // unknown goal falls back
    expect(q.target.length).toBeLessThanOrEqual(32);
    expect(q.count).toBeLessThanOrEqual(50);
    expect(q.count).toBeGreaterThanOrEqual(1);
    expect(q.xp).toBe(50); // Infinity → default
  });

  it("clamps negative and non-numeric quest numbers", () => {
    const seen: AiQuestRequest[] = [];
    resolveClientActions(
      [{ op: "mission", count: -99, xp: -1 }],
      { onQuest: (q) => (seen.push(q), true) },
    );
    expect(seen[0].count).toBe(1);
    expect(seen[0].xp).toBe(5);
  });

  it("drops quest ops silently when no handler is wired", () => {
    const { forward, applied } = resolveClientActions(
      [{ op: "quest", title: "x" }],
      {},
    );
    expect(forward).toHaveLength(0);
    expect(applied).toBe(0);
  });
});

describe("resolveClientActions — savefx ops", () => {
  it("bounds every preset field through coerceConfig", () => {
    const saved: { name: string; config: EffectConfig }[] = [];
    const { forward, applied } = resolveClientActions(
      [
        {
          op: "savefx",
          name: "Evil Preset",
          effect: "rm -rf /", // unknown kind
          color: "javascript:alert(1)",
          scale: 1e9,
          count: 1e9,
          text: GIANT,
          crit: "yes-definitely",
        },
      ],
      { onSaveEffectPreset: (name, config) => saved.push({ name, config }) },
    );
    expect(applied).toBe(1);
    expect(forward).toHaveLength(0);
    const { config } = saved[0];
    expect(config.effect).toBe("impact"); // unknown kind → default
    expect(config.color).toMatch(/^#[0-9a-f]{6}$/); // bad color → default hex
    expect(config.scale).toBeLessThanOrEqual(FX_SCALE_MAX);
    expect(config.count).toBeLessThanOrEqual(FX_COUNT_MAX);
    expect(config.text.length).toBeLessThanOrEqual(FX_TEXT_MAX);
    expect(config.crit).toBe(false); // non-boolean junk → false
  });

  it("ignores savefx with no usable name", () => {
    const save = vi.fn();
    const { applied } = resolveClientActions(
      [
        { op: "savefx" },
        { op: "savefx", name: "   " },
        { op: "saveeffect", name: 42 },
      ],
      { onSaveEffectPreset: save },
    );
    expect(save).not.toHaveBeenCalled();
    expect(applied).toBe(0);
  });
});

describe("resolveClientActions — effect preset expansion", () => {
  const preset: EffectPreset = {
    id: "p1",
    name: "Blood Splatter",
    updatedAt: 0,
    effect: "burst",
    color: "#9b1212",
    scale: 1.2,
    count: 34,
    text: "",
    crit: false,
  };

  it("expands a referenced preset with its bounded parameters", () => {
    const { forward } = resolveClientActions(
      [{ op: "effect", x: 1, y: 2, z: 3, preset: "blood splatter" }],
      { effectPresets: [preset] },
    );
    expect(forward).toHaveLength(1);
    const f = forward[0] as Record<string, unknown>;
    expect(f.effect).toBe("burst");
    expect(f.color).toBe("#9b1212");
    expect(f.scale).toBe(1.2);
    expect(f.count).toBe(34);
  });

  it("passes through an effect op whose preset name is unknown", () => {
    const { forward } = resolveClientActions(
      [{ op: "effect", preset: GIANT, effect: "hit" }],
      { effectPresets: [preset] },
    );
    expect(forward).toHaveLength(1);
    expect((forward[0] as Record<string, unknown>).effect).toBe("hit");
  });

  it("forwards all other ops untouched for the engine interpreter", () => {
    const acts = [
      { op: "set", x: 1, y: 2, z: 3, color: "#fff000" },
      { op: "clear" },
    ];
    const { forward, applied } = resolveClientActions(acts, {});
    expect(forward).toEqual(acts);
    expect(applied).toBe(0);
  });
});
