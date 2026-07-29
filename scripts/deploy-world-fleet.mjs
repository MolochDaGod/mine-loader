/**
 * Deploy complete, SI-scaled world fleet from Mine-Loader.
 *
 * Steps:
 *   1. process-world-fleet (optional — --skip-bake)
 *   2. write_world_deploy_stamp (--strict completeness gate)
 *   3. upload-world-fleet to R2 (optional — --skip-upload / --dry-run)
 *   4. verify CDN HEAD for stamp + key shells
 *
 * Usage (repo root):
 *   node scripts/deploy-world-fleet.mjs
 *   node scripts/deploy-world-fleet.mjs --skip-bake
 *   node scripts/deploy-world-fleet.mjs --skip-upload --verify-only
 *   node scripts/deploy-world-fleet.mjs --dry-run
 *
 * Env:
 *   WORLD_FLEET_VERSION  — override stamp version pushed to Railway SSOT (document only here)
 *   RTS_GRUDGE_ROOT      — for R2 upload script
 *   FLEET_SRC_DIR        — source GLBs for bake
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const VOXEL = path.join(ROOT, "artifacts", "voxelcraft");

const SKIP_BAKE = process.argv.includes("--skip-bake");
const SKIP_UPLOAD = process.argv.includes("--skip-upload");
const VERIFY_ONLY = process.argv.includes("--verify-only");
const DRY = process.argv.includes("--dry-run");
const NO_STRICT = process.argv.includes("--no-strict");

const CDN = "https://assets.grudge-studio.com";
const R2_PREFIX = "models/islands/world-fleet";

function run(cmd, args, opts = {}) {
  console.log(`\n› ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd || ROOT,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (r.status !== 0) {
    console.error(`Command failed (${r.status}): ${cmd}`);
    process.exit(r.status || 1);
  }
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: "HEAD" });
    return { url, ok: res.ok, status: res.status, len: res.headers.get("content-length") };
  } catch (e) {
    return { url, ok: false, status: 0, error: e.message };
  }
}

async function verifyCdn(stamp) {
  const checks = [
    `${CDN}/${R2_PREFIX}/world_fleet_manifest.json`,
    `${CDN}/${R2_PREFIX}/world_deploy_stamp.json`,
    `${CDN}/${R2_PREFIX}/pirate_test_island.glb`,
    `${CDN}/${R2_PREFIX}/sectors/sector_01_home_reef.glb`,
    `${CDN}/${R2_PREFIX}/lobby/lobby_hub_island.glb`,
  ];
  // Prefer stamp shell list when available
  if (stamp?.shells?.length) {
    for (const s of stamp.shells.slice(0, 6)) {
      if (s.r2Key) checks.push(`${CDN}/${s.r2Key}`);
    }
  }
  const uniq = [...new Set(checks)];
  console.log("\n=== CDN verify ===");
  let fail = 0;
  for (const u of uniq) {
    const r = await headOk(u);
    const mark = r.ok ? "OK" : "FAIL";
    if (!r.ok) fail++;
    console.log(`  [${mark}] ${r.status} ${u}${r.len ? ` (${r.len} B)` : ""}`);
  }
  return fail === 0;
}

async function main() {
  if (VERIFY_ONLY) {
    const stampPath = path.join(VOXEL, "public", "assets", "islands", "world_deploy_stamp.json");
    const stamp = fs.existsSync(stampPath)
      ? JSON.parse(fs.readFileSync(stampPath, "utf8"))
      : null;
    const ok = await verifyCdn(stamp);
    process.exit(ok ? 0 : 1);
  }

  if (!SKIP_BAKE) {
    run("pnpm", ["--filter", "@workspace/voxelcraft", "process-world-fleet"], {
      cwd: ROOT,
    });
  } else {
    console.log("Skipping bake (--skip-bake)");
  }

  // Completeness + scale stamp
  run(
    "node",
    [
      "scripts/write_world_deploy_stamp.mjs",
      ...(NO_STRICT ? [] : ["--strict"]),
    ],
    { cwd: VOXEL },
  );

  const stampPath = path.join(VOXEL, "public", "assets", "islands", "world_deploy_stamp.json");
  const stamp = JSON.parse(fs.readFileSync(stampPath, "utf8"));
  console.log("\n=== deploy stamp ===");
  console.log(`  version: ${stamp.version}`);
  console.log(`  contentHash: ${stamp.contentHash}`);
  console.log(`  complete: ${stamp.completeness.ok}`);
  console.log(`  scale: ${stamp.scale.unit} · human ${stamp.scale.humanHeightM} m`);

  if (SKIP_UPLOAD || DRY) {
    if (DRY) console.log("\n[dry-run] would upload world fleet to R2");
    else console.log("\nSkipping upload (--skip-upload)");
  } else {
    run("pnpm", ["--filter", "@workspace/voxelcraft", "upload-world-fleet"], {
      cwd: ROOT,
    });
  }

  // Always try CDN verify (may fail pre-upload)
  const ok = await verifyCdn(stamp);
  console.log("\n=== summary ===");
  console.log(
    JSON.stringify(
      {
        version: stamp.version,
        complete: stamp.completeness.ok,
        cdnOk: ok,
        next: [
          "Set Railway WORLD_FLEET_VERSION=" + stamp.version,
          "Redeploy SPA (Vercel) so stamp ships in /assets/islands/",
          "Clients auto-bust via ?v= epoch from SSOT + stamp",
          "Manual: Settings → Clear asset cache, or ?clearCache=1",
        ],
      },
      null,
      2,
    ),
  );

  if (!stamp.completeness.ok) process.exit(1);
  // CDN may lag; warn but don't hard-fail after successful upload unless --strict-cdn
  if (!ok && process.argv.includes("--strict-cdn")) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
