// One-off offline pipeline: slice the TEN 5x5 block-icon SHEETS (in attached_assets/)
// into individual block icons + derived in-world face textures, and emit a generated
// catalog data module. Mirrors build_ui_icons.mjs in spirit (sharp-based, run once,
// outputs committed).
//
// Each sheet is 1254x1254 — a 5x5 grid of 25 labeled block icons (250 total). Each
// cell holds a 3D isometric block icon inside a frame with a printed label band at the
// bottom. We crop a centered SQUARE from each cell that captures the block but excludes
// the frame edges and the label band (no risky text-detection — a fixed crop is robust
// across all ten frame styles).
//
// Outputs:
//   public/assets/block-icons/<id>.png      — 128px inventory/palette icons
//   public/assets/blocks/catalog_atlas.png  — 16-col grid of 64px face textures
//   src/lib/blockCatalogData.ts             — generated BLOCK_CATALOG (id/name/category)
//
// Usage (from repo root):  node artifacts/voxelcraft/scripts/build_block_icons.mjs
import fs from "node:fs";
import sharp from "sharp";

const ASSETS = "attached_assets";
const ICON_DIR = "artifacts/voxelcraft/public/assets/block-icons";
const ATLAS_PATH = "artifacts/voxelcraft/public/assets/blocks/catalog_atlas.png";
const DATA_PATH = "artifacts/voxelcraft/src/lib/blockCatalogData.ts";
fs.mkdirSync(ICON_DIR, { recursive: true });

const N = 5; // 5x5 grid
const S = 1254; // sheet is SxS
const cf = S / N; // 250.8 px per cell
const ICON_OUT = 128; // inventory/palette icon size
const TILE = 64; // packed face-texture tile size
const COLS = 16; // catalog atlas columns

