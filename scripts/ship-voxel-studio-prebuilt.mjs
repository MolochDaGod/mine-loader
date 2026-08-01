/**
 * Ship zip prebuilt SPA into GRUDOX dist/studio with BASE_PATH=/studio/ rewrites.
 *
 * Use when local `vite build` OOMs (large Tailwind/lightningcss + Studio engine).
 *
 * Env:
 *   PREBUILT_DIST  default D:\Games\Models\voxel-studio\dist\public
 *   GRUDOX_ROOT    default F:\GitHub\grudox or sibling ../grudox
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prebuilt =
  process.env.PREBUILT_DIST ||
  "D:\\Games\\Models\\voxel-studio\\dist\\public";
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
    const s = path.join(src, ent.name);
    const d = path.join(dest, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(prebuilt)) {
  console.error("[ship-prebuilt] missing:", prebuilt);
  console.error("  Unzip D:\\Games\\Models\\voxel-studio.zip first");
  process.exit(1);
}

const dest = path.join(grudoxRoot, "dist", "studio");
console.log("[ship-prebuilt] from", prebuilt);
console.log("[ship-prebuilt] to  ", dest);
rmrf(dest);
copyDir(prebuilt, dest);

const indexPath = path.join(dest, "index.html");
let html = fs.readFileSync(indexPath, "utf8");
html = html
  .replace(/href="\//g, 'href="/studio/')
  .replace(/src="\//g, 'src="/studio/')
  .replace(/content="\/brand\//g, 'content="/studio/brand/')
  .replace(
    /<title>VoxelForge Studio<\/title>/,
    "<title>Voxel Studio · GRUDOX</title>",
  );
const inject = `
    <meta name="grudge-app" content="voxel-studio" />
    <meta name="grudge-fleet" content="mine,blox,grudox" />
    <script>
      window.__GRUDGE_VOXEL_STUDIO__ = {
        base: "/studio/",
        mine: "https://mine.grudge-studio.com",
        blox: "https://blox.grudge-studio.com",
        grudox: "https://grudox.grudge-studio.com",
        studio: "https://grudox.grudge-studio.com/studio/"
      };
    </script>`;
html = html.replace(/<\/head>/i, `${inject}\n  </head>`);
fs.writeFileSync(indexPath, html, "utf8");

const assetsDir = path.join(dest, "assets");
let n = 0;
if (fs.existsSync(assetsDir)) {
  for (const name of fs.readdirSync(assetsDir)) {
    if (!name.endsWith(".js")) continue;
    const fp = path.join(assetsDir, name);
    let t = fs.readFileSync(fp, "utf8");
    const orig = t;
    t = t.replace(/(?<![a-zA-Z0-9:])\/assets\//g, "/studio/assets/");
    t = t.replace(/(?<![a-zA-Z0-9:])\/brand\//g, "/studio/brand/");
    if (t !== orig) {
      fs.writeFileSync(fp, t, "utf8");
      n++;
    }
  }
}

console.log("[ship-prebuilt] rewrote", n, "js files");
console.log("[ship-prebuilt] live → https://grudox.grudge-studio.com/studio/");
console.log("[ship-prebuilt] next: cd", grudoxRoot, "&& vercel --prod --yes");
