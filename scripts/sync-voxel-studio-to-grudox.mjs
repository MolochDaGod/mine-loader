/**
 * Copy built Voxel Studio SPA into GRUDOX dist/studio (and vendor src mirror).
 *
 * Env:
 *   GRUDOX_ROOT  default F:\GitHub\grudox (or sibling ../grudox)
 *
 * Usage:
 *   node scripts/build-voxel-studio-grudox.mjs
 *   node scripts/sync-voxel-studio-to-grudox.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const studioDist = path.join(root, "artifacts", "voxel-studio", "dist", "public");
const studioSrc = path.join(root, "artifacts", "voxel-studio");

const grudoxRoot =
  process.env.GRUDOX_ROOT ||
  (fs.existsSync(path.join(root, "..", "grudox"))
    ? path.join(root, "..", "grudox")
    : "F:\\GitHub\\grudox");

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === "dist" || ent.name === ".local") continue;
    const s = path.join(src, ent.name);
    const d = path.join(dest, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(studioDist)) {
  console.error("[sync] missing build output:", studioDist);
  console.error("  Run: node scripts/build-voxel-studio-grudox.mjs");
  process.exit(1);
}

const distStudio = path.join(grudoxRoot, "dist", "studio");
const vendorStudio = path.join(
  grudoxRoot,
  "vendor",
  "creative-sandbox-engine",
  "artifacts",
  "voxel-studio",
);

console.log("[sync] GRUDOX_ROOT =", grudoxRoot);
rmrf(distStudio);
copyDir(studioDist, distStudio);
console.log("[sync] wrote", distStudio);

// Vendor full source (no dist) for agents / rebuilds
rmrf(vendorStudio);
copyDir(studioSrc, vendorStudio);
// Drop heavy design-reference if somehow present
const dr = path.join(vendorStudio, "design-reference");
if (fs.existsSync(dr)) rmrf(dr);
console.log("[sync] wrote vendor", vendorStudio);
console.log("[sync] live URL: https://grudox.grudge-studio.com/studio/");
