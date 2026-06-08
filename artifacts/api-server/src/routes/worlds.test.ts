import { describe, it, expect, beforeEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";

// Mock the database layer so tests never touch a real Postgres instance. The
// route imports `db` and `sharedWorldsTable` from this package. We model the
// drizzle query builder as a chainable stub: `select().from().where().limit()`
// resolves to `selectResult`, and `insert().values()` calls `insertMock`.
let selectResult: unknown[] = [];
const insertMock = vi.fn();

const dbMock = {
  select: vi.fn(() => ({
    from: vi.fn(() => ({
      where: vi.fn(() => ({
        limit: vi.fn(async () => selectResult),
      })),
    })),
  })),
  insert: vi.fn(() => ({
    values: (vals: unknown) => insertMock(vals),
  })),
};

vi.mock("@workspace/db", () => ({
  db: dbMock,
  // The route only references column accessors via drizzle's `eq()`; plain
  // strings are enough to keep `eq(sharedWorldsTable.code, code)` from throwing.
  sharedWorldsTable: { code: "code", name: "name", data: "data" },
}));

// Import after the mock is registered so the route picks up the mocked db.
const { default: worldsRouter } = await import("./worlds");

/**
 * Build a minimal app around the worlds router. `trust proxy` lets each test set
 * its own client IP via X-Forwarded-For so the in-memory rate limiter (keyed by
 * IP) stays isolated between tests. A stub `req.log` stands in for pino-http.
 * The json body limit is generous so the route's own size cap is what rejects
 * oversized worlds, not the body parser.
 */
function makeApp(): Express {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "5mb" }));
  app.use((req, _res, next) => {
    (req as unknown as { log: { error: () => void } }).log = { error: () => {} };
    next();
  });
  app.use("/api", worldsRouter);
  return app;
}

let app: Express;
let ipCounter = 0;

/** A fresh, unique client IP per call so rate-limit buckets don't bleed. */
function freshIp(): string {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function postWorld(body: string | object, ip = freshIp()) {
  return request(app).post("/api/worlds").set("X-Forwarded-For", ip).send(body);
}

const validBody = {
  name: "My Cool World",
  data: { gen: { size: 64 }, scene: { props: [] } },
};

beforeEach(() => {
  app = makeApp();
  selectResult = [];
  insertMock.mockReset();
  insertMock.mockResolvedValue(undefined);
  dbMock.select.mockClear();
  dbMock.insert.mockClear();
});

describe("POST /api/worlds", () => {
  it("stores a valid world and returns a share code", async () => {
    const res = await postWorld(validBody);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("My Cool World");
    expect(typeof res.body.code).toBe("string");
    expect(res.body.code.length).toBeGreaterThan(0);

    // The world was persisted with the validated name + data and a generated code.
    expect(insertMock).toHaveBeenCalledOnce();
    const stored = insertMock.mock.calls[0][0] as {
      code: string;
      name: string;
      data: unknown;
    };
    expect(stored.code).toBe(res.body.code);
    expect(stored.name).toBe("My Cool World");
    expect(stored.data).toEqual(validBody.data);
  });

  it("rejects a payload that fails schema validation", async () => {
    // Empty name violates the schema's min(1).
    const res = await postWorld({ name: "", data: {} });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid world payload");
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("rejects a payload missing required fields", async () => {
    const res = await postWorld({ data: { foo: "bar" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid world payload");
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("rejects a name that exceeds the max length", async () => {
    const res = await postWorld({ name: "x".repeat(61), data: {} });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid world payload");
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized world payload", async () => {
    // ~2 MB+ of JSON exceeds the route's MAX_WORLD_BYTES cap.
    const res = await postWorld({
      name: "Huge World",
      data: { blob: "x".repeat(2_000_001) },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("World is too large to share");
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("returns 500 when the database insert fails", async () => {
    insertMock.mockRejectedValueOnce(new Error("db boom"));
    const res = await postWorld(validBody);
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Failed to store shared world");
  });

  it("throttles repeated shares from the same IP", async () => {
    const ip = freshIp();
    let throttled = false;
    let lastStatus = 0;
    for (let i = 0; i < 35; i += 1) {
      const res = await postWorld(validBody, ip);
      lastStatus = res.status;
      if (res.status === 429) {
        throttled = true;
        expect(res.body.error).toContain("Too many shares");
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(throttled).toBe(true);
    expect(lastStatus).toBe(429);
  });
});

describe("GET /api/worlds/:code", () => {
  it("returns a world for a valid share code", async () => {
    selectResult = [
      { code: "abc12345", name: "Stored World", data: { scene: { props: [] } } },
    ];
    const res = await request(app).get("/api/worlds/abc12345");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      code: "abc12345",
      name: "Stored World",
      data: { scene: { props: [] } },
    });
  });

  it("returns 404 for an unknown share code", async () => {
    selectResult = [];
    const res = await request(app).get("/api/worlds/doesnotexist");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("World not found");
  });

  it("returns 404 for an over-long (invalid) code without hitting the db", async () => {
    const res = await request(app).get(`/api/worlds/${"z".repeat(33)}`);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("World not found");
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it("returns 500 when the database read fails", async () => {
    dbMock.select.mockImplementationOnce(() => {
      throw new Error("db read boom");
    });
    const res = await request(app).get("/api/worlds/abc12345");
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Failed to fetch shared world");
  });
});
