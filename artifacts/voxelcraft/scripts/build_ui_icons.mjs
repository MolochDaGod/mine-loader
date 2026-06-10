// One-off: slice the four ornate gold-framed RPG icon SHEETS (in attached_assets/)
// into individual icon PNGs under public/assets/ui-icons/, used by the in-game UI
// (GameIcon component + uiIcons catalog). Mirrors build_pixel_tools.mjs in spirit:
// a sharp-based offline asset pipeline, run once, outputs committed.
//
// Each sheet is 1254x1254, a 5x5 grid of 25 labeled icons (100 total). Each cell
// holds a 3D icon inside a gold frame, with a printed text label in the lower
// interior. We crop each cell to the frame, then ERASE the label band (detected
// per-cell as the lowest run of bright text rows) by filling it with the cell's
// own dark interior colour — so frames stay intact and labels are removed.
//
// Usage (run from the repo root):
//   node artifacts/voxelcraft/scripts/build_ui_icons.mjs
// Writes:  artifacts/voxelcraft/public/assets/ui-icons/<slug>.png
import fs from "node:fs";
import sharp from "sharp";

const ASSETS = "attached_assets";
const OUT_DIR = "artifacts/voxelcraft/public/assets/ui-icons";
fs.mkdirSync(OUT_DIR, { recursive: true });

const N = 5; // 5x5 grid
const S = 1254; // sheet is SxS
const cf = S / N; // 250.8 px per cell (fractional — round per boundary)
const OUT_MAX = 128; // resize longest side to this (crisp at HUD scale, lean bundle)

// Row-major label lists per sheet (left->right, top->bottom).
const SHEETS = [
  {
    file: "19eb007dc1eb8_1781079006536.png",
    labels: [
      "Attack", "Move", "Stop", "Patrol", "Hold",
      "Build", "Inventory", "Defend", "Retreat", "Charge",
      "Guard", "Explore", "Harvest", "Trade", "Repair",
      "Scout", "Ambush", "Siege", "Rally", "Disband",
      "Loot", "Equip", "Unequip", "Rest", "Pray",
    ],
  },
  {
    file: "19eafe668901f_1781079011478.png",
    labels: [
      "Animator", "Skill VFX Lab", "Parkour", "Physics", "Foot Planting",
      "Anim Test", "Gear Trial", "Camera", "AI Worker", "Movement Pad",
      "Action Bar", "HUD Settings", "Building Kit", "Weapon Mesh", "Animation Editor",
      "VFX Editor", "Draggable Dock", "Resizable Panel", "Skill Slot", "Combat Pad",
      "Loadout Card", "World Editor", "Clip Library", "Asset Manager", "Scriptable Skills",
    ],
  },
  {
    file: "19eb096e74bf8_1781079152618.png",
    labels: [
      "Mine Shaft", "Load Cart", "Drill Head", "Dynamite", "Support Beam",
      "Ore Vein", "Boss Fight", "Co-op Party", "PvP Toggle", "Mission Log",
      "Projectile Launcher", "AOE Blast", "Custom Hotkey", "Item Creator", "Movement Pad",
      "Boss Editor", "World Sync", "Damage Log", "Resource Truck", "Safety Gear",
      "Explosive Charge", "Elevator Winch", "Survey Map", "Cave In", "Victory Haul",
    ],
  },
  {
    file: "19eb098df37dd_1781080642379.png",
    labels: [
      "Stone Block", "Dirt Block", "Iron Ore", "Gold Ore", "Coal Vein",
      "Diamond Chunk", "Wooden Pickaxe", "Iron Shovel", "Dynamite Stick", "Support Beam",
      "Lantern", "Rail Track", "Minecart", "Elevator Winch", "Drill Head",
      "Explosive Barrel", "Ore Crate", "Safety Helmet", "Survey Map", "Boss Core",
      "Treasure Chest", "Health Pack", "Ammo Crate", "Victory Trophy", "Cave Mushroom",
    ],
  },
];

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

