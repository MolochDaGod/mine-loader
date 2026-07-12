#!/usr/bin/env node
/* =====================================================
   BUILD MODULAR BUILDING-KIT PIECES  (offline, idempotent)

   Generates the grid-snapping building kit GLBs the editor's
   "Building Kit" palette places: floor slab, wall, corner wall,
   door wall, window wall, and a gable roof. Each piece is authored
   at WORLD SCALE on a 3×3-block module so the engine's
   targetHeight-normalisation resolves to scale 1 and pieces tile
   perfectly on the editor's 3-block snap grid (walls hug the
   module's -z edge; rotate in 90° steps for the other edges).

   Pure Node — hand-packed GLB (same writer pattern as
   build_pixel_tools.mjs) with flat vertex-colour-free PBR
   materials (baseColorFactor only, no textures).

   Usage:  node scripts/build_kit_pieces.mjs
   Output: public/assets/kit/kit_*.glb  (committed)
===================================================== */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "..", "public", "assets", "kit");
fs.mkdirSync(OUT_DIR, { recursive: true });

/* module size (blocks) + wall thickness (blocks) */
const M = 3;
const H = M / 2; // half module
const T = 0.3; // wall/floor thickness

/* ---------- palette (flat PBR colours) ---------- */
const MATS = {
  plank: { name: "plank", color: [0.72, 0.55, 0.36, 1] },
  floor: { name: "floor", color: [0.8, 0.66, 0.45, 1] },
  trim: { name: "trim", color: [0.42, 0.3, 0.2, 1] },
  roof: { name: "roof", color: [0.55, 0.22, 0.18, 1] },
};

/* ---------- tiny geometry builder ---------- */
function makeGeo() {
  return { pos: [], nrm: [], idx: [], groups: [] }; // groups: {mat, start, count}
}

function quad(g, verts, normal) {
  const base = g.pos.length / 3;
  for (const v of verts) g.pos.push(...v);
  for (let i = 0; i < 4; i++) g.nrm.push(...normal);
  g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** axis-aligned box [x0..x1]×[y0..y1]×[z0..z1] with outward faces */
function box(g, x0, y0, z0, x1, y1, z1) {
  quad(g, [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], [0,0,1]);
  quad(g, [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]], [0,0,-1]);
  quad(g, [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]], [-1,0,0]);
  quad(g, [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]], [1,0,0]);
  quad(g, [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]], [0,1,0]);
  quad(g, [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], [0,-1,0]);
}

/** arbitrary triangle (for roof gables) */
function tri(g, a, b, c, normal) {
  const base = g.pos.length / 3;
  g.pos.push(...a, ...b, ...c);
  for (let i = 0; i < 3; i++) g.nrm.push(...normal);
  g.idx.push(base, base + 1, base + 2);
}

/** mark everything emitted since `start` as one material group */
function group(g, mat, start) {
  g.groups.push({ mat, start, count: g.idx.length - start });
  return g.idx.length;
}

/* ---------- GLB packer (multi-primitive, untextured) ---------- */
function packGlb(g, name) {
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

  const posBuf = Buffer.from(new Float32Array(g.pos).buffer);
  const nrmBuf = Buffer.from(new Float32Array(g.nrm).buffer);
  const posView = pushView(posBuf, 34962);
  const nrmView = pushView(nrmBuf, 34962);

  const count = g.pos.length / 3;
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < g.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = g.pos[i + k];
      if (v < mn[k]) mn[k] = v;
      if (v > mx[k]) mx[k] = v;
    }

  const posAcc = accessors.length;
  accessors.push({ bufferView: posView, componentType: 5126, count, type: "VEC3", min: mn, max: mx });
  const nrmAcc = accessors.length;
  accessors.push({ bufferView: nrmView, componentType: 5126, count, type: "VEC3" });

  const matKeys = [...new Set(g.groups.map((gr) => gr.mat))];
  const materials = matKeys.map((k) => ({
    name: MATS[k].name,
    pbrMetallicRoughness: {
      baseColorFactor: MATS[k].color,
      metallicFactor: 0,
      roughnessFactor: 0.95,
    },
  }));

  const primitives = [];
  for (const gr of g.groups) {
    if (gr.count === 0) continue;
    const idxBuf = Buffer.from(
      new Uint32Array(g.idx.slice(gr.start, gr.start + gr.count)).buffer,
    );
    const idxView = pushView(idxBuf, 34963);
    const idxAcc = accessors.length;
    accessors.push({ bufferView: idxView, componentType: 5125, count: gr.count, type: "SCALAR" });
    primitives.push({
      attributes: { POSITION: posAcc, NORMAL: nrmAcc },
      indices: idxAcc,
      material: matKeys.indexOf(gr.mat),
    });
  }

  const binBuffer = Buffer.concat(bin);
  const gltf = {
    asset: { version: "2.0", generator: "build-kit-pieces" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives }],
    materials,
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
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binPad.length, 8);
  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4);
  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binPad.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binPad]);
}

/* ---------- the pieces ---------- */
/* All pieces occupy one 3×3 module centred on the origin; walls hug the
   module's -z edge so a 90°-stepped yaw covers the other three edges. */
const zi = -H + T; // wall inner face

