// Offline asset pipeline: derive the per-block Codex thumbnails from the SINGLE
// source of truth for block imagery — the in-world face atlas
// (public/assets/blocks/catalog_atlas.png).
//
// Why this is single-sourced (no drift): the voxel engine slices catalog_atlas
// at runtime to paint a block's face when it is placed/mined in the world
// (voxelEngine.ts ensureCatalogAtlas/catalogTileTex). This script slices the
// EXACT same tiles offline to produce the Codex thumbnails. Both the in-world
// face and the Codex icon therefore come from one image, so what a player mines
// always matches what the Codex shows — sand reads as sand, brick as brick.
//
// (Provenance: catalog_atlas.png + blockCatalogData.ts were originally sliced
// from ten 5x5 sci-fi block sheets; the per-block icons used to be a SECOND,
// framed-isometric crop of those same sheets, which is what made the Codex drift
// from the in-world look. That isometric crop is gone — the atlas is now the
// committed source. See git history for the original sheet-slicer.)
//
// Inputs  (committed, the source of truth):
//   public/assets/blocks/catalog_atlas.png  — COLS-wide grid of TILE-px faces
//   src/lib/blockCatalogData.ts             — ordered ids + CATALOG_ATLAS_COLS/TILE
// Output:
//   public/assets/block-icons/<id>.png      — ICON_OUT-px Codex thumbnail per block
//
// Usage (from repo root):  node artifacts/voxelcraft/scripts/build_block_icons.mjs
import fs from "node:fs";
import sharp from "sharp";

const ICON_DIR = "artifacts/voxelcraft/public/assets/block-icons";
const ATLAS_PATH = "artifacts/voxelcraft/public/assets/blocks/catalog_atlas.png";
const DATA_PATH = "artifacts/voxelcraft/src/lib/blockCatalogData.ts";
const ICON_OUT = 128; // Codex thumbnail size

if (!fs.existsSync(ATLAS_PATH)) {
  throw new Error(`Missing source atlas ${ATLAS_PATH} (the single source of block faces)`);
}
if (!fs.existsSync(DATA_PATH)) {
  throw new Error(`Missing ${DATA_PATH} (block id order + atlas dimensions)`);
}

// Read the ordered block ids + atlas geometry straight from the generated data
// module so the icon order can never drift from the atlas packing order.
const data = fs.readFileSync(DATA_PATH, "utf8");
const colsM = data.match(/CATALOG_ATLAS_COLS\s*=\s*(\d+)/);
const tileM = data.match(/CATALOG_TILE\s*=\s*(\d+)/);
if (!colsM || !tileM) {
  throw new Error("Could not read CATALOG_ATLAS_COLS / CATALOG_TILE from blockCatalogData.ts");
}
const COLS = Number(colsM[1]);
const TILE = Number(tileM[1]);
const ids = [...data.matchAll(/id:\s*"([^"]+)"/g)].map((m) => m[1]);
if (ids.length === 0) throw new Error("No block ids found in blockCatalogData.ts");

fs.mkdirSync(ICON_DIR, { recursive: true });

// Decode the atlas once to raw pixels, then slice per-block tiles from it.
const { data: atlasRaw, info } = await sharp(ATLAS_PATH)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const AW = info.width;
const channels = info.channels;

let written = 0;
for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  const left = col * TILE;
  const top = row * TILE;

  // Extract the TILE-px face tile (the exact pixels the engine paints in-world),
  // then upscale to the Codex thumbnail size with NEAREST so it matches the
  // engine's NearestFilter look (crisp, blocky face — never a framed isometric
  // render).
  const tile = await sharp(atlasRaw, {
    raw: { width: AW, height: info.height, channels },
  })
    .extract({ left, top, width: TILE, height: TILE })
    .png()
    .toBuffer();

  await sharp(tile)
    .resize(ICON_OUT, ICON_OUT, { kernel: "nearest" })
    .png({ compressionLevel: 9 })
    .toFile(`${ICON_DIR}/${id}.png`);
  written += 1;
}

// Prune any stale icons whose block id is no longer in the catalog so the
// directory stays a 1:1 mirror of the catalog (no orphan/duplicate assets).
const keep = new Set(ids.map((id) => `${id}.png`));
let pruned = 0;
for (const f of fs.readdirSync(ICON_DIR)) {
  if (f.endsWith(".png") && !keep.has(f)) {
    fs.rmSync(`${ICON_DIR}/${f}`);
    pruned += 1;
  }
}

console.log(`wrote ${written} block icons (${ICON_OUT}px) from ${ATLAS_PATH} → ${ICON_DIR}`);
if (pruned) console.log(`pruned ${pruned} stale icon(s) not in the catalog`);
