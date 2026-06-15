import { describe, it, expect, beforeEach, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";

// Mock the database layer so tests never touch a real Postgres instance. The
// blocks route loads the full catalog via `db.select().from().orderBy()`, which
// we model as a chainable stub resolving to `selectResult`.
let selectResult: unknown[] = [];

const dbMock = {
  select: vi.fn(() => ({
    from: vi.fn(() => ({
      // Mirror production `orderBy(asc(blocksTable.name))` so tests don't rely on
      // insertion order.
      orderBy: vi.fn(async () =>
        [...selectResult].sort((a, b) =>
          String((a as { name: string }).name).localeCompare(
            String((b as { name: string }).name),
          ),
        ),
      ),
    })),
  })),
};

vi.mock("@workspace/db", () => ({
  db: dbMock,
  // The route references `blocksTable.name` via drizzle's `asc()`; a plain
  // string keeps it from throwing.
  blocksTable: { name: "name" },
}));

// Import after the mock is registered so the route picks up the mocked db.
const { default: blocksRouter } = await import("./blocks");

/** Build a full, schema-valid block row. Override any field per test. */
function makeBlock(overrides: Record<string, unknown> = {}) {
  const row = {
    id: "00000000-0000-5000-8000-000000000001",
    slug: "iron-vein",
    name: "Iron Vein",
    category: "ore",
    role: "resource",
    rarity: "common",
    summary: "A rocky vein streaked with raw iron.",
    job: "Mine with a stone pickaxe or better.",
    imageKey: "block-icons/iron-vein.png",
    stats: {
      hardness: 3,
      blastResistance: 6,
      luminance: 0,
      toolTier: "stone",
      stackSize: 64,
      mass: 7.8,
      flammable: false,
    },
    resources: {
      drops: [{ item: "raw_iron", min: 1, max: 1, chance: 1 }],
      smeltsTo: "iron_ingot",
      usedFor: ["tools", "armor"],
    },
    rpg: { rarity: "common", value: 12, role: "resource", xp: 3 },
    mission: { objective: "Mine iron", questHook: "The smith needs ore", target: 8 },
    editor: {
      placeable: true,
      solid: true,
      collision: true,
      group: "ores",
      rotatable: false,
    },
    multiplayer: {
      synced: true,
      authority: "server",
      interactable: true,
      shared: true,
    },
    ui: { icon: "iron-vein", tint: "#ccbbaa", category: "ore" },
    customCode: { hook: "onMine", handler: "dropOre", note: "" },
    tags: ["ore", "metal"],
    ...overrides,
  };
  // Keep imageKey aligned with the (possibly overridden) slug so derived
  // imageUrl assertions stay meaningful.
  row.imageKey = `block-icons/${row.slug}.png`;
  return row;
}

const ROWS = [
  makeBlock(),
  makeBlock({
    id: "00000000-0000-5000-8000-000000000002",
    slug: "gold-vein",
    name: "Gold Vein",
    category: "ore",
    role: "resource",
    rarity: "rare",
    summary: "A glittering vein of soft gold.",
    tags: ["ore", "precious"],
    rpg: { rarity: "rare", value: 40, role: "resource", xp: 6 },
  }),
  makeBlock({
    id: "00000000-0000-5000-8000-000000000003",
    slug: "oak-log",
    name: "Oak Log",
    category: "wood",
    role: "building",
    rarity: "common",
    summary: "A sturdy length of oak.",
    tags: ["wood", "fuel"],
    rpg: { rarity: "common", value: 4, role: "building", xp: 1 },
  }),
];

function makeApp(): Express {
  const app = express();
  app.set("trust proxy", true);
  app.use((req, _res, next) => {
    (req as unknown as { log: { error: () => void } }).log = { error: () => {} };
    next();
  });
  app.use("/api", blocksRouter);
  return app;
}

let app: Express;

beforeEach(() => {
  app = makeApp();
  selectResult = ROWS;
  dbMock.select.mockClear();
});

describe("GET /api/blocks", () => {
  it("returns the full catalog plus facet metadata", async () => {
    const res = await request(app).get("/api/blocks");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.blocks).toHaveLength(3);
    expect(res.body.categories).toEqual(["ore", "wood"]);
    expect(res.body.roles).toEqual(["building", "resource"]);
    expect(res.body.rarities).toEqual(["common", "rare"]);
    // Rows come back name-sorted (mirrors production orderBy(asc(name))).
    expect(res.body.blocks.map((b: { slug: string }) => b.slug)).toEqual([
      "gold-vein",
      "iron-vein",
      "oak-log",
    ]);
    // imageUrl is derived: the CDN base (if set) joined to the stored object key.
    expect(res.body.blocks[0].imageUrl).toMatch(/block-icons\/gold-vein\.png$/);
  });

  it("filters by category", async () => {
    const res = await request(app).get("/api/blocks?category=wood");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.blocks[0].slug).toBe("oak-log");
  });

  it("filters by role", async () => {
    const res = await request(app).get("/api/blocks?role=building");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.blocks[0].slug).toBe("oak-log");
  });

  it("filters by rarity", async () => {
    const res = await request(app).get("/api/blocks?rarity=rare");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.blocks[0].slug).toBe("gold-vein");
  });

  it("free-text search matches name, slug, summary, and tags", async () => {
    const res = await request(app).get("/api/blocks?q=precious");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.blocks[0].slug).toBe("gold-vein");
  });

  it("honors the limit while reporting the pre-limit total", async () => {
    const res = await request(app).get("/api/blocks?limit=2");
    expect(res.status).toBe(200);
    expect(res.body.blocks).toHaveLength(2);
    expect(res.body.total).toBe(3);
  });

  it("rejects an out-of-range limit with a clean 400", async () => {
    const res = await request(app).get("/api/blocks?limit=9999");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid query parameters");
  });

  it("rejects a non-numeric limit with a clean 400", async () => {
    const res = await request(app).get("/api/blocks?limit=abc");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid query parameters");
  });
});

describe("GET /api/blocks/:slug", () => {
  it("returns one block by slug", async () => {
    const res = await request(app).get("/api/blocks/oak-log");
    expect(res.status).toBe(200);
    expect(res.body.slug).toBe("oak-log");
    expect(res.body.name).toBe("Oak Log");
    expect(res.body.stats.stackSize).toBe(64);
  });

  it("returns 404 for an unknown slug", async () => {
    const res = await request(app).get("/api/blocks/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error).toContain("Unknown block");
  });
});
