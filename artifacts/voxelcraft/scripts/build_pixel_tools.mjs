// One-off: build authentic Minecraft-style "extruded pixel" tool GLBs from OUR
// OWN 16x16 pixel-art textures (no Mojang/vanilla textures — every pixel here is
// authored below). Mirrors .local/convert_bbmodel.mjs in spirit: it bakes flat
// geometry + an embedded NEAREST-filtered PNG into a standard binary glTF that
// the engine's existing GLTFLoader path loads like any other tool model.
//
// For each opaque pixel of a tool's 16x16 sprite we emit a front + back quad and
// a side quad on every edge that borders a transparent pixel — i.e. the sprite
// is extruded one "pixel" deep, exactly how Minecraft renders held items. Every
// face's UV maps to that pixel's own texel, so the single embedded texture (our
// art) colours the whole model, including the extruded sides.
//
// Usage (run from the repo root):
//   node artifacts/voxelcraft/scripts/build_pixel_tools.mjs
// Writes:  artifacts/voxelcraft/public/assets/tools/<key>.glb
//          artifacts/voxelcraft/scripts/pixel_tools_src/<key>.png  (source art)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT_DIR = "artifacts/voxelcraft/public/assets/tools";
const SRC_DIR = "artifacts/voxelcraft/scripts/pixel_tools_src";
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(SRC_DIR, { recursive: true });

const SIZE = 16; // texture + sprite grid is 16x16
const DEPTH = 1; // extrusion depth in pixel units

/* ---------- palettes ----------
   Role chars used by the grids:
     M = head main   L = head light   D = head dark
     W = wood main   w = wood dark
     B = dark accent (guard / pommel / binding)  */
const WOOD = { W: "#7a5230", w: "#5e3f24" };
const ACCENT = { B: "#3a3a3a" };
const HEADS = {
  wood: { M: "#a9763f", L: "#c08a4e", D: "#7f5527" },
  stone: { M: "#8f8f8f", L: "#ababab", D: "#6c6c6c" },
  gold: { M: "#f0c33c", L: "#ffe07a", D: "#c39526" },
  diamond: { M: "#4fd6c8", L: "#8af0e6", D: "#34a89c" },
};

function paletteFor(tier) {
  return { ...WOOD, ...ACCENT, ...HEADS[tier] };
}

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ---------- sprite grids ---------- */
function blank() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill("."));
}
const put = (g, x, y, c) => {
  if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) g[y][x] = c;
};

function swordGrid() {
  const g = blank();
  put(g, 8, 0, "L"); // tip
  for (let y = 1; y <= 8; y++) {
    put(g, 7, y, "L");
    put(g, 8, y, "M");
  }
  // crossguard
  put(g, 5, 9, "B");
  put(g, 6, 9, "B");
  put(g, 7, 9, "M");
  put(g, 8, 9, "M");
  put(g, 9, 9, "B");
  put(g, 10, 9, "B");
  // handle
  for (let y = 10; y <= 13; y++) {
    put(g, 7, y, "W");
    put(g, 8, y, "w");
  }
  put(g, 7, 14, "B"); // pommel
  put(g, 8, 14, "B");
  return g;
}

function pickaxeGrid() {
  const g = blank();
  // handle
  for (let y = 5; y <= 15; y++) {
    put(g, 7, y, "W");
    put(g, 8, y, "w");
  }
  // neck connecting head to handle
  for (let y = 2; y <= 4; y++) {
    put(g, 7, y, "M");
    put(g, 8, y, "M");
  }
  // arched double-pointed head
  for (let x = 1; x <= 14; x++) {
    const yy = Math.round(1 + 0.095 * (x - 7.5) * (x - 7.5));
    put(g, x, yy, "L");
    put(g, x, yy + 1, "M");
  }
  return g;
}

function axeGrid() {
  const g = blank();
  // handle (offset to the right)
  for (let y = 4; y <= 15; y++) {
    put(g, 8, y, "W");
    put(g, 9, y, "w");
  }
  // blade body
  for (let y = 2; y <= 7; y++)
    for (let x = 4; x <= 7; x++) put(g, x, y, "M");
  // top highlight
  for (let x = 4; x <= 7; x++) put(g, x, 2, "L");
  // rounded cutting edge on the left
  put(g, 3, 3, "M");
  put(g, 3, 4, "M");
  put(g, 3, 5, "M");
  put(g, 3, 6, "M");
  put(g, 2, 4, "L");
  put(g, 2, 5, "L");
  return g;
}

