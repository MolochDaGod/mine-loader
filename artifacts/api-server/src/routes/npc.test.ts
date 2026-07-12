import { describe, it, expect, beforeEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { CHARACTERS } from "@workspace/asset-catalog";

// Mock the AI integration so tests never hit the real Anthropic API. The route
// imports `anthropic` from this package and calls `anthropic.messages.create`.
const createMock = vi.fn();
vi.mock("@workspace/integrations-anthropic-ai", () => ({
  anthropic: {
    messages: {
      create: (...args: unknown[]) => createMock(...args),
    },
  },
}));

// Import after the mock is registered so the route picks up the mocked client.
const { default: npcRouter } = await import("./npc");

/**
 * Build a minimal app around the npc router. `trust proxy` lets each test set
 * its own client IP via X-Forwarded-For so the in-memory rate limiter (keyed by
 * IP) stays isolated between tests. A stub `req.log` stands in for pino-http.
 */
function makeApp(): Express {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "3mb" }));
  app.use((req, _res, next) => {
    (req as unknown as { log: { error: () => void } }).log = { error: () => {} };
    next();
  });
  app.use("/api", npcRouter);
  return app;
}

let app: Express;
let ipCounter = 0;

/** A fresh, unique client IP per call so rate-limit buckets don't bleed. */
function freshIp(): string {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function post(body: string | object, ip = freshIp()) {
  return request(app).post("/api/npc/chat").set("X-Forwarded-For", ip).send(body);
}

const validBody = {
  npcId: "blacksmith",
  messages: [{ role: "user", content: "Hello there!" }],
};

beforeEach(() => {
  app = makeApp();
  createMock.mockReset();
  createMock.mockResolvedValue({
    content: [{ type: "text", text: "Hmph. What do you want, traveler?" }],
  });
});

describe("POST /api/npc/chat", () => {
  it("returns a reply for a valid request", async () => {
    const res = await post(validBody);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reply: "Hmph. What do you want, traveler?" });
    expect(createMock).toHaveBeenCalledOnce();
  });

  it("rejects a payload that fails schema validation", async () => {
    const res = await post({ npcId: "blacksmith", messages: "not-an-array" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid request body");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects an empty message (min length) via the schema", async () => {
    const res = await post({
      npcId: "blacksmith",
      messages: [{ role: "user", content: "" }],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid request body");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("handles an unknown npcId", async () => {
    const res = await post({ ...validBody, npcId: "wizard-of-oz" });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Unknown npcId");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects too many messages", async () => {
    const messages = Array.from({ length: 31 }, () => ({
      role: "user" as const,
      content: "hi",
    }));
    const res = await post({ npcId: "blacksmith", messages });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Too many messages");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized single message", async () => {
    const res = await post({
      npcId: "blacksmith",
      messages: [{ role: "user", content: "x".repeat(1001) }],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Message too long");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized total conversation", async () => {
    // Each message is under the per-message cap (1000) but together they exceed
    // the 8000-char total cap.
    const messages = Array.from({ length: 10 }, () => ({
      role: "user" as const,
      content: "y".repeat(900),
    }));
    const res = await post({ npcId: "blacksmith", messages });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Conversation too long");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns 500 when the AI call fails", async () => {
    createMock.mockRejectedValueOnce(new Error("upstream boom"));
    const res = await post(validBody);
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Failed to get NPC reply");
  });

  it("throttles repeated requests from the same IP", async () => {
    const ip = freshIp();
    // The limiter allows 20 requests per IP per fixed window; the 21st is 429.
    let throttled = false;
    let lastStatus = 0;
    for (let i = 0; i < 25; i += 1) {
      const res = await post(validBody, ip);
      lastStatus = res.status;
      if (res.status === 429) {
        throttled = true;
        expect(res.body.error).toContain("Too many requests");
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(throttled).toBe(true);
    expect(lastStatus).toBe(429);
  });

  it("accepts a world-roster persona even with an unknown npcId", async () => {
    const res = await post({
      npcId: "vill_custom123",
      messages: [{ role: "user", content: "Hello!" }],
      persona: {
        name: "Bram the Beekeeper",
        role: "Beekeeper",
        personality: "You are Bram, a calm beekeeper who hums while he talks.",
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.reply).toBeTruthy();
    // the persona should drive the system prompt sent to the model
    const call = createMock.mock.calls[0][0] as { system: string };
    expect(call.system).toContain("Bram the Beekeeper");
    expect(call.system).not.toContain("Quests you can offer");
  });

  it("rejects a persona that fails schema validation", async () => {
    const res = await post({
      npcId: "vill_custom123",
      messages: [{ role: "user", content: "Hello!" }],
      persona: { name: "", role: "Beekeeper", personality: "You are Bram." },
    });
    expect(res.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });
});

function postVillager(body: string | object, ip = freshIp()) {
  return request(app)
    .post("/api/npc/villager")
    .set("X-Forwarded-For", ip)
    .send(body);
}

const generatedVillager = {
  name: "Bram the Beekeeper",
  role: "Beekeeper",
  personality: "You are Bram, a calm beekeeper who hums while he talks.",
  greeting: "Ah, mind the bees, friend.",
  emoji: "🐝",
  model: "villager2",
  homeVillage: 1,
};

describe("POST /api/npc/villager", () => {
  it("returns a clamped villager persona for a valid request", async () => {
    createMock.mockResolvedValueOnce({
      content: [{ type: "text", text: JSON.stringify(generatedVillager) }],
    });
    const res = await postVillager({
      description: "a gentle beekeeper",
      villageCount: 4,
    });
    expect(res.status).toBe(200);
    expect(res.body.villager).toEqual(generatedVillager);
  });

  it("rejects a missing description via the schema", async () => {
    const res = await postVillager({});
    expect(res.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("clamps a hostile model reply (bad model id, out-of-range village, long strings)", async () => {
    createMock.mockResolvedValueOnce({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ...generatedVillager,
            model: "../../etc/passwd",
            homeVillage: 9999,
            personality: "p".repeat(5000),
          }),
        },
      ],
    });
    const res = await postVillager({ description: "x", villageCount: 3 });
    expect(res.status).toBe(200);
    const validModels = [
      "villager0",
      "villager1",
      "villager2",
      "villager3",
      "villager4",
      "villager5",
      ...CHARACTERS.filter((d) => d.dir.startsWith("tvs/")).map((d) => d.key),
    ];
    expect(validModels).toContain(res.body.villager.model);
    expect(res.body.villager.model).not.toBe("../../etc/passwd");
    expect(res.body.villager.homeVillage).toBeLessThanOrEqual(2);
    expect(res.body.villager.personality.length).toBeLessThanOrEqual(500);
  });

  it("tolerates markdown fences around the JSON", async () => {
    createMock.mockResolvedValueOnce({
      content: [
        {
          type: "text",
          text: "```json\n" + JSON.stringify(generatedVillager) + "\n```",
        },
      ],
    });
    const res = await postVillager({ description: "beekeeper" });
    expect(res.status).toBe(200);
    expect(res.body.villager.name).toBe("Bram the Beekeeper");
  });

  it("returns 502 when the model reply has no usable JSON", async () => {
    createMock.mockResolvedValueOnce({
      content: [{ type: "text", text: "Sorry, I cannot do that." }],
    });
    const res = await postVillager({ description: "beekeeper" });
    expect(res.status).toBe(502);
  });

  it("returns 502 when the AI call fails", async () => {
    createMock.mockRejectedValueOnce(new Error("upstream boom"));
    const res = await postVillager({ description: "beekeeper" });
    expect(res.status).toBe(502);
  });
});
