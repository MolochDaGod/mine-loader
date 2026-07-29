/**
 * Verify complete scaled world fleet: local stamp + optional live SPA/CDN.
 *
 *   node scripts/verify-world-fleet.mjs
 *   node scripts/verify-world-fleet.mjs --live
 *   node scripts/verify-world-fleet.mjs --spa https://mine-loader.vercel.app
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STAMP = path.join(
  ROOT,
  "artifacts/voxelcraft/public/assets/islands/world_deploy_stamp.json",
);
const LIVE = process.argv.includes("--live");
const spaArg = process.argv.indexOf("--spa");
const SPA =
  spaArg >= 0
    ? process.argv[spaArg + 1]
    : "https://mine-loader.vercel.app";
const CDN = "https://assets.grudge-studio.com";
const API = "https://mine-loader-api-production.up.railway.app";

function fail(msg) {
  console.error("FAIL:", msg);
  process.exitCode = 1;
}

async function main() {
  if (!fs.existsSync(STAMP)) {
    fail(`missing local stamp — run: node scripts/deploy-world-fleet.mjs --skip-upload`);
    return;
  }
  const stamp = JSON.parse(fs.readFileSync(STAMP, "utf8"));
  console.log("local stamp", stamp.version, "complete=", stamp.completeness.ok);
  if (!stamp.completeness.ok) {
    fail("incomplete fleet: " + (stamp.completeness.missing || []).join(", "));
  }
  if (stamp.scale?.humanHeightM !== 1.8) {
    fail("scale.humanHeightM must be 1.8");
  }
  if (stamp.scale?.unit !== "m") {
    fail("scale.unit must be m");
  }

  if (!LIVE && spaArg < 0) {
    console.log("local OK (pass --live to probe production)");
    return;
  }

  console.log("\n=== live probes ===");
  try {
    const ssot = await (await fetch(`${API}/api/ssot`, { cache: "no-store" })).json();
    console.log("SSOT worldFleet=", ssot.version?.worldFleet, "catalog=", ssot.version?.assetCatalog);
    if (!ssot.cache || !ssot.worlds) {
      fail("SSOT missing cache/worlds contracts — redeploy API");
    }
  } catch (e) {
    fail("SSOT fetch: " + e.message);
  }

  for (const u of [
    `${SPA}/assets/islands/world_deploy_stamp.json`,
    `${CDN}/models/islands/world-fleet/pirate_test_island.glb`,
  ]) {
    try {
      const res = await fetch(u, { method: "HEAD", cache: "no-store" });
      console.log(res.ok ? "OK" : "FAIL", res.status, u, res.headers.get("cache-control") || "");
      if (!res.ok) fail(u);
    } catch (e) {
      fail(u + " " + e.message);
    }
  }

  if (!process.exitCode) console.log("\nverify OK");
}

main();
