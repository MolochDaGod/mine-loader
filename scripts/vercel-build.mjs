/**
 * Vercel client build — static Voxel Realms SPA only (no Replit).
 *
 * API + world socket live on Railway; vercel.json rewrites /api/* there.
 *
 *   node scripts/vercel-build.mjs
 *   # or: pnpm run build:web
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, args, env = {}) {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Vite config requires PORT + BASE_PATH (dev leftovers from Replit)
process.env.NODE_ENV = "production";
process.env.BASE_PATH = process.env.BASE_PATH || "/";
process.env.PORT = process.env.PORT || "8080";

// Prefer already-built dist if present and SKIP_BUILD=1 (local dry)
if (process.env.SKIP_BUILD === "1") {
  const out = path.join(root, "artifacts/voxelcraft/dist/public/index.html");
  if (fs.existsSync(out)) {
    console.log("[vercel-build] SKIP_BUILD=1 using existing dist");
    process.exit(0);
  }
}

run("pnpm", ["--filter", "@workspace/voxelcraft", "run", "build"], {
  NODE_ENV: "production",
  BASE_PATH: "/",
  PORT: "8080",
});

const index = path.join(root, "artifacts/voxelcraft/dist/public/index.html");
if (!fs.existsSync(index)) {
  console.error("[vercel-build] missing", index);
  process.exit(1);
}
console.log("[vercel-build] OK →", index);
