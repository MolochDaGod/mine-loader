/**
 * Zip a deployable release from the local Mine-Loader tree (no Replit).
 *
 *   node scripts/package-local-release.mjs
 *   → dist-release/mine-loader-YYYYMMDD.zip
 *
 * Includes source needed to build + existing dist if present.
 * Excludes node_modules, .git, Replit subrepl noise.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const outDir = path.join(root, "dist-release");
const outZip = path.join(outDir, `mine-loader-${stamp}.zip`);

fs.mkdirSync(outDir, { recursive: true });

const exclude = [
  "node_modules/*",
  "**/node_modules/*",
  ".git/*",
  ".local/*",
  ".config/*",
  "dist-release/*",
  "*.log",
];

// Prefer tar (Git bash / Windows 10+) or PowerShell Compress-Archive
function tryTar() {
  const args = ["-a", "-c", "-f", outZip, "-C", root];
  for (const e of exclude) {
    args.push("--exclude", e);
  }
  // top-level entries
  for (const name of fs.readdirSync(root)) {
    if (["node_modules", ".git", ".local", "dist-release"].includes(name)) continue;
    args.push(name);
  }
  const r = spawnSync("tar", args, { stdio: "inherit", shell: true });
  return r.status === 0;
}

function tryPs() {
  const ps = `
    $src = '${root.replace(/'/g, "''")}'
    $dst = '${outZip.replace(/'/g, "''")}'
    if (Test-Path $dst) { Remove-Item $dst -Force }
    $items = Get-ChildItem $src -Force | Where-Object {
      $_.Name -notin @('node_modules','.git','.local','dist-release','.config')
    }
    Compress-Archive -Path ($items.FullName) -DestinationPath $dst -CompressionLevel Optimal
  `;
  const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], { stdio: "inherit" });
  return r.status === 0;
}

const ok = tryTar() || tryPs();
if (!ok) {
  console.error("Failed to create zip (need tar or PowerShell Compress-Archive)");
  process.exit(1);
}
const mb = (fs.statSync(outZip).size / (1024 * 1024)).toFixed(1);
console.log(`OK ${outZip} (${mb} MB)`);
console.log("Deploy from this tree or extract zip and follow docs/FLEET_DEPLOY.md");
