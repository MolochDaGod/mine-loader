/* =====================================================
   PUBLIC ASSET DISTRIBUTION API  (read-only, no auth)
   Lets outside developers discover and fetch Grudge Studio's
   game assets (block textures/icons, 3D models, tools/weapons)
   plus metadata into their own projects, under the Grudge asset
   license. Fully open — rate-limited, not key-gated. Kept isolated
   from the game/internal routes; OpenAPI-first, output-validated
   with the generated Zod schemas. See artifacts/api-server/PUBLIC_ASSETS.md.
===================================================== */
import { Router, type IRouter, type Request } from "express";
import path from "node:path";
import fs from "node:fs";
import { asc } from "drizzle-orm";
import { ZipArchive, type ArchiverError } from "archiver";
import { db, blocksTable, type Block } from "@workspace/db";
import {
  listModelAssetSources,
  assetSizeBytes,
  GRUDGE_ASSET_LICENSE,
  ASSET_CATALOG_VERSION,
  type AssetSource,
} from "@workspace/asset-catalog";
import {
  GetAssetsQueryParams,
  GetAssetsResponse,
  GetAssetResponse,
  GetAssetManifestResponse,
  GetAssetLicenseResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

/* ---------- rate limiting (per client IP, fixed window) ---------- */
const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimited(bucket: string, ip: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}
const JSON_LIMIT = 120;
const JSON_WINDOW_MS = 60_000;
// Zip packs fetch + compress many files; keep this aggressive (separate bucket).
const PACK_LIMIT = 6;
const PACK_WINDOW_MS = 60_000;

/* ---------- license payload (wire shape) ---------- */
const licensePayload = {
  id: GRUDGE_ASSET_LICENSE.id,
  name: GRUDGE_ASSET_LICENSE.name,
  spdxId: GRUDGE_ASSET_LICENSE.spdxId,
  url: GRUDGE_ASSET_LICENSE.url,
  summary: GRUDGE_ASSET_LICENSE.summary,
  attribution: GRUDGE_ASSET_LICENSE.attribution,
  terms: GRUDGE_ASSET_LICENSE.terms,
};

function licenseText(): string {
  return [
    GRUDGE_ASSET_LICENSE.name,
    "",
    GRUDGE_ASSET_LICENSE.summary,
    "",
    `Attribution: ${GRUDGE_ASSET_LICENSE.attribution}`,
    `Full terms: ${GRUDGE_ASSET_LICENSE.url}`,
    "",
    "Terms:",
    ...GRUDGE_ASSET_LICENSE.terms.map((t, i) => `${i + 1}. ${t}`),
  ].join("\n");
}

/* ---------- download URL resolution (CDN-backed, origin fallback) ---------- */
function modelCdnBase(): string {
  return (process.env.ASSET_CDN_BASE_URL || process.env.VITE_ASSET_BASE_URL || "").replace(
    /\/+$/,
    "",
  );
}
function blockCdnBase(): string {
  return (
    process.env.OBJECT_STORAGE_PUBLIC_URL ||
    process.env.OBJECT_STORAGE_PUBLIC_R2_URL ||
    ""
  ).replace(/\/+$/, "");
}
function originBase(req: Request): string {
  // `trust proxy` is set in app.ts so protocol/host reflect the external host.
  return `${req.protocol}://${req.get("host") ?? ""}`;
}
/**
 * Absolute URL to fetch the asset file. Prefers the configured CDN (R2 for
 * blocks, the asset CDN for models). Falls back to the request origin's
 * `/assets/...` path — in both the dev proxy and the composite production
 * deployment, that path is served by the voxelcraft frontend.
 */
function downloadUrlFor(req: Request, src: AssetSource): string {
  if (src.kind === "block") {
    const base = blockCdnBase();
    if (base) return `${base}/${src.relPath}`;
  } else {
    const base = modelCdnBase();
    if (base) return `${base}/${src.relPath}`;
  }
  return `${originBase(req)}/assets/${src.relPath}`;
}

function toDistributable(req: Request, src: AssetSource) {
  return {
    id: src.id,
    kind: src.kind,
    category: src.category,
    name: src.name,
    format: src.format,
    relPath: src.relPath,
    downloadUrl: downloadUrlFor(req, src),
    sizeBytes: src.sizeBytes,
    tags: src.tags,
    license: GRUDGE_ASSET_LICENSE.id,
  };
}

/* ---------- catalog sources (blocks from DB + models from lib) ---------- */
let modelSources: AssetSource[] | null = null;
function getModelSources(): AssetSource[] {
  if (!modelSources) modelSources = listModelAssetSources();
  return modelSources;
}

function blockToSource(b: Block): AssetSource {
  const relPath = b.imageKey; // e.g. block-icons/iron-vein.png
  const format = (relPath.split(".").pop() || "png").toLowerCase();
  return {
    id: `block:${b.slug}`,
    kind: "block",
    category: b.category,
    name: b.name,
    format,
    relPath,
    sizeBytes: assetSizeBytes(relPath),
    tags: ["block", b.category, format],
  };
}

let blockCache: { rows: AssetSource[]; at: number } | null = null;
const BLOCK_TTL_MS = 5 * 60_000;
async function getBlockSources(): Promise<AssetSource[]> {
  if (blockCache && Date.now() - blockCache.at < BLOCK_TTL_MS) return blockCache.rows;
  const rows = await db.select().from(blocksTable).orderBy(asc(blocksTable.name));
  const mapped = rows.map(blockToSource);
  blockCache = { rows: mapped, at: Date.now() };
  return mapped;
}

async function getAllSources(): Promise<AssetSource[]> {
  const blocks = await getBlockSources();
  return [...blocks, ...getModelSources()];
}

/* ---------- local-filesystem resolution for zip packing ---------- */
const FS_ROOTS = [
  process.env.ASSETS_FS_ROOT,
  path.resolve(process.cwd(), "artifacts/voxelcraft/public/assets"),
  path.resolve(process.cwd(), "../voxelcraft/public/assets"),
  path.resolve(process.cwd(), "dist/public/assets"),
  path.resolve(process.cwd(), "public/assets"),
].filter((p): p is string => Boolean(p));
let resolvedRoot: string | null | undefined;
function assetsFsRoot(): string | null {
  if (resolvedRoot !== undefined) return resolvedRoot;
  resolvedRoot = FS_ROOTS.find((r) => fs.existsSync(r)) ?? null;
  return resolvedRoot;
}
function localAssetPath(relPath: string): string | null {
  const root = assetsFsRoot();
  if (!root) return null;
  const full = path.resolve(root, relPath);
  if (full !== root && !full.startsWith(root + path.sep)) return null; // traversal guard
  return fs.existsSync(full) ? full : null;
}

/** Read an asset's bytes: local FS first (fast), HTTP download URL as fallback. */
async function readAssetBytes(req: Request, src: AssetSource): Promise<Buffer | null> {
  const local = localAssetPath(src.relPath);
  if (local) {
    try {
      return await fs.promises.readFile(local);
    } catch {
      /* fall through to HTTP */
    }
  }
  try {
    const resp = await fetch(downloadUrlFor(req, src));
    if (!resp.ok) return null;
    return Buffer.from(await resp.arrayBuffer());
  } catch {
    return null;
  }
}

/* ===================== ROUTES ===================== */

// NOTE: specific paths (manifest/license/pack) MUST be registered before the
// catch-all `/assets/:id` or `:id` would swallow them.

router.get("/assets", async (req, res) => {
  if (rateLimited("json", req.ip ?? "unknown", JSON_LIMIT, JSON_WINDOW_MS)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }
  const parsed = GetAssetsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }

  const all = await getAllSources();
  const kinds = [...new Set(all.map((a) => a.kind))].sort();
  const categories = [...new Set(all.map((a) => a.category))].sort();
  const formats = [...new Set(all.map((a) => a.format))].sort();

  const kind = parsed.data.kind?.trim().toLowerCase() || undefined;
  const category = parsed.data.category?.trim().toLowerCase() || undefined;
  const format = parsed.data.format?.trim().toLowerCase() || undefined;
  const q = parsed.data.q?.trim().toLowerCase() || undefined;
  const limit = parsed.data.limit;

  let filtered = all;
  if (kind) filtered = filtered.filter((a) => a.kind === kind);
  if (category) filtered = filtered.filter((a) => a.category.toLowerCase() === category);
  if (format) filtered = filtered.filter((a) => a.format === format);
  if (q) {
    filtered = filtered.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }
  const total = filtered.length;
  if (limit) filtered = filtered.slice(0, limit);

  const payload = GetAssetsResponse.parse({
    assets: filtered.map((a) => toDistributable(req, a)),
    total,
    kinds,
    categories,
    formats,
    license: licensePayload,
    version: ASSET_CATALOG_VERSION,
  });
  res.json(payload);
});

