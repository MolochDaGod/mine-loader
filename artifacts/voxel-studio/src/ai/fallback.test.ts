// ---------------------------------------------------------------------------
// The Puter browser backup bypasses the server entirely — the model's raw JSON
// is parsed in the browser. These tests feed oversized/hostile payloads (giant
// strings, huge arrays, unknown fields, non-finite numbers, unknown ops)
// through the fallback parsing path and assert that everything reaching the
// consumers (applyAiActions / applyGameUiOps / DirectorPanel / NpcChat) is
// clamped exactly like the server path — the shared sanitizers in
// @workspace/ai-prompts are the single implementation both paths run.
// ---------------------------------------------------------------------------

import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  MAX_WORLD_ACTIONS,
  MAX_GAME_UI_OPS,
  MAX_DIRECTOR_DIRECTIVES,
  MAX_DIRECTOR_MESSAGE,
  ACTION_STR_MAX,
  GAME_UI_STR_MAX,
} from "@workspace/ai-prompts";

// Mock the raw Puter transport — the only thing between the model's JSON and
// the fallback parsing under test.
vi.mock("./puter", () => ({
  puterChatJson: vi.fn(),
}));

import { puterChatJson } from "./puter";
import {
  puterWorldBuilder,
  puterGameArchitect,
  puterDirector,
  puterNpcChat,
} from "./fallback";

const mockJson = vi.mocked(puterChatJson);

const GIANT = "x".repeat(100_000);

function feed(payload: unknown) {
  mockJson.mockResolvedValueOnce(payload as Record<string, unknown>);
}

beforeEach(() => {
  mockJson.mockReset();
});

const WORLD_INPUT = { prompt: "build", mode: "builder" };

describe("puterWorldBuilder (backup world-builder path)", () => {
  it("caps a huge hostile action list at MAX_WORLD_ACTIONS", async () => {
    feed({
      message: "ok",
      actions: Array.from({ length: 5000 }, (_, i) => ({
        op: "set",
        x: i,
        y: 0,
        z: 0,
        color: "#ff0000",
      })),
    });
    const res = await puterWorldBuilder(WORLD_INPUT);
    expect(res.actions).toHaveLength(MAX_WORLD_ACTIONS);
  });

  it("clamps giant strings on every known free-text field", async () => {
    feed({
      message: GIANT,
      actions: [
        {
          op: GIANT,
          color: GIANT,
          note: GIANT,
          title: GIANT,
          kind: GIANT,
          preset: GIANT,
          name: GIANT,
        },
      ],
    });
    const res = await puterWorldBuilder(WORLD_INPUT);
    expect(res.message.length).toBeLessThanOrEqual(1200);
    const a = res.actions[0];
    expect((a.op as string).length).toBeLessThanOrEqual(32);
    for (const [field, max] of Object.entries(ACTION_STR_MAX)) {
      const v = a[field];
      if (typeof v === "string") expect(v.length).toBeLessThanOrEqual(max);
    }
    expect((a.note as string).length).toBeLessThanOrEqual(ACTION_STR_MAX.note);
    expect((a.title as string).length).toBeLessThanOrEqual(ACTION_STR_MAX.title);
  });

  it("drops unknown fields and non-finite numbers", async () => {
    feed({
      message: "ok",
      actions: [
        {
          op: "fill",
          x: NaN,
          y: Infinity,
          z: -Infinity,
          x2: 5,
          __proto__pollute: true,
          evilCallback: "javascript:alert(1)",
          nested: { deep: { attack: GIANT } },
          count: "not-a-number",
        },
      ],
    });
    const res = await puterWorldBuilder(WORLD_INPUT);
    const a = res.actions[0];
    expect(a).toEqual({ op: "fill", x2: 5 });
    expect(a).not.toHaveProperty("evilCallback");
    expect(a).not.toHaveProperty("nested");
    expect(a).not.toHaveProperty("x");
    expect(a).not.toHaveProperty("count");
  });

  it("drops actions without a usable string op and non-object entries", async () => {
    feed({
      message: "ok",
      actions: [null, 42, "set", [], { x: 1 }, { op: 7 }, { op: "set", x: 1 }],
    });
    const res = await puterWorldBuilder(WORLD_INPUT);
    expect(res.actions).toEqual([{ op: "set", x: 1 }]);
  });

  it("returns no actions when the payload has none or a non-array", async () => {
    feed({ message: "hi", actions: { op: "clear" } });
    expect((await puterWorldBuilder(WORLD_INPUT)).actions).toEqual([]);
    feed({});
    const res = await puterWorldBuilder(WORLD_INPUT);
    expect(res.actions).toEqual([]);
    expect(res.message).toBe("Done.");
  });
});

const UI_INPUT = { prompt: "make a hud" };

