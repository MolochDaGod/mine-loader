/**
 * Build @workspace/voxel-studio with BASE_PATH=/studio/ for GRUDOX deploy.
 * Output: artifacts/voxel-studio/dist/public
 *
 * Usage (from repo root):
 *   node scripts/build-voxel-studio-grudox.mjs
 *   pnpm --filter @workspace/voxel-studio run build:grudox
 *
 * Then copy dist into GRUDOX:
 *   node scripts/sync-voxel-studio-to-grudox.mjs
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = path.join(root, "artifacts", "voxel-studio");

const env = {
  ...process.env,
  BASE_PATH: "/studio/",
  PORT: process.env.PORT || "23231",
  NODE_ENV: "production",
};

console.log("[voxel-studio] build for GRUDOX BASE_PATH=/studio/");
const r = spawnSync(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  ["exec", "vite", "build", "--config", "vite.config.ts"],
  { cwd: pkgDir, env, stdio: "inherit", shell: true },
);

process.exit(r.status ?? 1);