async function processSheet(sheet, used, manifest) {
  const src = `${ASSETS}/${sheet.file}`;
  const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const px = (x, y) => {
    const i = (y * S + x) * ch;
    return [data[i], data[i + 1], data[i + 2]];
  };
  // darkest of a few reliably-interior corner spots (avoids the lit icon centre)
  const darkSample = (L, T) => {
    const pts = [
      [L + 28, T + 42], [L + 222, T + 42],
      [L + 28, T + 150], [L + 222, T + 150],
    ];
    let best = [20, 20, 24], bs = 1e9;
    for (const [x, y] of pts) {
      const [r, g, b] = px(x, y);
      const s = r + g + b;
      if (s < bs) { bs = s; best = [r, g, b]; }
    }
    return best;
  };

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const idx = row * N + col;
      const label = sheet.labels[idx];
      let key = slug(label);
      if (used.has(key)) {
        let n = 2;
        while (used.has(`${key}-${n}`)) n++;
        key = `${key}-${n}`;
      }
      used.add(key);

      const L = Math.round(col * cf), T = Math.round(row * cf);
      const R = Math.round((col + 1) * cf), B = Math.round((row + 1) * cf);
      const insetX = 13, insetTop = 16, insetBot = 1;
      const fx = L + insetX, fy = T + insetTop;
      const fw = (R - insetX) - (L + insetX);
      const fh = (B - insetBot) - (T + insetTop);

      // detect label band: lowest contiguous run of bright (text) rows
      let bands = [], cur = null;
      for (let y = T + 150; y < B - 8; y++) {
        let w = 0;
        for (let x = L + 14; x < R - 14; x++) {
          const [r, g, b] = px(x, y);
          if (r > 170 && g > 168 && b > 150) w++;
        }
        const yr = y - T;
        if (w >= 6) { if (!cur) cur = [yr, yr]; else cur[1] = yr; }
        else if (cur) { bands.push(cur); cur = null; }
      }
      if (cur) bands.push(cur);
      // merge bands separated by small gaps (label text + frame slivers/descenders),
      // then pick the tallest merged run — that's the printed label, not a stray
      // bright highlight on the gold border.
      const merged = [];
      for (const b of bands) {
        const last = merged[merged.length - 1];
        if (last && b[0] - last[1] <= 12) last[1] = b[1];
        else merged.push([b[0], b[1]]);
      }
      let band = null;
      for (const b of merged) {
        if (!band || b[1] - b[0] > band[1] - band[0]) band = b;
      }

      let comp = await sharp(src)
        .extract({ left: fx, top: fy, width: fw, height: fh })
        .png()
        .toBuffer();

      if (band) {
        const [bt] = band;
        const fillTopCrop = Math.max(0, bt - 8 - insetTop);
        const borderTopCell = 239; // keep gold bottom border (below this) intact
        const fillBotCrop = Math.min(fh, borderTopCell - insetTop);
        const cropH = Math.max(0, fillBotCrop - fillTopCrop);
        if (cropH > 0) {
          const [r, g, b] = darkSample(L, T);
          const rect = Buffer.from(
            `<svg width="${fw}" height="${fh}"><rect x="5" y="${fillTopCrop}" width="${fw - 10}" height="${cropH}" rx="6" fill="rgb(${r},${g},${b})"/></svg>`,
          );
          comp = await sharp(comp)
            .composite([{ input: rect, top: 0, left: 0 }])
            .png()
            .toBuffer();
        }
      }

      await sharp(comp)
        .resize(OUT_MAX, OUT_MAX, { fit: "inside", withoutEnlargement: true })
        .png()
        .toFile(`${OUT_DIR}/${key}.png`);

      manifest.push(key);
    }
  }
}

const used = new Set();
const manifest = [];
for (const sheet of SHEETS) await processSheet(sheet, used, manifest);
fs.writeFileSync(`${OUT_DIR}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote ${manifest.length} icons to ${OUT_DIR}`);
console.log(manifest.join(", "));