// Row-major label lists per sheet (left->right, top->bottom) + a category per sheet.
const SHEETS = [
  {
    file: "19eb1228a3994_1781088587550.png",
    category: "Utility Cores",
    labels: [
      "Acoustic Dampener Block", "Bio-Shield Block", "Cryo-Core Block", "Data Replicator Block", "Energy Barrier Block",
      "Excavator Claw Block", "Fuel Cell Array Block", "Graviton Stabilizer Block", "Hazard Sensor Block", "Ion Shield Block",
      "Laser Drill Block", "Magnetic Clamp Block", "Nano-Recycler Block", "Ore Scanner Block", "Plasma Core Block",
      "Quantum Stabilizer Block", "Radiation Filter Block", "Resource Compressor Block", "Seismic Anchor Block", "Shield Projector Block",
      "Telemetry Beacon Block", "Thermal Vent Block", "Victory Pylon Block", "Warning Pylon Block", "Zero-G Field Block",
    ],
  },
  {
    file: "19eb1212fc5cc_1781088591645.png",
    category: "Reactor Cores",
    labels: [
      "Anti-Gravity Generator Block", "Bio-Reactor Core Block", "Cryogenic Vault Block", "Data Core Block", "Energy Converter Block",
      "Excavation Drill Block", "Fuel Injector Block", "Gravity Anchor Block", "Hazard Beacon Block", "Ion Cannon Block",
      "Laser Turret Block", "Magnetic Lift Block", "Nano-Furnace Block", "Ore Compressor Block", "Plasma Cannon Block",
      "Quantum Vault Block", "Radiation Shield Block", "Resource Refiner Block", "Seismic Sensor Block", "Shield Generator Block",
      "Teleporter Beacon Block", "Thermal Reactor Block", "Victory Trophy Block", "Warning Beacon Block", "Zero-Point Core Block",
    ],
  },
  {
    file: "19eb11fc92fed_1781088595154.png",
    category: "Containment Labs",
    labels: [
      "Anti-Matter Containment Block", "Graviton Core Block", "Ion Thruster Block", "Magnetic Shield Block", "Neutron Accelerator Block",
      "Plasma Forge Block", "Quantum Entangler Block", "Radiation Shield Block", "Sonar Array Block", "Thermal Vent Block",
      "Bio-Lab Block", "Cryo Storage Block", "Decontamination Unit", "Excavator Base Block", "Fuel Depot Block",
      "Gravity Well Block", "Hazard Containment Block", "Mining Beacon Block", "Nano-Assembler Block", "Ore Smelter Block",
      "Power Junction Block", "Resource Vault Block", "Safety Lock Block", "Victory Monument Block", "Warning Pylon Block",
    ],
  },
  {
    file: "19eb11ee17058_1781088599134.png",
    category: "Mining Rigs",
    labels: [
      "Shock Absorber Block", "Laser Cutter Module", "Fuel Cell Block", "Navigation Beacon", "Armor Plating Block",
      "Drill Extension Arm", "Survey Drone Dock", "Excavation Claw Block", "Safety Barrier Block", "Repair Station Block",
      "Seismic Charge Block", "Gravity Stabilizer Block", "Power Relay Node", "Ore Sorter Block", "Coolant Pump Block",
      "Telemetry Tower Block", "Resource Compressor", "Hazard Shield Block", "Victory Gate Block", "Emergency Beacon Block",
      "Fusion Injector Block", "Nano-Forge Block", "Data Archive Block", "Mining Rig Base", "Trophy Stand Block",
    ],
  },
  {
    file: "19eb11df40653_1781088602521.png",
    category: "Industrial",
    labels: [
      "Quantum Stabilizer Block", "Fusion Core Housing", "Plasma Vent Block", "Nano-Repair Station", "Gravity Field Generator",
      "Ore Processing Unit", "Smelting Crucible", "Coolant Reservoir", "Power Distributor", "Data Hub Block",
      "Reinforced Blast Door", "Mining Laser Array", "Waste Compactor", "Seismic Monitor", "Resource Refinery Block",
      "Escape Pod Block", "Oxygen Generator", "Explosive Charge Block", "Drill Head Motor", "Victory Platform Block",
      "Boss Arena Pillar", "Hazard Barrier Block", "Reinforced Cargo Lift", "Processing Terminal", "Energy Capacitor Cell",
    ],
  },
  {
    file: "19eb11d2e16ac_1781088606537.png",
    category: "Heavy Machinery",
    labels: [
      "Reinforced Titanium Block", "Quantum Core", "Fusion Reactor Block", "Plasma Shield Generator", "Nano-Fiber Wall",
      "Hydraulic Press Block", "Ore Crusher Module", "Smelter Furnace", "Cooling Radiator", "Power Transformer",
      "Anti-Gravity Platform", "Teleporter Pad", "Magnetic Rail Block", "Seismic Amplifier", "Resource Scanner",
      "Emergency Escape Hatch", "Oxygen Recycler", "Mining Charge Block", "Drill Motor Block", "Victory Trophy Core",
      "Boss Arena Floor", "Hazard Warning Panel", "Reinforced Cargo Door", "Data Processing Unit", "Energy Storage Cell",
    ],
  },
  {
    file: "19eb11c50e943_1781088609905.png",
    category: "Structural Tech",
    labels: [
      "Bedrock Core", "Plasma Conduit", "Nano-Steel Plate", "Bio-Reactor Block", "Seismic Stabilizer",
      "Energy Relay", "Alloy Frame", "Vent Shaft", "Storage Silo", "Control Panel Block",
      "Heavy Duty Door", "Mining Laser Emitter", "Waste Disposal Unit", "Coolant Tank", "Radar Dish Block",
      "Ore Refinery Module", "Structural Beam", "Emergency Light Block", "Drill Stabilizer", "Cargo Lift Block",
      "Boss Gate Core", "Victory Podium", "Hazard Barrier", "Power Junction", "Resource Silo",
    ],
  },
  {
    file: "19eb11b0becb7_1781088613365.png",
    category: "Ruins & Relics",
    labels: [
      "Deepslate Brick", "Blue Crystal Block", "Rusty Metal Plate", "Reinforced Glass", "Warning Sign Block",
      "Mossy Rail", "Flooded Floor Tile", "Collapsed Rock", "Survey Beacon", "Lantern Post",
      "Broken Pipe", "Corroded Steel", "Polished Obsidian", "Ancient Runestone", "Glowing Fungus Block",
      "Pressurized Tank", "Magnetic Core", "Seismic Sensor Block", "Drill Bit Fragment", "Cargo Crate",
      "Victory Flag Block", "Hazard Zone Marker", "Oxygen Tank Block", "Mining Cart Rail", "Treasure Vault Core",
    ],
  },
  {
    file: "19eb11a4f7f3b_1781088616898.png",
    category: "Stone & Crystal",
    labels: [
      "Sandstone Wall", "Limestone Slab", "Marble Pillar", "Slate Tile", "Basalt Rock",
      "Silver Ore Vein", "Platinum Chunk", "Mithril Block", "Crystal Cluster", "Quartz Deposit",
      "Wooden Support", "Metal Grating", "Rusty Pipe", "Hydraulic Cylinder", "Power Conduit",
      "Lava Flow Block", "Frozen Soil", "Muddy Terrain", "Mossy Stone", "Cracked Bedrock",
      "Data Terminal Block", "Reinforced Door", "Mining Drill Head Block", "Treasure Chest Block", "Boss Arena Core",
    ],
  },
  {
    file: "19eb11985c9b2_1781088621014.png",
    category: "Ores & Minerals",
    labels: [
      "Granite Ore", "Iron Vein", "Copper Chunk", "Coal Seam", "Titanium Block",
      "Obsidian Shard", "Glowstone Crystal", "Reinforced Concrete", "Steel Beam", "Explosive Crate",
      "Cave Dirt", "Support Pillar", "Rail Track", "Floodlight", "Ventilation Duct",
      "Gold Nugget Ore", "Uranium Core", "Diamond Vein", "Magma Rock", "Ice Deposit",
      "Ancient Relic", "Hardened Plating", "Sensor Array", "Power Core", "Victory Trophy Block",
    ],
  },
];

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Auto-detect the cube's bottom edge inside a cell so the crop ends ABOVE the
// printed label band — whose height varies across sheets (some labels wrap to
// TWO lines, pushing the band up to ~67% of the cell, e.g. the Mining Rigs
// sheet). A fixed crop can't satisfy both one- and two-line sheets, so we read a
// vertical brightness row-profile of the cell's central column: the cube is a
// bright blob near the top, below it a dark gap, then the bright label text. We
// scan down from the cell's upper-middle and stop at the first SUSTAINED dark
// gap (the cube/label divide). Returns a fraction of cellH, clamped to a safe
// band so a detection miss can never reach into a two-line label.
function detectCubeBottomFrac(raw, sw, sc, L, T, cellW, cellH) {
  const xlo = L + Math.floor(cellW * 0.18);
  const xhi = L + Math.ceil(cellW * 0.82);
  const prof = new Array(cellH).fill(0);
  for (let y = 0; y < cellH; y++) {
    let s = 0;
    let c = 0;
    const ay = T + y;
    for (let x = xlo; x < xhi; x++) {
      const i = (ay * sw + x) * sc;
      const v = Math.max(raw[i], raw[i + 1], raw[i + 2]);
      s += v;
      c++;
    }
    prof[y] = s / c;
  }
  const sorted = [...prof].sort((a, b) => a - b);
  const bg = sorted[Math.floor(sorted.length * 0.1)];
  const maxB = sorted[sorted.length - 1];
  const thr = bg + 0.18 * (maxB - bg);
  const run = Math.max(3, Math.floor(cellH * 0.035));
  const start = Math.floor(cellH * 0.42);
  const limit = Math.floor(cellH * 0.85);
  let botY = -1;
  for (let y = start; y < limit; y++) {
    if (prof[y] < thr) {
      let ok = true;
      for (let k = 0; k < run && y + k < cellH; k++) {
        if (prof[y + k] >= thr) {
          ok = false;
          break;
        }
      }
      if (ok) {
        botY = y;
        break;
      }
    }
  }
  // Fallback 0.66 (safe even on two-line sheets, where labels start ~0.67).
  const frac = botY < 0 ? 0.66 : botY / cellH;
  return { frac: Math.min(0.8, Math.max(0.55, frac)), detected: botY >= 0 };
}

