// Offline generator: walk the bundled asset library and record every file's
// byte size into `src/assetSizes.generated.json`, keyed by its path relative to
// the assets root (e.g. "animals/Pig.glb", "block-icons/iron-vein.png"). The
// public asset-distribution API reads this committed map so it can report a real
// `sizeBytes` without stat-ing the filesystem at runtime (the api-server can't
// reliably reach the frontend's bundled assets in production).
//
// Re-run whenever asset files are added/changed:
//   node lib/asset-catalog/scripts/build_asset_sizes.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const ASSETS_ROOT = path.join(repoRoot, "artifacts", "voxelcraft", "public", "assets");
const OUT = path.join(here, "..", "src", "assetSizes.generated.json");

if (!fs.existsSync(ASSETS_ROOT)) {
  throw new Error(`Assets root not found: ${ASSETS_ROOT}`);
}

/** @type {Record<string, number>} */
const sizes = {};

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      const rel = path.relative(ASSETS_ROOT, full).split(path.sep).join("/");
      sizes[rel] = fs.statSync(full).size;
    }
  }
}

walk(ASSETS_ROOT);

const sorted = Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(OUT, JSON.stringify(sorted, null, 2) + "\n");
console.log(`wrote ${Object.keys(sorted).length} asset sizes -> ${path.relative(repoRoot, OUT)}`);