router.get("/assets/manifest", async (req, res) => {
  if (rateLimited("json", req.ip ?? "unknown", JSON_LIMIT, JSON_WINDOW_MS)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }
  const all = await getAllSources();
  const payload = GetAssetManifestResponse.parse({
    version: ASSET_CATALOG_VERSION,
    generatedAt: new Date().toISOString(),
    count: all.length,
    license: licensePayload,
    assets: all.map((a) => toDistributable(req, a)),
  });
  res.json(payload);
});

router.get("/assets/license", (req, res) => {
  if (rateLimited("json", req.ip ?? "unknown", JSON_LIMIT, JSON_WINDOW_MS)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }
  res.json(GetAssetLicenseResponse.parse(licensePayload));
});

router.get("/assets/pack/:category", async (req, res) => {
  if (rateLimited("pack", req.ip ?? "unknown", PACK_LIMIT, PACK_WINDOW_MS)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }
  const raw = req.params.category.toLowerCase();
  const singular = raw.endsWith("s") ? raw.slice(0, -1) : raw;
  const all = await getAllSources();
  const matched = all.filter(
    (a) =>
      a.kind === raw ||
      a.kind === singular ||
      a.category.toLowerCase() === raw ||
      a.category.toLowerCase() === singular,
  );
  if (matched.length === 0) {
    res.status(404).json({ error: `Unknown or empty category: ${req.params.category}` });
    return;
  }

  res.setHeader("Content-Type", "application/zip");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="grudge-assets-${singular}.zip"`,
  );

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on("error", (err: ArchiverError) => {
    req.log.error({ err }, "asset pack archive error");
    if (!res.headersSent) res.status(500).json({ error: "Failed to build asset pack" });
    res.end();
  });
  archive.pipe(res);
  archive.append(licenseText(), { name: "LICENSE.txt" });

  const CAP_BYTES = 60 * 1024 * 1024;
  let total = 0;
  let included = 0;
  for (const src of matched) {
    if (total >= CAP_BYTES) break;
    const bytes = await readAssetBytes(req, src);
    if (!bytes) continue;
    if (total + bytes.length > CAP_BYTES) break;
    total += bytes.length;
    included += 1;
    archive.append(bytes, { name: src.relPath });
  }
  req.log.info({ category: singular, included, bytes: total }, "asset pack built");
  await archive.finalize();
});

router.get("/assets/:id", async (req, res) => {
  if (rateLimited("json", req.ip ?? "unknown", JSON_LIMIT, JSON_WINDOW_MS)) {
    res.status(429).json({ error: "Too many requests" });
    return;
  }
  const id = req.params.id;
  const all = await getAllSources();
  const src = all.find((a) => a.id === id);
  if (!src) {
    res.status(404).json({ error: `Unknown asset: ${id}` });
    return;
  }
  res.json(GetAssetResponse.parse(toDistributable(req, src)));
});

export default router;