const used = new Set();
const catalog = []; // { id, name, category }
const tiles = []; // { input: Buffer, left, top }
const missed = []; // cells where auto-detect fell back (for QA surfacing)

let index = 0;
for (const sheet of SHEETS) {
  const src = `${ASSETS}/${sheet.file}`;
  // Decode the sheet to raw pixels once for the label-band auto-detect.
  const { data: sheetRaw, info: sheetInfo } = await sharp(src)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const SW = sheetInfo.width;
  const SC = sheetInfo.channels;
  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const label = sheet.labels[row * N + col];
      let id = slug(label);
      if (used.has(id)) {
        let n = 2;
        while (used.has(`${id}-${n}`)) n++;
        id = `${id}-${n}`;
      }
      used.add(id);

      const L = Math.round(col * cf);
      const T = Math.round(row * cf);
      const cellW = Math.round((col + 1) * cf) - L;
      const cellH = Math.round((row + 1) * cf) - T;

      // Centered square that captures the cube but drops the frame + label band.
      // The bottom edge is auto-detected per cell (label-band height varies by
      // sheet); the top is a fixed 10% inset (the frame's top edge).
      const { frac: botFrac, detected } = detectCubeBottomFrac(
        sheetRaw,
        SW,
        SC,
        L,
        T,
        cellW,
        cellH,
      );
      if (!detected) missed.push(`${sheet.category}/${id}`);
      const topFrac = 0.1;
      let side = Math.round(cellH * (botFrac - topFrac));
      side = Math.min(side, Math.round(cellW * 0.82));
      const left = L + Math.round((cellW - side) / 2);
      const top = T + Math.round(cellH * topFrac);

      const square = await sharp(src)
        .extract({ left, top, width: side, height: side })
        .png()
        .toBuffer();

      // 128px inventory/palette icon
      await sharp(square)
        .resize(ICON_OUT, ICON_OUT, { fit: "cover" })
        .png({ compressionLevel: 9 })
        .toFile(`${ICON_DIR}/${id}.png`);

      // 64px face texture (center crop of the block body) → atlas tile
      const inner = Math.round(side * 0.56);
      const innerOff = Math.round((side - inner) / 2);
      const faceTile = await sharp(square)
        .extract({ left: innerOff, top: innerOff, width: inner, height: inner })
        .resize(TILE, TILE, { fit: "fill" })
        .png()
        .toBuffer();

      const ac = index % COLS;
      const ar = Math.floor(index / COLS);
      tiles.push({ input: faceTile, left: ac * TILE, top: ar * TILE });

      catalog.push({ id, name: label, category: sheet.category });
      index += 1;
    }
  }
}