function shovelGrid() {
  const g = blank();
  // handle
  for (let y = 1; y <= 10; y++) {
    put(g, 7, y, "W");
    put(g, 8, y, "w");
  }
  // spade blade
  for (let x = 6; x <= 9; x++) put(g, x, 11, "M");
  for (let x = 5; x <= 10; x++) {
    put(g, x, 12, "M");
    put(g, x, 13, "M");
  }
  for (let x = 6; x <= 9; x++) put(g, x, 14, "M");
  put(g, 7, 15, "M");
  put(g, 8, 15, "M");
  // edge highlights
  put(g, 5, 12, "L");
  put(g, 5, 13, "L");
  return g;
}

const TOOLS = [
  { name: "sword", grid: swordGrid() },
  { name: "pickaxe", grid: pickaxeGrid() },
  { name: "axe", grid: axeGrid() },
  { name: "shovel", grid: shovelGrid() },
];
const TIERS = ["wood", "stone", "gold", "diamond"];

/* ---------- texture (raw RGBA -> PNG) ---------- */
async function buildTexture(grid, pal) {
  const buf = Buffer.alloc(SIZE * SIZE * 4, 0); // transparent
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const c = grid[y][x];
      if (c === ".") continue;
      const [r, gg, b] = hexToRgb(pal[c]);
      const i = (y * SIZE + x) * 4;
      buf[i] = r;
      buf[i + 1] = gg;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
  return sharp(buf, { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .png()
    .toBuffer();
}

/* ---------- extrude grid -> geometry ---------- */
function extrude(grid) {
  const pos = [];
  const nrm = [];
  const uv = [];
  const idx = [];
  let count = 0;
  const solid = (x, y) => x >= 0 && x < SIZE && y >= 0 && y < SIZE && grid[y][x] !== ".";
  // world coords: centre the sprite, +Y up (row 0 is the top), extrude on Z
  const wx = (x) => x - SIZE / 2;
  const wy = (y) => SIZE / 2 - y;
  const zf = DEPTH / 2;
  const zb = -DEPTH / 2;

  // UV for a pixel's texel (NEAREST samples the single texel). glTF v=0 bottom.
  const tex = (x, y) => {
    const u0 = x / SIZE,
      u1 = (x + 1) / SIZE;
    const v0 = 1 - (y + 1) / SIZE,
      v1 = 1 - y / SIZE;
    return [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
  };

  const quad = (corners, normal, uvs) => {
    const base = count;
    for (let i = 0; i < 4; i++) {
      pos.push(corners[i][0], corners[i][1], corners[i][2]);
      nrm.push(normal[0], normal[1], normal[2]);
      uv.push(uvs[i][0], uvs[i][1]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    count += 4;
  };

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!solid(x, y)) continue;
      const x0 = wx(x),
        x1 = wx(x + 1);
      const y0 = wy(y + 1),
        y1 = wy(y); // y0 bottom, y1 top
      const t = tex(x, y);
      // front (+z) and back (-z)
      quad(
        [
          [x0, y0, zf],
          [x1, y0, zf],
          [x1, y1, zf],
          [x0, y1, zf],
        ],
        [0, 0, 1],
        t,
      );
      quad(
        [
          [x1, y0, zb],
          [x0, y0, zb],
          [x0, y1, zb],
          [x1, y1, zb],
        ],
        [0, 0, -1],
        t,
      );
      // sides only where the neighbour is empty
      if (!solid(x - 1, y))
        quad(
          [
            [x0, y0, zb],
            [x0, y0, zf],
            [x0, y1, zf],
            [x0, y1, zb],
          ],
          [-1, 0, 0],
          t,
        );
      if (!solid(x + 1, y))
        quad(
          [
            [x1, y0, zf],
            [x1, y0, zb],
            [x1, y1, zb],
            [x1, y1, zf],
          ],
          [1, 0, 0],
          t,
        );
      if (!solid(x, y - 1))
        quad(
          [
            [x0, y1, zf],
            [x1, y1, zf],
            [x1, y1, zb],
            [x0, y1, zb],
          ],
          [0, 1, 0],
          t,
        );
      if (!solid(x, y + 1))
        quad(
          [
            [x0, y0, zb],
            [x1, y0, zb],
            [x1, y0, zf],
            [x0, y0, zf],
          ],
          [0, -1, 0],
          t,
        );
    }
  }
  return { pos, nrm, uv, idx, count };
}

/* ---------- pack a single-mesh GLB with one embedded PNG ---------- */
function packGlb(geo, pngBuf, name) {
  const bin = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];

  const pushView = (buf, target) => {
    const pad = buf.length % 4 ? 4 - (buf.length % 4) : 0;
    const view = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (target) view.target = target;
    bufferViews.push(view);
    bin.push(buf);
    if (pad) bin.push(Buffer.alloc(pad));
    offset += buf.length + pad;
    return bufferViews.length - 1;
  };

  const posBuf = Buffer.from(new Float32Array(geo.pos).buffer);
  const nrmBuf = Buffer.from(new Float32Array(geo.nrm).buffer);
  const uvBuf = Buffer.from(new Float32Array(geo.uv).buffer);
  const idxBuf = Buffer.from(new Uint32Array(geo.idx).buffer);
  const posView = pushView(posBuf, 34962);
  const nrmView = pushView(nrmBuf, 34962);
  const uvView = pushView(uvBuf, 34962);
  const idxView = pushView(idxBuf, 34963);

  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < geo.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = geo.pos[i + k];
      if (v < mn[k]) mn[k] = v;
      if (v > mx[k]) mx[k] = v;
    }

  const posAcc = accessors.length;
  accessors.push({ bufferView: posView, componentType: 5126, count: geo.count, type: "VEC3", min: mn, max: mx });
  const nrmAcc = accessors.length;
  accessors.push({ bufferView: nrmView, componentType: 5126, count: geo.count, type: "VEC3" });
  const uvAcc = accessors.length;
  accessors.push({ bufferView: uvView, componentType: 5126, count: geo.count, type: "VEC2" });
  const idxAcc = accessors.length;
  accessors.push({ bufferView: idxView, componentType: 5125, count: geo.idx.length, type: "SCALAR" });

  const imgView = pushView(pngBuf);

  const binBuffer = Buffer.concat(bin);
  const gltf = {
    asset: { version: "2.0", generator: "build-pixel-tools" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [
      {
        name,
        primitives: [
          {
            attributes: { POSITION: posAcc, NORMAL: nrmAcc, TEXCOORD_0: uvAcc },
            indices: idxAcc,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0,
          roughnessFactor: 1,
        },
      },
    ],
    textures: [{ source: 0, sampler: 0 }],
    images: [{ bufferView: imgView, mimeType: "image/png", name }],
    samplers: [{ magFilter: 9728, minFilter: 9728 }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  let jsonStr = JSON.stringify(gltf);
  while (jsonStr.length % 4) jsonStr += " ";
  const jsonBuf = Buffer.from(jsonStr, "utf8");
  const binPad =
    binBuffer.length % 4
      ? Buffer.concat([binBuffer, Buffer.alloc(4 - (binBuffer.length % 4))])
      : binBuffer;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binPad.length, 8);
  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4); // "JSON"
  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binPad.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4); // "BIN\0"
  return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binPad]);
}

/* ---------- run ---------- */
let made = 0;
for (const tool of TOOLS) {
  const geo = extrude(tool.grid);
  for (const tier of TIERS) {
    const key = `${tool.name}_${tier}`;
    const pal = paletteFor(tier);
    const png = await buildTexture(tool.grid, pal);
    fs.writeFileSync(path.join(SRC_DIR, `${key}.png`), png);
    const glb = packGlb(geo, png, key);
    fs.writeFileSync(path.join(OUT_DIR, `${key}.glb`), glb);
    made++;
    console.log(`wrote ${key}.glb (${geo.count} verts, ${glb.length} bytes)`);
  }
}
console.log(`done: ${made} pixel tool GLBs`);