function pieceFloor() {
  const g = makeGeo();
  let s = 0;
  box(g, -H, 0, -H, H, T, H);
  s = group(g, "floor", s);
  return g;
}

function pieceWall() {
  const g = makeGeo();
  let s = 0;
  box(g, -H, 0, -H, H, M, zi);
  s = group(g, "plank", s);
  return g;
}

function pieceWallCorner() {
  const g = makeGeo();
  let s = 0;
  box(g, -H, 0, -H, H, M, zi); // -z edge
  s = group(g, "plank", s);
  box(g, -H, 0, zi, -H + T, M, H); // -x edge (skips the shared corner column)
  s = group(g, "plank", s);
  return g;
}

function pieceWallDoor() {
  const g = makeGeo();
  let s = 0;
  const dw = 0.6; // half door width
  const dh = 2.2; // door height
  box(g, -H, 0, -H, -dw, M, zi); // left panel
  box(g, dw, 0, -H, H, M, zi); // right panel
  box(g, -dw, dh, -H, dw, M, zi); // lintel
  s = group(g, "plank", s);
  // trim posts around the opening
  box(g, -dw - 0.1, 0, -H - 0.02, -dw + 0.1, dh + 0.1, zi + 0.02);
  box(g, dw - 0.1, 0, -H - 0.02, dw + 0.1, dh + 0.1, zi + 0.02);
  box(g, -dw - 0.1, dh - 0.1, -H - 0.02, dw + 0.1, dh + 0.1, zi + 0.02);
  s = group(g, "trim", s);
  return g;
}

function pieceWallWindow() {
  const g = makeGeo();
  let s = 0;
  const ww = 0.6; // half window width
  const w0 = 1.0, w1 = 2.2; // window bottom/top
  box(g, -H, 0, -H, -ww, M, zi); // left
  box(g, ww, 0, -H, H, M, zi); // right
  box(g, -ww, 0, -H, ww, w0, zi); // sill wall
  box(g, -ww, w1, -H, ww, M, zi); // header wall
  s = group(g, "plank", s);
  // window frame trim
  box(g, -ww - 0.1, w0 - 0.1, -H - 0.02, ww + 0.1, w0 + 0.1, zi + 0.02);
  box(g, -ww - 0.1, w1 - 0.1, -H - 0.02, ww + 0.1, w1 + 0.1, zi + 0.02);
  box(g, -ww - 0.1, w0, -H - 0.02, -ww + 0.1, w1, zi + 0.02);
  box(g, ww - 0.1, w0, -H - 0.02, ww + 0.1, w1, zi + 0.02);
  s = group(g, "trim", s);
  return g;
}

function pieceRoof() {
  const g = makeGeo();
  let s = 0;
  const rh = 1.6; // ridge height
  const o = 0.25; // eave overhang
  const t = 0.18; // roof slab thickness (vertical)
  // gable prism: ridge runs along X at z=0
  // south slope (z: -H-o → 0), north slope mirrored
  quad(g, [[-H - o, 0, -H - o], [H + o, 0, -H - o], [H + o, rh, 0], [-H - o, rh, 0]], [0, 0.66, -0.75]);
  quad(g, [[H + o, 0, H + o], [-H - o, 0, H + o], [-H - o, rh, 0], [H + o, rh, 0]], [0, 0.66, 0.75]);
  // underside of each slope (so the roof isn't see-through from below)
  quad(g, [[H + o, -t, -H - o], [-H - o, -t, -H - o], [-H - o, rh - t, 0], [H + o, rh - t, 0]], [0, -0.66, 0.75]);
  quad(g, [[-H - o, -t, H + o], [H + o, -t, H + o], [H + o, rh - t, 0], [-H - o, rh - t, 0]], [0, -0.66, -0.75]);
  // eave edges
  quad(g, [[-H - o, -t, -H - o], [H + o, -t, -H - o], [H + o, 0, -H - o], [-H - o, 0, -H - o]], [0, 0, -1]);
  quad(g, [[H + o, -t, H + o], [-H - o, -t, H + o], [-H - o, 0, H + o], [H + o, 0, H + o]], [0, 0, 1]);
  s = group(g, "roof", s);
  // gable end triangles (plank infill)
  tri(g, [-H - o, 0, H + o], [-H - o, 0, -H - o], [-H - o, rh, 0], [-1, 0, 0]);
  tri(g, [H + o, 0, -H - o], [H + o, 0, H + o], [H + o, rh, 0], [1, 0, 0]);
  s = group(g, "plank", s);
  return g;
}

/* ---------- run ---------- */
const PIECES = [
  ["kit_floor", pieceFloor],
  ["kit_wall", pieceWall],
  ["kit_wall_corner", pieceWallCorner],
  ["kit_wall_door", pieceWallDoor],
  ["kit_wall_window", pieceWallWindow],
  ["kit_roof", pieceRoof],
];

for (const [name, build] of PIECES) {
  const glb = packGlb(build(), name);
  fs.writeFileSync(path.join(OUT_DIR, `${name}.glb`), glb);
  console.log(`wrote ${name}.glb (${glb.length} bytes)`);
}
console.log(`done: ${PIECES.length} kit pieces → ${OUT_DIR}`);
