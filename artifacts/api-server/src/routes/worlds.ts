import { Router, type IRouter } from "express";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, sharedWorldsTable } from "@workspace/db";
import { ShareWorldBody, ShareWorldResponse } from "@workspace/api-zod";

const router: IRouter = Router();

// Cap the stored payload so a giant scene can't exhaust the DB / memory.
const MAX_WORLD_BYTES = 2_000_000; // ~2 MB of JSON

// Lightweight in-memory fixed-window rate limiter (per client IP).
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function makeCode(): string {
  // 8 url-safe chars from 6 random bytes.
  return randomBytes(6).toString("base64url").slice(0, 8);
}

router.post("/worlds", async (req, res) => {
  if (rateLimited(req.ip ?? "unknown")) {
    res.status(429).json({ error: "Too many shares. Slow down a moment." });
    return;
  }

  const parsed = ShareWorldBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid world payload" });
    return;
  }

  const { name, data } = parsed.data;

  if (JSON.stringify(data).length > MAX_WORLD_BYTES) {
    res.status(400).json({ error: "World is too large to share" });
    return;
  }

  try {
    // Generate a unique code, retrying on the rare collision.
    let code = makeCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await db
        .select({ code: sharedWorldsTable.code })
        .from(sharedWorldsTable)
        .where(eq(sharedWorldsTable.code, code))
        .limit(1);
      if (existing.length === 0) break;
      code = makeCode();
    }

    await db.insert(sharedWorldsTable).values({ code, name, data });

    const payload = ShareWorldResponse.parse({ code, name });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to store shared world");
    res.status(500).json({ error: "Failed to store shared world" });
  }
});

router.get("/worlds/:code", async (req, res) => {
  const code = req.params.code;
  if (!code || code.length > 32) {
    res.status(404).json({ error: "World not found" });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(sharedWorldsTable)
      .where(eq(sharedWorldsTable.code, code))
      .limit(1);

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "World not found" });
      return;
    }

    res.json({ code: row.code, name: row.name, data: row.data });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch shared world");
    res.status(500).json({ error: "Failed to fetch shared world" });
  }
});

export default router;
