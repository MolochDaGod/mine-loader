// Offline ops script: upload the REAL sliced block images (250 block-icons +
// the catalog face atlas) to Cloudflare R2 so the codex/API can serve them from
// the CDN instead of the bundled app. Idempotent (overwrites).
//
// Write path: the Cloudflare REST API object endpoint (the same one `wrangler
// r2 object put` uses), authenticated with the account's R2 user token. The
// previously-tried S3 endpoints here are read-only CDNs / use non-S3 creds, so
// we deliberately use the REST API instead of the @aws-sdk S3 client.
//
//   PUT https://api.cloudflare.com/client/v4/accounts/<acct>/r2/buckets/<bucket>/objects/<key>
//   Authorization: Bearer <CF_WORKER_R2_API>
//
// Reads config from the environment (never hard-coded / never printed):
//   CF_ACCOUNT_ID, OBJECT_STORAGE_BUCKET, CF_WORKER_R2_API (R2 edit token)
//   OBJECT_STORAGE_PUBLIC_URL (public read base used only for verification)
//
// Keys written:  block-icons/<id>.png   and   blocks/catalog_atlas.png
// Usage (from repo root): node artifacts/voxelcraft/scripts/upload_blocks_r2.mjs
import fs from "node:fs";
import path from "node:path";

const { CF_ACCOUNT_ID, OBJECT_STORAGE_BUCKET, CF_WORKER_R2_API, OBJECT_STORAGE_PUBLIC_URL } = process.env;

for (const [k, v] of Object.entries({ CF_ACCOUNT_ID, OBJECT_STORAGE_BUCKET, CF_WORKER_R2_API })) {
  if (!v) throw new Error(`Missing required env ${k}`);
}

const ROOT = process.cwd();
const ICON_DIR = `${ROOT}/artifacts/voxelcraft/public/assets/block-icons`;
const ATLAS = `${ROOT}/artifacts/voxelcraft/public/assets/blocks/catalog_atlas.png`;
const API = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/r2/buckets/${OBJECT_STORAGE_BUCKET}/objects`;
const AUTH = { authorization: `Bearer ${CF_WORKER_R2_API}` };
const LIMIT = Number(process.env.BLOCK_UPLOAD_LIMIT || 0);

async function put(key, file) {
  const body = fs.readFileSync(file);
  const r = await fetch(`${API}/${key}`, {
    method: "PUT",
    headers: { ...AUTH, "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" },
    body,
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`PUT ${key} -> ${r.status} ${t.slice(0, 200)}`);
  }
}

async function del(key) {
  await fetch(`${API}/${key}`, { method: "DELETE", headers: AUTH }).catch(() => {});
}

async function pool(items, n, fn) {
  let i = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx]);
        if (++done % 25 === 0) console.log(`  uploaded ${done}/${items.length}`);
      }
    }),
  );
}

let icons = fs.readdirSync(ICON_DIR).filter((f) => f.endsWith(".png"));
if (LIMIT > 0) icons = icons.slice(0, LIMIT);
console.log(`uploading ${icons.length} block icons${LIMIT ? " (LIMIT)" : " + atlas"} to bucket "${OBJECT_STORAGE_BUCKET}" via Cloudflare REST API …`);

await pool(icons, 16, (f) => put(`block-icons/${f}`, path.join(ICON_DIR, f)));
if (!LIMIT && fs.existsSync(ATLAS)) await put("blocks/catalog_atlas.png", ATLAS);

// tidy up any leftover probe objects from connectivity testing
await Promise.all(["block-icons/__probe.txt", "block-icons/__probe2.txt"].map(del));

console.log(`done: ${icons.length} icons${LIMIT ? "" : " + catalog_atlas"} uploaded.`);

if (OBJECT_STORAGE_PUBLIC_URL) {
  const sample = `block-icons/${icons[0]}`;
  const url = `${OBJECT_STORAGE_PUBLIC_URL.replace(/\/$/, "")}/${sample}`;
  try {
    const r = await fetch(url, { method: "HEAD" });
    console.log(`verify ${url} -> ${r.status} ${r.headers.get("content-type") || ""}`);
  } catch (e) {
    console.log(`verify fetch failed: ${e.message}`);
  }
}
