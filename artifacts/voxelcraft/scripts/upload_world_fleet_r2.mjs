/**
 * Stage world-fleet island GLBs and upload to Cloudflare R2 (grudge-assets),
 * then seed grudge-assets-db (D1 asset_registry).
 *
 * Uses RTS-Grudge upload-to-r2 + seed-d1 pipeline (S3-compatible R2 creds).
 *
 * Usage (from Mine-Loader or voxelcraft):
 *   node artifacts/voxelcraft/scripts/upload_world_fleet_r2.mjs
 *   node artifacts/voxelcraft/scripts/upload_world_fleet_r2.mjs --dry-run
 *   node artifacts/voxelcraft/scripts/upload_world_fleet_r2.mjs --seed-only
 *
 * Env: loads F:\\GitHub\\RTS-Grudge\\.env
 *   CF_ACCOUNT_ID / CLOUDFLARE_ACCOUNT_ID
 *   OBJECT_STORAGE_KEY / R2_ACCESS_KEY_ID
 *   OBJECT_STORAGE_SECRET / R2_SECRET_ACCESS_KEY
 *   R2_BUCKET_NAME (default grudge-assets)
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOXEL = path.resolve(__dirname, "..");
const MINE = path.resolve(VOXEL, "../..");
const RTS = process.env.RTS_GRUDGE_ROOT || "F:\\GitHub\\RTS-Grudge";
const ISLANDS = path.join(VOXEL, "public", "assets", "islands");
const DRY = process.argv.includes("--dry-run");
const SEED_ONLY = process.argv.includes("--seed-only");
const CDN = "https://assets.grudge-studio.com";

/** R2 key prefix for fleet islands */
const R2_PREFIX = "models/islands/world-fleet";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[k] == null || process.env[k] === "") process.env[k] = v;
  }
}

loadEnv(path.join(RTS, ".env"));
loadEnv(path.join(RTS, ".env.local"));
// Alias for upload-to-r2
if (!process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CF_ACCOUNT_ID) {
  process.env.CLOUDFLARE_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
}
if (!process.env.R2_ACCESS_KEY_ID && process.env.OBJECT_STORAGE_KEY) {
  process.env.R2_ACCESS_KEY_ID = process.env.OBJECT_STORAGE_KEY;
}
if (!process.env.R2_SECRET_ACCESS_KEY && process.env.OBJECT_STORAGE_SECRET) {
  process.env.R2_SECRET_ACCESS_KEY = process.env.OBJECT_STORAGE_SECRET;
}
if (!process.env.R2_BUCKET_NAME) {
  process.env.R2_BUCKET_NAME =
    process.env.OBJECT_STORAGE_BUCKET ||
    process.env.R2_BUCKET_ASSETS ||
    "grudge-assets";
}

function walkGlbs(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkGlbs(full, base, out);
    else if (e.name.endsWith(".glb") || e.name.endsWith(".json")) {
      out.push({ full, rel: path.relative(base, full).replace(/\\/g, "/") });
    }
  }
  return out;
}