// Pack the catalog atlas (16 cols × however many rows it takes).
const rows = Math.ceil(index / COLS);
await sharp({
  create: {
    width: COLS * TILE,
    height: rows * TILE,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite(tiles)
  .png({ compressionLevel: 9 })
  .toFile(ATLAS_PATH);

// Emit the generated TS data module.
const body =
  `// AUTO-GENERATED by artifacts/voxelcraft/scripts/build_block_icons.mjs — do not edit.\n` +
  `// Run \`node artifacts/voxelcraft/scripts/build_block_icons.mjs\` to regenerate.\n` +
  `export interface CatalogBlock {\n  id: string;\n  name: string;\n  category: string;\n}\n\n` +
  `/** Columns in public/assets/blocks/catalog_atlas.png (index order = BLOCK_CATALOG order). */\n` +
  `export const CATALOG_ATLAS_COLS = ${COLS};\n` +
  `/** Pixel size of each face tile in catalog_atlas.png. */\n` +
  `export const CATALOG_TILE = ${TILE};\n\n` +
  `export const BLOCK_CATALOG: CatalogBlock[] = [\n` +
  catalog
    .map(
      (b) =>
        `  { id: ${JSON.stringify(b.id)}, name: ${JSON.stringify(b.name)}, category: ${JSON.stringify(b.category)} },`,
    )
    .join("\n") +
  `\n];\n`;
fs.writeFileSync(DATA_PATH, body);

if (missed.length) {
  console.log(
    `auto-detect fell back to default crop for ${missed.length} cell(s): ${missed.join(", ")}`,
  );
}
console.log(`wrote ${index} block icons to ${ICON_DIR}`);
console.log(`wrote catalog atlas ${COLS}x${rows} (${TILE}px tiles) to ${ATLAS_PATH}`);
console.log(`wrote ${DATA_PATH}`);
