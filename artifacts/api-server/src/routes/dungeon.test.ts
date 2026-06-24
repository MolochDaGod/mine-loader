import { describe, it, expect, beforeEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { MOLTEN_DEPTHS } from "@workspace/dungeon-spec";

// Mock the AI integration so tests never hit the real Anthropic API. The route
// imports `anthropic` from this package and calls `anthropic.messages.create`.
const createMock = vi.fn();
vi.mock("@workspace/integrations-anthropic-ai", () => ({
  anthropic: {
    messages: {
      create: (...args: unknown[]) => createMock(...args),
    },
  },
  isRateLimitError: () => false,
}));

// Import after the mock is registered so the route picks up the mocked client.
const { default: dungeonRouter } = await import("./dungeon");

/**
 * Build a minimal app around the dungeon router. `trust proxy` lets each test set
 * its own client IP via X-Forwarded-For so the in-memory rate limiter (keyed by
 * IP) stays isolated between tests. A stub `req.log` stands in for pino-http.
 */
function makeApp(): Express {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "3mb" }));
  app.use((req, _res, next) => {
    (req as unknown as { log: Record<string, () => void> }).log = {
      error: () => {},
      warn: () => {},
      info: () => {},
    };
    next();
  });
  app.use("/api", dungeonRouter);
  return app;
}

let app: Express;
let ipCounter = 0;

/** A fresh, unique client IP per call so rate-limit buckets don't bleed. */
function freshIp(): string {
  ipCounter += 1;
  return `10.1.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function post(body: string | object, ip = freshIp()) {
  return request(app)
    .post("/api/dungeon/generate")
    .set("X-Forwarded-For", ip)
    .send(body);
}

/** Make the mocked AI return a given text reply. */
function mockReply(text: string) {
  createMock.mockResolvedValue({ content: [{ type: "text", text }] });
}

const validBody = { prompt: "A lava-filled crypt with a boss arena." };

beforeEach(() => {
  app = makeApp();
  createMock.mockReset();
  // Default: the AI returns one of our reference dungeons as valid JSON.
  mockReply(JSON.stringify({ name: "Molten Depths", spec: MOLTEN_DEPTHS }));
});

describe("POST /api/dungeon/generate", () => {
  it("returns a validated dungeon spec for a valid request", async () => {
    const res = await post(validBody);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Molten Depths");
    expect(res.body.spec.kind).toBe("dungeon");
    expect(Array.isArray(res.body.spec.cells)).toBe(true);
    expect(res.body.spec.cells.length).toBeGreaterThan(0);
    expect(createMock).toHaveBeenCalledOnce();
  });

  it("tolerates markdown fences and surrounding prose around the JSON", async () => {
    mockReply(
      "Here is your dungeon:\n```json\n" +
        JSON.stringify({ name: "Wrapped", spec: MOLTEN_DEPTHS }) +
        "\n```\nEnjoy!",
    );
    const res = await post(validBody);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Wrapped");
    expect(res.body.spec.kind).toBe("dungeon");
  });

  it("clamps an oversized AI grid via the normalizer", async () => {
    const huge = {
      kind: "dungeon",
      cellSize: 999,
      floorY: 9999,
      corridorHeight: 999,
      cells: Array.from({ length: 200 }, () => "#".repeat(200)),
    };
    mockReply(JSON.stringify({ name: "Huge", spec: huge }));
    const res = await post(validBody);
    expect(res.status).toBe(200);
    // Grid rows clamped to <= 96 and columns to <= 96; numerics clamped.
    expect(res.body.spec.cells.length).toBeLessThanOrEqual(96);
    expect(res.body.spec.cells[0].length).toBeLessThanOrEqual(96);
    expect(res.body.spec.cellSize).toBeLessThanOrEqual(24);
  });

  it("rejects a payload that fails schema validation", async () => {
    const res = await post({ prompt: "" });
    expect(res.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects a missing prompt", async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns 502 when the AI returns unusable output", async () => {
    mockReply("sorry, I cannot help with that");
    const res = await post(validBody);
    expect(res.status).toBe(502);
    expect(res.body.error).toBeTruthy();
  });

  it("returns 502 when the AI returns a non-dungeon object", async () => {
    mockReply(JSON.stringify({ name: "Nope", spec: { kind: "arena" } }));
    const res = await post(validBody);
    expect(res.status).toBe(502);
  });

  it("returns 502 when the AI call throws", async () => {
    createMock.mockRejectedValueOnce(new Error("upstream boom"));
    const res = await post(validBody);
    expect(res.status).toBe(502);
    expect(res.body.error).toBeTruthy();
  });

  it("throttles repeated requests from the same IP", async () => {
    const ip = freshIp();
    let throttled = false;
    let lastStatus = 0;
    for (let i = 0; i < 14; i += 1) {
      const res = await post(validBody, ip);
      lastStatus = res.status;
      if (res.status === 429) {
        throttled = true;
        expect(res.body.error).toContain("Too many");
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(throttled).toBe(true);
    expect(lastStatus).toBe(429);
  });
});