describe("puterGameArchitect (backup game-UI path)", () => {
  it("caps a huge hostile op list at MAX_GAME_UI_OPS", async () => {
    feed({
      message: "ok",
      ops: Array.from({ length: 2000 }, () => ({ op: "reset" })),
    });
    const res = await puterGameArchitect(UI_INPUT);
    expect(res.ops).toHaveLength(MAX_GAME_UI_OPS);
  });

  it("clamps every free-text field, stats, options and buttons", async () => {
    feed({
      message: GIANT,
      ops: [
        {
          op: GIANT,
          id: GIANT,
          name: GIANT,
          description: GIANT,
          icon: GIANT,
          color: GIANT,
          qty: Infinity,
          value: NaN,
          maxStack: 7,
          stats: Object.fromEntries(
            Array.from({ length: 100 }, (_, i) => [
              `stat_${i}`,
              i === 0 ? NaN : i,
            ]),
          ),
          options: Array.from({ length: 200 }, () => GIANT),
          buttons: Array.from({ length: 100 }, (_, i) => ({
            id: GIANT,
            label: GIANT,
            extra: i,
          })),
          unknownField: GIANT,
        },
      ],
    });
    const res = await puterGameArchitect(UI_INPUT);
    expect(res.message.length).toBeLessThanOrEqual(1200);
    const o = res.ops[0];
    expect((o.op as string).length).toBeLessThanOrEqual(32);
    for (const [field, max] of Object.entries(GAME_UI_STR_MAX)) {
      const v = o[field];
      if (typeof v === "string") expect(v.length).toBeLessThanOrEqual(max);
    }
    expect(o).not.toHaveProperty("unknownField");
    expect(o).not.toHaveProperty("qty"); // Infinity dropped
    expect(o).not.toHaveProperty("value"); // NaN dropped
    expect(o.maxStack).toBe(7);
    const stats = o.stats as Record<string, number>;
    expect(Object.keys(stats).length).toBeLessThanOrEqual(16);
    expect(Object.values(stats).every((v) => Number.isFinite(v))).toBe(true);
    const options = o.options as string[];
    expect(options.length).toBeLessThanOrEqual(16);
    expect(options.every((s) => s.length <= 48)).toBe(true);
    const buttons = o.buttons as { id: string; label: string }[];
    expect(buttons.length).toBeLessThanOrEqual(12);
    for (const b of buttons) {
      expect(Object.keys(b).sort()).toEqual(["id", "label"]);
      expect(b.id.length).toBeLessThanOrEqual(48);
      expect(b.label.length).toBeLessThanOrEqual(64);
    }
  });

  it("drops ops with no usable op field", async () => {
    feed({ message: "ok", ops: [null, "reset", { id: "x" }, { op: "reset" }] });
    const res = await puterGameArchitect(UI_INPUT);
    expect(res.ops).toEqual([{ op: "reset" }]);
  });
});

const DIRECTOR_INPUT = { escalation: 1, enemies: 0, minutes: 5 };

describe("puterDirector (backup director path)", () => {
  it("drops unknown ops, keeps only the closed vocabulary, caps the list", async () => {
    feed({
      message: GIANT,
      directives: [
        { op: "raid", strength: 2, faction: "monster" },
        { op: "deleteWorld" },
        { op: "RAID", strength: NaN, faction: "player" },
        { op: "calm", count: Infinity },
        ...Array.from({ length: 50 }, () => ({ op: "escalate" })),
      ],
    });
    const res = await puterDirector(DIRECTOR_INPUT);
    expect(res.message.length).toBeLessThanOrEqual(MAX_DIRECTOR_MESSAGE);
    expect(res.directives.length).toBeLessThanOrEqual(MAX_DIRECTOR_DIRECTIVES);
    expect(res.directives[0]).toEqual({
      op: "raid",
      strength: 2,
      faction: "monster",
    });
    // Uppercase op normalised, NaN strength and bad faction dropped.
    expect(res.directives[1]).toEqual({ op: "raid" });
    // Infinity count dropped.
    expect(res.directives[2]).toEqual({ op: "calm" });
    for (const d of res.directives) {
      expect(["raid", "merchant", "reinforce", "escalate", "calm"]).toContain(
        d.op,
      );
    }
  });
});

describe("puterNpcChat (backup NPC path)", () => {
  const NPC_INPUT = {
    prompt: "hello",
    npc: {
      name: "Bram",
      role: "smith",
      personality: "gruff",
      allowedIntents: ["give_quest", "hack_the_game"],
    },
  };

  it("clamps a giant reply and rejects intents outside the safe+allowed set", async () => {
    feed({ message: GIANT, intent: "hack_the_game" });
    const res = await puterNpcChat(NPC_INPUT);
    expect(res.message.length).toBeLessThanOrEqual(700);
    expect(res.intent).toBeNull();
  });

  it("keeps a safe intent this NPC is allowed to use", async () => {
    feed({ message: "Take this task.", intent: "GIVE_QUEST" });
    const res = await puterNpcChat(NPC_INPUT);
    expect(res.intent).toBe("give_quest");
  });

  it("rejects safe intents the NPC was not configured for", async () => {
    feed({ message: "Farewell.", intent: "farewell" });
    const res = await puterNpcChat(NPC_INPUT);
    expect(res.intent).toBeNull();
  });
});