function uuidFromKey(r2Key) {
  const bytes = crypto
    .createHash("sha1")
    .update(`grudge-asset:${r2Key}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function catalogId(r2Key) {
  return r2Key
    .replace(/\//g, "_")
    .replace(/[^A-Za-z0-9_\-.]/g, "_")
    .replace(/_+/g, "_")
    .toLowerCase();
}

function esc(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

// ── Stage under models/islands/world-fleet/** ─────────────────────────────
const stageRoot = path.join(os.tmpdir(), `world-fleet-public-${Date.now()}`);
const stageModels = path.join(stageRoot, "models", "islands", "world-fleet");
fs.mkdirSync(stageModels, { recursive: true });

const files = walkGlbs(ISLANDS).filter((f) => f.rel.endsWith(".glb"));
if (!files.length) {
  console.error("No GLBs in", ISLANDS, "— run pnpm process-world-fleet first");
  process.exit(1);
}

console.log(`Staging ${files.length} GLBs → ${stageModels}`);
const staged = [];
for (const f of files) {
  const dest = path.join(stageModels, f.rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(f.full, dest);
  const r2Key = `${R2_PREFIX}/${f.rel}`;
  staged.push({
    local: dest,
    r2Key,
    name: path.basename(f.rel, ".glb"),
    size: fs.statSync(dest).size,
    rel: f.rel,
  });
  console.log(`  ${r2Key} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
}

// Also stage manifest + deploy stamp under models for completeness / cache bust
for (const name of ["world_fleet_manifest.json", "world_deploy_stamp.json"]) {
  const manSrc = path.join(ISLANDS, name);
  if (fs.existsSync(manSrc)) {
    const dest = path.join(stageModels, name);
    fs.copyFileSync(manSrc, dest);
    console.log(`  staged ${name}`);
  }
}

if (SEED_ONLY) {
  console.log("--seed-only: skipping upload");
} else if (DRY) {
  console.log("[dry-run] would upload via RTS-Grudge upload-to-r2.ts");
} else {
  // Prefer S3 direct upload via small node script using RTS node_modules
  const uploader = path.join(RTS, "scripts", "upload-to-r2.ts");
  if (!fs.existsSync(uploader)) {
    console.error("Missing", uploader);
    process.exit(1);
  }
  console.log("\nUploading via RTS-Grudge upload-to-r2…");
  const env = {
    ...process.env,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || process.env.OBJECT_STORAGE_KEY,
    R2_SECRET_ACCESS_KEY:
      process.env.R2_SECRET_ACCESS_KEY || process.env.OBJECT_STORAGE_SECRET,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || "grudge-assets",
    XDG_CACHE_HOME: path.join(os.homedir(), ".cache"),
  };
  const r = spawnSync(
    "npx",
    [
      "tsx",
      "scripts/upload-to-r2.ts",
      "--public-dir",
      stageRoot,
      "--manifest-out",
      path.join(ISLANDS, "r2-asset-manifest.world-fleet.json"),
    ],
    { cwd: RTS, env, stdio: "inherit", shell: true },
  );
  if (r.status !== 0) {
    console.error("upload-to-r2 failed with status", r.status);
    process.exit(1);
  }
}

// ── D1 seed ───────────────────────────────────────────────────────────────
function buildInsert(s) {
  const id = catalogId(s.r2Key);
  const uuid = uuidFromKey(s.r2Key);
  const meta = JSON.stringify({
    grudgeUuid: uuid,
    metadata: {
      version: 1,
      sourceSet: "world-fleet",
      layer: "islands",
      fleetRole: s.rel.split("/")[0] || "root",
      relativePath: s.rel,
      cdnUrl: `${CDN}/${s.r2Key}`,
      scaleProfile: "metres_normalize",
    },
  });
  const now = Date.now();
  return (
    `INSERT INTO asset_registry (id, name, category, r2_key, bone_map, animation_packs, grudge_uuid, file_size, updated_at, created_at) VALUES (` +
    [
      esc(id),
      esc(s.name),
      esc("environment"),
      esc(s.r2Key),
      "NULL",
      esc(meta),
      esc(uuid),
      s.size,
      now,
      now,
    ].join(", ") +
    `) ON CONFLICT(r2_key) DO UPDATE SET name=excluded.name, category=excluded.category, ` +
    `animation_packs=excluded.animation_packs, grudge_uuid=COALESCE(excluded.grudge_uuid, asset_registry.grudge_uuid), ` +
    `file_size=excluded.file_size, updated_at=excluded.updated_at;`
  );
}

if (DRY) {
  console.log(`[dry-run] would seed ${staged.length} D1 rows`);
} else {
  console.log(`\nSeeding D1 grudge-assets-db (${staged.length} rows)…`);
  const BATCH = 40;
  for (let i = 0; i < staged.length; i += BATCH) {
    const batch = staged.slice(i, i + BATCH);
    const sql = batch.map(buildInsert).join("\n");
    const tmp = path.join(
      os.tmpdir(),
      `world-fleet-d1-${Date.now()}-${i}.sql`,
    );
    fs.writeFileSync(tmp, sql);
    const r = spawnSync(
      "npx",
      ["wrangler", "d1", "execute", "grudge-assets-db", "--remote", `--file=${tmp}`, "--yes"],
      {
        cwd: RTS,
        env: {
          ...process.env,
          XDG_CACHE_HOME: path.join(os.homedir(), ".cache"),
          CLOUDFLARE_ACCOUNT_ID:
            process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID,
        },
        stdio: "inherit",
        shell: true,
      },
    );
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* */
    }
    if (r.status !== 0) {
      console.error("D1 seed batch failed", i);
      process.exit(1);
    }
    console.log(`  ✓ batch ${Math.floor(i / BATCH) + 1}`);
  }
}

// Write CDN index for games
const cdnIndex = {
  generatedAt: new Date().toISOString(),
  cdnBase: CDN,
  prefix: R2_PREFIX,
  assets: staged.map((s) => ({
    name: s.name,
    r2Key: s.r2Key,
    cdnUrl: `${CDN}/${s.r2Key}`,
    grudgeUuid: uuidFromKey(s.r2Key),
    fileSize: s.size,
    relative: s.rel,
  })),
};
const indexPath = path.join(ISLANDS, "cdn_index.json");
fs.writeFileSync(indexPath, JSON.stringify(cdnIndex, null, 2));
console.log("\nCDN index:", indexPath);
console.log("Sample:", cdnIndex.assets[0]?.cdnUrl);
console.log("Verify: curl -I", cdnIndex.assets[0]?.cdnUrl);
console.log("D1: curl \"https://api.grudge-studio.com/assets?limit=5\" filter islands");

// cleanup stage
try {
  fs.rmSync(stageRoot, { recursive: true, force: true });
} catch {
  /* */
}
