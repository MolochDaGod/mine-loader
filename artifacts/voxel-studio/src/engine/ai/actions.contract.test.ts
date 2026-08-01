// Contract test: every world-builder op the shared system prompt ADVERTISES
// must actually be applied by the client — either by the bounded engine
// interpreter (applyAiActions) or by the client-resolved layer in AiAlly.tsx
// (quest / savefx / effect-preset expansion).
//
// The prompt in @workspace/ai-prompts is the single source of truth for what
// the AI is told it can emit. If someone adds a new op there without teaching
// the interpreter, the model will confidently claim "done!" while the action
// is silently skipped. This test extracts the exact example objects from the
// prompt text and applies each one against a stubbed engine, failing loudly
// on any drift. The server-side half of the contract is locked by
// artifacts/api-server/src/routes/ai/promptOpContract.test.ts.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { extractOpExamples, WORLD_BUILDER_SYSTEM } from "@workspace/ai-prompts";
import { applyAiActions, type AiAction, type AiDeps } from "./actions";
import { resolveClientActions } from "../../ai/clientOps";

// Ops the engine interpreter deliberately does NOT handle: they mutate
// React-owned state, so the client-resolved layer (src/ai/clientOps.ts,
// wired up by AiAlly.tsx) resolves them before forwarding the rest to the
// engine (see the client-resolved ops note in those files).
const CLIENT_RESOLVED = new Set(["quest", "savefx"]);

const AI_ALLY_SOURCE = readFileSync(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../components/AiAlly.tsx",
  ),
  "utf8",
);

/** Fresh permissive engine stubs; every subsystem call succeeds. */
function makeDeps(): { deps: AiDeps; calls: string[] } {
  const calls: string[] = [];
  const log =
    <T,>(name: string, ret: T) =>
    (..._args: unknown[]): T => {
      calls.push(name);
      return ret;
    };
  const deps = {
    world: {
      setColor: log("world.setColor", undefined),
      recolor: log("world.recolor", undefined),
      clear: log("world.clear", undefined),
      flush: () => {},
    },
    generators: { run: log("generators.run", true) },
    effects: { spawn: log("effects.spawn", true) },
    spells: { has: log("spells.has", true) },
    combat: { spawnTarget: log("combat.spawnTarget", undefined) },
    creatures: {
      spawn: log("creatures.spawn", {}),
      spawnMany: log("creatures.spawnMany", 1),
    },
    npcs: { spawn: log("npcs.spawn", {}) },
    camera: {
      addKeyframeLookAt: log("camera.addKeyframeLookAt", undefined),
      clearKeyframes: log("camera.clearKeyframes", undefined),
      playCinematic: log("camera.playCinematic", undefined),
    },
    defaultColor: "#8bc34a",
    applyDirective: log("applyDirective", undefined),
  } as unknown as AiDeps;
  return { deps, calls };
}

describe("every op advertised in WORLD_BUILDER_SYSTEM is actually applied", () => {
  const examples = extractOpExamples(WORLD_BUILDER_SYSTEM);

  it("extracts the advertised op vocabulary from the prompt", () => {
    expect(new Set(examples.map((e) => e.op)).size).toBeGreaterThanOrEqual(20);
  });

  for (const { op, example } of examples) {
    const key = op.toLowerCase();
    if (CLIENT_RESOLVED.has(key)) {
      it(`"${op}" is resolved client-side by resolveClientActions`, () => {
        // The client-resolved layer intercepts these before the engine
        // interpreter; if its handling disappears, this op would be
        // silently dropped. Apply the prompt's own example behaviorally.
        const { forward, applied } = resolveClientActions(
          [example as Record<string, unknown>],
          {
            onQuest: () => true,
            onSaveEffectPreset: () => {},
          },
        );
        expect(applied, `client layer skipped advertised op "${op}"`).toBe(1);
        expect(forward, "client-resolved op leaked to the engine").toHaveLength(
          0,
        );
      });
      continue;
    }

    it(`"${op}" example is applied by the engine interpreter`, () => {
      const { deps, calls } = makeDeps();
      const applied = applyAiActions([example as AiAction], deps);
      expect(applied, `interpreter skipped advertised op "${op}"`).toBe(1);
      expect(calls.length).toBeGreaterThan(0);
    });
  }

  it('the "effect" preset variant is expanded client-side before the engine', () => {
    // The prompt advertises {"op":"effect","preset":"name"}; the engine only
    // knows raw effect params, so the client layer must expand the preset
    // reference into concrete parameters.
    expect(
      examples.some((e) => e.op === "effect" && "preset" in e.example),
    ).toBe(true);
    const { forward } = resolveClientActions(
      [{ op: "effect", x: 0, y: 0, z: 0, preset: "sparkle" }],
      {
        effectPresets: [
          {
            id: "p1",
            name: "Sparkle",
            updatedAt: 0,
            effect: "burst",
            color: "#ffee88",
            scale: 1,
            count: 10,
            text: "",
            crit: false,
          },
        ],
      },
    );
    expect(forward).toHaveLength(1);
    const expanded = forward[0] as Record<string, unknown>;
    expect(expanded.effect).toBe("burst");
    expect(expanded.color).toBe("#ffee88");
  });

  it("AiAlly wires the client-resolved layer", () => {
    // Guard the integration point: if AiAlly stops routing actions through
    // resolveClientActions, the client-resolved ops silently die.
    expect(AI_ALLY_SOURCE).toContain("resolveClientActions(");
  });

  it("an op advertised nowhere is skipped (guard that applied-count is honest)", () => {
    const { deps } = makeDeps();
    expect(applyAiActions([{ op: "notARealOp" } as AiAction], deps)).toBe(0);
  });
});
