import { Router, type IRouter } from "express";
import { asc } from "drizzle-orm";
import { db, blocksTable, type Block } from "@workspace/db";
import { GetBlocksResponse, GetBlockResponse } from "@workspace/api-zod";

const router: IRouter = Router();

// Lightweight in-memory fixed-window rate limiter (per client IP).
const RATE_LIMIT = 120;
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

/**
 * Public base URL for block images on Cloudflare R2. Prefer the branded CDN
 * host, fall back to the raw r2.dev bucket URL. The DB stores the relative
 * object key (e.g. `block-icons/iron-vein.png`); we join it here.
 */
function publicBase(): string {
  const base =
    process.env.OBJECT_STORAGE_PUBLIC_URL ||
    process.env.OBJECT_STORAGE_PUBLIC_R2_URL ||
    "";
  return base.replace(/\/+$/, "");
}

function toBlockDef(b: Block) {
  const base = publicBase();
  const imageUrl = base ? `${base}/${b.imageKey}` : b.imageKey;
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    category: b.category,
    summary: b.summary,
    job: b.job,
    imageKey: b.imageKey,
    imageUrl,
    stats: b.stats,
    resources: b.resources,
    rpg: b.rpg,
    mission: b.mission,
    editor: b.editor,
    multiplayer: b.multiplayer,
    ui: b.ui,
    customCode: b.customCode,
    tags: b.tags,
  };
}

// Cache the full catalog in memory — it's static reference data (250 rows) and
// loaded on every Codex open. Refreshed lazily after TTL.
let cache: { rows: Block[]; at: number } | null = null;
const CACHE_TTL_MS = 5 * 60_000;

async function loadAll(): Promise<Block[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.rows;
  const rows = await db.select().from(blocksTable).orderBy(asc(blocksTable.name));
  cache = { rows, at: Date.now() };
  return rows;
}

router.get("/blocks", async (req, res) => {
  const ip = req.ip ?? "unknown";
  if (rateLimited(ip)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  const rows = await loadAll();
  const categories = [...new Set(rows.map((r) => r.category))].sort();
  const roles = [...new Set(rows.map((r) => r.role))].sort();
  const rarities = [...new Set(rows.map((r) => r.rarity))].sort();

  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const role = typeof req.query.role === "string" ? req.query.role : undefined;
  const rarity = typeof req.query.rarity === "string" ? req.query.rarity : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : undefined;
  const limitRaw = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
  const limit =
    limitRaw && Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 500) : undefined;

  let filtered = rows;
  if (category) filtered = filtered.filter((r) => r.category === category);
  if (role) filtered = filtered.filter((r) => r.role === role);
  if (rarity) filtered = filtered.filter((r) => r.rarity === rarity);
  if (q) {
    filtered = filtered.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }
  const total = filtered.length;
  if (limit) filtered = filtered.slice(0, limit);

  const payload = GetBlocksResponse.parse({
    blocks: filtered.map(toBlockDef),
    total,
    categories,
    roles,
    rarities,
  });
  res.json(payload);
});

router.get("/blocks/:slug", async (req, res) => {
  const ip = req.ip ?? "unknown";
  if (rateLimited(ip)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }

  const slug = req.params.slug;
  const rows = await loadAll();
  const block = rows.find((r) => r.slug === slug);
  if (!block) {
    res.status(404).json({ error: `Unknown block: ${slug}` });
    return;
  }
  const payload = GetBlockResponse.parse(toBlockDef(block));
  res.json(payload);
});

export default router;
