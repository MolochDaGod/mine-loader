import type { ChunkWorld } from "../core/ChunkWorld";
import { clampXZ, clampY } from "../core/constants";
import { hexToInt } from "../palette";
import type { ModeTerrain } from "../modes/types";
import { TERRAIN, TC, hash2, paintColumn, type TerrainOptions } from "./Terrain";

// ---------------------------------------------------------------------------
// Per-mode battlefields. Each game mode that wants its own arena declares a
// `terrain` kind on its ModeDef; the Engine swaps the default world out for the
// matching battlefield on mode start and restores it on exit. These builders own
// ONLY voxel geometry — bounded loops, every coordinate clamped, deterministic —
// and must NEVER import Engine.ts.
//
// The wilderness shares the SAME heightfield as the default world via
// `worldgen/Terrain.ts`, so natural ground reads identically everywhere; only the
// purpose-built flat field and combat pit are bespoke (they are meant to be
// artificial, level surfaces).
// ---------------------------------------------------------------------------

export interface ArenaResult {
  /** Where a first/third-person player should spawn (XZ; Y from the surface). */
  playerSpawn: { x: number; z: number };
}

// Bespoke battlefield surfacing colours (terrain/foliage live in Terrain.TC).
const C = {
  grass: TC.grass,
  grassDark: TC.grassDark,
  dirt: TC.dirt,
  stone: hexToInt("#8a8f99"),
  stoneDark: hexToInt("#6b7079"),
  sand: hexToInt("#cdb487"),
  sandDark: hexToInt("#bda678"),
};

// Themed palette for the three authored set-piece arenas (orc lava arena,
// pirate stone fortress, stormy skull-king). Plain colour writes only — these
// never register new block types or load GLB props.
const A = {
  // stone / masonry
  stone: hexToInt("#9a9ea6"),
  stoneLt: hexToInt("#b7bcc4"),
  stoneDk: hexToInt("#6d717a"),
  cobble: hexToInt("#7c818c"),
  cobbleDk: hexToInt("#5f636c"),
  // timber
  wood: hexToInt("#6b4a2b"),
  woodDk: hexToInt("#4a3320"),
  woodLt: hexToInt("#8a6238"),
  plank: hexToInt("#7d572f"),
  plankDk: hexToInt("#5e4022"),
  // bone / tusk
  bone: hexToInt("#e8e2cf"),
  boneDk: hexToInt("#c6bfa6"),
  // lava / fire
  lava: hexToInt("#ff6a1a"),
  lavaHot: hexToInt("#ffb338"),
  ember: hexToInt("#ffd24a"),
  // banner
  banner: hexToInt("#a51c20"),
  bannerDk: hexToInt("#7a1418"),
  // dark volcanic rock
  rock: hexToInt("#3a3a40"),
  rockDk: hexToInt("#27272c"),
  // tower roof (blue)
  roof: hexToInt("#2f6db5"),
  roofDk: hexToInt("#234f86"),
  // treasure / metal
  gold: hexToInt("#f2c14e"),
  goldDk: hexToInt("#c9972f"),
  iron: hexToInt("#3c3f46"),
  ironDk: hexToInt("#26282d"),
  // glow
  rune: hexToInt("#ff2b2b"),
  eye: hexToInt("#ff1414"),
  // ice / snow (frost citadel)
  ice: hexToInt("#9fd9e8"),
  iceDk: hexToInt("#6fb3cf"),
  iceDeep: hexToInt("#4e8fb0"),
  snow: hexToInt("#eef4f8"),
  snowDk: hexToInt("#d9e4ec"),
  // jungle / mud (dino basin)
  moss: hexToInt("#4c7a3a"),
  mossDk: hexToInt("#3a5f2c"),
  mud: hexToInt("#5b4a33"),
  mudDk: hexToInt("#463a28"),
  // obsidian / crystal (dragon spire)
  obsidian: hexToInt("#241f2e"),
  obsidianLt: hexToInt("#39304d"),
  crystal: hexToInt("#b26bff"),
  crystalDk: hexToInt("#8a48d6"),
  // misc
  black: hexToInt("#161616"),
  white: hexToInt("#f4f1e6"),
  water: TC.water,
  grass: TC.grass,
  grassDark: TC.grassDark,
  sand: TC.sand,
};

const FLOOR = 8; // nominal surface elevation for the flat/arena battlefields

/** Set one clamped voxel. */
function set(w: ChunkWorld, x: number, y: number, z: number, color: number): void {
  w.setColor(clampXZ(x), clampY(y), clampXZ(z), color);
}

/** Fill a vertical run of one column (inclusive), clamped to world bounds. */
function column(w: ChunkWorld, x: number, z: number, y0: number, y1: number, color: number): void {
  const gx = clampXZ(x);
  const gz = clampXZ(z);
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) w.setColor(gx, clampY(y), gz, color);
}

/** Fill a solid axis-aligned box (inclusive bounds). */
function box(
  w: ChunkWorld,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  color: number,
): void {
  const xa = Math.min(x0, x1),
    xb = Math.max(x0, x1);
  const ya = Math.min(y0, y1),
    yb = Math.max(y0, y1);
  const za = Math.min(z0, z1),
    zb = Math.max(z0, z1);
  for (let x = xa; x <= xb; x++)
    for (let y = ya; y <= yb; y++) for (let z = za; z <= zb; z++) set(w, x, y, z, color);
}

/** Fill a filled circle (disc) at one elevation. */
function discFloor(w: ChunkWorld, cx: number, cz: number, r: number, y: number, color: number): void {
  const r2 = r * r;
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++) if (x * x + z * z <= r2) set(w, cx + x, y, cz + z, color);
}

/** Stamp a solid disc column slab (y0..y1) — a thick floating platform. */
function discSlab(
  w: ChunkWorld,
  cx: number,
  cz: number,
  r: number,
  y0: number,
  y1: number,
  color: number,
): void {
  const r2 = r * r;
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++) if (x * x + z * z <= r2) column(w, cx + x, cz + z, y0, y1, color);
}

/** Vertical annulus wall (ring of columns between two radii). */
function ringWall(
  w: ChunkWorld,
  cx: number,
  cz: number,
  rInner: number,
  rOuter: number,
  y0: number,
  y1: number,
  color: number,
): void {
  const ri2 = rInner * rInner;
  const ro2 = rOuter * rOuter;
  for (let x = -rOuter; x <= rOuter; x++)
    for (let z = -rOuter; z <= rOuter; z++) {
      const d2 = x * x + z * z;
      if (d2 < ri2 || d2 > ro2) continue;
      column(w, cx + x, cz + z, y0, y1, color);
    }
}

type ColorMap = Record<string, number | undefined>;

/**
 * Stamp a string-art bitmap. `grid[0]` is the TOP row. Each cell becomes a
 * `scale`×`scale` block; `plot(hx, hy, color)` places it (hy counts up from the
 * bitmap's bottom). Cells with no colour in `cmap` are skipped.
 */
function stamp(
  grid: string[],
  cmap: ColorMap,
  scale: number,
  plot: (hx: number, hy: number, color: number) => void,
): void {
  const rows = grid.length;
  for (let r = 0; r < rows; r++) {
    const line = grid[r];
    for (let c = 0; c < line.length; c++) {
      const color = cmap[line[c]];
      if (color === undefined) continue;
      for (let sx = 0; sx < scale; sx++)
        for (let sy = 0; sy < scale; sy++)
          plot(c * scale + sx, (rows - 1 - r) * scale + sy, color);
    }
  }
}

// A blocky front-facing skull. '#'/'T' = bone, 'E' = eye socket, 'N' = nose.
const SKULL: string[] = [
  "..#######..",
  ".#########.",
  "###########",
  "###########",
  "##EE###EE##",
  "##EE###EE##",
  "###########",
  "####N#N####",
  "###########",
  ".#T#T#T#T#.",
  "..TTTTTTT..",
];

// A compact skull emblem for banners. '#' = white bone, 'o' = eye.
const SKULL5: string[] = [".###.", "#o#o#", "#####", ".###.", "#.#.#"];

/**
 * Draw a solid 3-D skull whose face sits on plane z=cz, facing `faceDir`
 * (+1 → toward +Z, -1 → toward -Z). The cranium is filled `depth` layers deep
 * behind the face so it reads as a head, not a decal.
 */
function drawSkullFace(
  w: ChunkWorld,
  cx: number,
  cyBase: number,
  cz: number,
  scale: number,
  faceDir: 1 | -1,
  bone: number,
  eye: number,
  nose: number,
  depth = 3,
): void {
  const W = 11 * scale;
  const half = Math.floor(W / 2);
  stamp(SKULL, { "#": bone, E: eye, N: nose, T: bone }, scale, (hx, hy, color) => {
    const x = cx - half + hx;
    const y = cyBase + hy;
    set(w, x, y, cz, color);
    for (let d = 1; d < depth; d++) set(w, x, y, cz - faceDir * d, bone); // solid head
  });
}

/**
 * Hang a red skull banner. `span` chooses the wall plane: "x" spans along X
 * (faces ±Z), "z" spans along Z (faces ±X). The banner is 5 wide and drops `h`
 * rows down from `yTop`, with a white skull emblem near the top.
 */
function drawBanner(
  w: ChunkWorld,
  ox: number,
  yTop: number,
  oz: number,
  span: "x" | "z",
  h: number,
  field = A.banner,
  fieldDk = A.bannerDk,
): void {
  const put = (i: number, jDown: number, color: number) => {
    const y = yTop - jDown;
    if (span === "x") set(w, ox + i, y, oz, color);
    else set(w, ox, y, oz + i, color);
  };
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < h; j++) put(i, j, (i === 0 || i === 4) && j % 2 === 0 ? fieldDk : field);
  // White skull emblem one row below the top edge.
  for (let r = 0; r < SKULL5.length; r++)
    for (let c = 0; c < SKULL5[r].length; c++) {
      const ch = SKULL5[r][c];
      if (ch === ".") continue;
      put(c, 1 + r, ch === "o" ? A.black : A.white);
    }
}

/** A short wooden torch post topped with a glowing ember. */
function torch(w: ChunkWorld, x: number, z: number, baseY: number): void {
  column(w, x, z, baseY, baseY + 2, A.woodDk);
  set(w, x, baseY + 3, z, A.ember);
}

/** A hanging lantern: a tiny dark cage glowing with an ember. */
function lantern(w: ChunkWorld, x: number, y: number, z: number): void {
  set(w, x, y + 1, z, A.ironDk);
  set(w, x, y, z, A.ember);
  set(w, x, y - 1, z, A.ironDk);
}

/** A small wood-and-gold treasure chest sitting at `baseY`. */
function chest(w: ChunkWorld, x: number, z: number, baseY: number): void {
  box(w, x - 1, x + 1, baseY, baseY + 1, z - 1, z, A.wood);
  box(w, x - 1, x + 1, baseY + 1, baseY + 1, z - 1, z, A.goldDk);
  set(w, x, baseY, z - 1, A.gold);
  set(w, x - 1, baseY, z, A.gold);
  set(w, x + 1, baseY, z, A.gold);
}

/** A glowing red rune block flush in a deck at `y`. */
function rune(w: ChunkWorld, x: number, y: number, z: number): void {
  set(w, x, y, z, A.rune);
}

// ----------------------------------------------------------- flat (RTS/MOBA)
// A broad, level checkered field that comfortably contains the strategy modes'
// bases/cores/towers with room to maneuver, so the top-down camera never looks
// out over the empty void plane.
function buildFlat(w: ChunkWorld): ArenaResult {
  const H = 120; // square half-extent (BOUND_XZ is 160)
  for (let x = -H; x <= H; x++) {
    for (let z = -H; z <= H; z++) {
      const edge = Math.abs(x) >= H - 1 || Math.abs(z) >= H - 1;
      if (edge) {
        // A low containing rim frames the battlefield.
        column(w, x, z, FLOOR - 1, FLOOR + 3, C.stoneDark);
        continue;
      }
      const checker = (((x >> 2) + (z >> 2)) & 1) === 0;
      w.setColor(clampXZ(x), clampY(FLOOR - 1), clampXZ(z), C.dirt);
      w.setColor(clampXZ(x), clampY(FLOOR), clampXZ(z), checker ? C.grass : C.grassDark);
    }
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// ------------------------------------------------------- arena (Boss/PvE)
// A circular sand-floored combat pit ringed by a stone wall, with a few cover
// pillars. Player spawns at the center; the boss (spawned at 0,24) and waves get
// open ground to work with.
function buildArena(w: ChunkWorld): ArenaResult {
  const R = 56;
  const R2 = R * R;
  for (let x = -R; x <= R; x++) {
    for (let z = -R; z <= R; z++) {
      const d2 = x * x + z * z;
      if (d2 > R2) continue;
      const ring = d2 >= (R - 2) * (R - 2);
      if (ring) {
        column(w, x, z, FLOOR - 2, FLOOR + 5, C.stoneDark);
        continue;
      }
      const checker = (((x >> 3) + (z >> 3)) & 1) === 0;
      column(w, x, z, FLOOR - 2, FLOOR - 1, C.stone);
      w.setColor(clampXZ(x), clampY(FLOOR), clampXZ(z), checker ? C.sand : C.sandDark);
    }
  }
  // Cover pillars (kept clear of the origin spawn and the 0,24 boss anchor).
  const pillars: [number, number][] = [
    [-22, -10],
    [22, -10],
    [-28, 14],
    [28, 14],
    [0, -30],
  ];
  for (const [px, pz] of pillars) {
    for (let x = px - 1; x <= px + 1; x++)
      for (let z = pz - 1; z <= pz + 1; z++) column(w, x, z, FLOOR + 1, FLOOR + 4, C.stone);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// --------------------------------------------------- wilderness (Survival)
// Open organic terrain straight from the shared heightfield — gentle hills, no
// buildings — so foraging-by-hunting and night raids have natural ground that
// matches the rest of the game. A small flat clearing keeps spawn clean.
function buildWilderness(w: ChunkWorld): ArenaResult {
  const R = 120;
  const R2 = R * R;
  const opts: TerrainOptions = {
    seed: 1337,
    groundLevel: FLOOR,
    hillAmp: 9,
    flats: [{ x: 0, z: 0, r: 6, blend: 8 }],
  };
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      if (x * x + z * z > R2) continue;
      paintColumn(w, x, z, opts);
    }
  // Deterministic scatter of trees + rocks across the open ground.
  for (let i = 0; i < 140; i++) {
    const a = hash2(i, 7, 1337) * Math.PI * 2;
    const r = 10 + hash2(i, 13, 1337) * (R - 16);
    const x = Math.round(Math.cos(a) * r);
    const z = Math.round(Math.sin(a) * r);
    if (x * x + z * z > R2) continue;
    const top = w.surfaceTop(clampXZ(x), clampXZ(z));
    if (top < TERRAIN.sea + 1) continue;
    const roll = hash2(i, 21, 1337);
    if (roll < 0.62) {
      const trunkH = 3 + Math.floor(hash2(i, 31, 1337) * 3);
      column(w, x, z, top + 1, top + trunkH, TC.trunk);
      const cy = top + trunkH;
      for (let dx = -2; dx <= 2; dx++)
        for (let dz = -2; dz <= 2; dz++)
          for (let dy = 0; dy <= 2; dy++) {
            if (dx * dx + dz * dz + (dy - 1) * (dy - 1) > 5) continue;
            const leaf = ((dx + dz + dy) & 1) === 0 ? TC.leafOak : TC.leafOakLt;
            w.setColor(clampXZ(x + dx), clampY(cy + dy), clampXZ(z + dz), leaf);
          }
    } else {
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) + Math.abs(dz) > 1 && hash2(i + dx, dz, 1337) < 0.5) continue;
          column(w, x + dx, z + dz, top + 1, top + 1 + Math.floor(hash2(i, dx * 3 + dz, 1337) * 2), TC.rock);
        }
    }
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// ============================================================ orc lava arena
// A circular fighting pit ringed by rising tiered stone seating, framed by dark
// volcanic rock peaks and a lava moat with scattered pools. A giant horned skull
// looms over the back rim; a bone-tusk skull gate marks the front entrance; red
// horde banners and torches line the stands. Player spawns at the pit centre.
function buildOrcArena(w: ChunkWorld): ArenaResult {
  const PIT = 34; // pit floor radius
  // Solid pit floor (cobble) over a stone base so nothing falls through.
  discSlab(w, 0, 0, PIT, FLOOR - 3, FLOOR - 1, A.stoneDk);
  for (let x = -PIT; x <= PIT; x++)
    for (let z = -PIT; z <= PIT; z++) {
      if (x * x + z * z > PIT * PIT) continue;
      const checker = (((x >> 2) + (z >> 2)) & 1) === 0;
      set(w, x, FLOOR, z, checker ? A.cobble : A.cobbleDk);
    }
  // A subtle ringed glyph inlaid in the centre of the pit floor.
  ringWall(w, 0, 0, 6, 7, FLOOR, FLOOR, A.lava);

  // Tiered stadium seating: five concentric steps rising outward.
  for (let t = 0; t < 5; t++) {
    const ri = PIT + t * 5;
    const ro = ri + 5;
    const top = FLOOR + 2 + t * 3;
    ringWall(w, 0, 0, ri, ro, FLOOR - 2, top, t % 2 === 0 ? A.stone : A.stoneDk);
    // Bone spike crenellations crown each tier.
    for (let a = 0; a < 48; a++) {
      const ang = (a / 48) * Math.PI * 2;
      const rr = ro - 1;
      const x = Math.round(Math.cos(ang) * rr);
      const z = Math.round(Math.sin(ang) * rr);
      if (a % 2 === 0) column(w, x, z, top + 1, top + 2, A.boneDk);
    }
  }

  // Dark volcanic rock peaks beyond the stands, jagged via deterministic noise.
  const PEAK = 60;
  for (let x = -72; x <= 72; x++)
    for (let z = -72; z <= 72; z++) {
      const d = Math.hypot(x, z);
      if (d < PEAK || d > 72) continue;
      const n = hash2(x, z, 99);
      const h = FLOOR + 6 + Math.floor(n * 18 * ((d - PEAK) / 12 + 0.4));
      column(w, x, z, FLOOR - 4, h, n > 0.5 ? A.rock : A.rockDk);
    }
  // Lava moat hugging the base of the peaks + scattered pools.
  ringWall(w, 0, 0, PEAK - 3, PEAK, FLOOR - 4, FLOOR - 3, A.lava);
  for (let i = 0; i < 10; i++) {
    const ang = hash2(i, 3, 7) * Math.PI * 2;
    const r = PEAK + 4 + hash2(i, 9, 7) * 8;
    const px = Math.round(Math.cos(ang) * r);
    const pz = Math.round(Math.sin(ang) * r);
    discFloor(w, px, pz, 2 + Math.floor(hash2(i, 5, 7) * 2), FLOOR - 3, hash2(i, 1, 7) > 0.5 ? A.lava : A.lavaHot);
  }

  // Giant horned skull looming over the back (-Z) rim, facing the pit (+Z).
  const skullCz = -(PIT + 14);
  const skullBase = FLOOR + 10;
  drawSkullFace(w, 0, skullBase, skullCz, 3, 1, A.bone, A.black, A.black, 5);
  // Curved horns sweeping up and out from the temples.
  for (let i = 0; i < 8; i++) {
    const dx = 17 + i;
    const dy = i;
    set(w, -dx, skullBase + 22 + dy, skullCz, A.bone);
    set(w, dx, skullBase + 22 + dy, skullCz, A.bone);
  }

  // Bone-tusk skull gate at the front (+Z) entrance.
  const gateZ = PIT + 6;
  box(w, -4, 4, FLOOR, FLOOR + 7, gateZ, gateZ + 1, A.wood); // gate doors
  box(w, -4, 4, FLOOR + 4, FLOOR + 7, gateZ, gateZ + 1, A.woodDk);
  drawSkullFace(w, 0, FLOOR + 8, gateZ, 1, 1, A.bone, A.black, A.black, 2);
  // Two great curved tusks arching over the gate.
  for (let i = 0; i < 9; i++) {
    const x = 6 + Math.round(Math.sin(i / 9) * 5);
    const y = FLOOR + i;
    column(w, -x, gateZ, y, y, A.bone);
    column(w, x, gateZ, y, y, A.bone);
  }

  // Red horde banners + torches around the stands.
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + 0.4;
    const r = PIT + 9;
    const bx = Math.round(Math.cos(ang) * r);
    const bz = Math.round(Math.sin(ang) * r);
    drawBanner(w, bx - 2, FLOOR + 13, bz, "x", 9);
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    const r = PIT - 2;
    torch(w, Math.round(Math.cos(ang) * r), Math.round(Math.sin(ang) * r), FLOOR + 1);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// ====================================================== pirate stone fortress
// A square gray-stone keep: a battlemented courtyard with a white skull-and-
// crossbones inlaid floor, blue-roofed corner towers, red skull banners and
// torches, ringed by grass, with a docked wooden pirate ship (skull sails) in a
// water basin off the east wall. Player spawns in the courtyard centre.
function buildPirateFortress(w: ChunkWorld): ArenaResult {
  const HALF = 28; // courtyard half-extent
  // Grass apron around the whole fortress.
  for (let x = -64; x <= 64; x++)
    for (let z = -64; z <= 64; z++) {
      if (Math.hypot(x, z) > 64) continue;
      const checker = (((x >> 1) + (z >> 1)) & 1) === 0;
      column(w, x, z, FLOOR - 2, FLOOR - 1, A.stoneDk);
      set(w, x, FLOOR, z, checker ? A.grass : A.grassDark);
    }
  // Courtyard stone-brick floor.
  for (let x = -HALF; x <= HALF; x++)
    for (let z = -HALF; z <= HALF; z++) {
      const checker = (((x >> 1) + (z >> 1)) & 1) === 0;
      set(w, x, FLOOR, z, checker ? A.cobble : A.cobbleDk);
    }
  // White skull-and-crossbones inlaid in the courtyard centre (floor plane).
  stamp(SKULL, { "#": A.white, E: A.cobbleDk, N: A.cobbleDk, T: A.white }, 2, (hx, hz, color) =>
    set(w, -11 + hx, FLOOR, -11 + hz, color),
  );
  box(w, -14, 14, FLOOR, FLOOR, 13, 14, A.white); // crossbone bars
  box(w, -14, 14, FLOOR, FLOOR, -14, -13, A.white);

  // Battlemented perimeter wall with a gate gap on the south (+Z) side.
  for (let x = -HALF - 1; x <= HALF + 1; x++)
    for (let z = -HALF - 1; z <= HALF + 1; z++) {
      const onEdge = Math.abs(x) >= HALF || Math.abs(z) >= HALF;
      if (!onEdge) continue;
      const gateGap = z >= HALF && Math.abs(x) <= 3; // south gate opening
      if (gateGap) {
        column(w, x, z, FLOOR + 6, FLOOR + 7, A.stone); // lintel over the gate
        continue;
      }
      column(w, x, z, FLOOR + 1, FLOOR + 6, A.stone);
      if (((x + z) & 1) === 0) column(w, x, z, FLOOR + 7, FLOOR + 7, A.stoneLt); // merlons
    }

  // Blue-roofed corner towers.
  const corners: [number, number][] = [
    [-HALF, -HALF],
    [HALF, -HALF],
    [-HALF, HALF],
    [HALF, HALF],
  ];
  for (const [cx, cz] of corners) {
    box(w, cx - 3, cx + 3, FLOOR + 1, FLOOR + 16, cz - 3, cz + 3, A.stone);
    // Arrow-slit windows down two faces for a bit of relief.
    for (let y = FLOOR + 4; y <= FLOOR + 14; y += 4) {
      set(w, cx, y, cz - 3, A.black);
      set(w, cx - 3, y, cz, A.black);
    }
    // Pyramidal blue roof.
    for (let r = 4; r >= 0; r--) {
      const y = FLOOR + 17 + (4 - r);
      box(w, cx - r, cx + r, y, y, cz - r, cz + r, r % 2 === 0 ? A.roof : A.roofDk);
    }
    torch(w, cx, cz, FLOOR + 1);
  }

  // Red skull banners hung on the inner courtyard walls.
  for (const bx of [-14, 0, 14]) drawBanner(w, bx - 2, FLOOR + 6, -HALF + 1, "x", 7);
  for (const bz of [-14, 14]) drawBanner(w, -HALF + 1, FLOOR + 6, bz - 2, "z", 7);
  // Courtyard torches.
  for (const [tx, tz] of [
    [-18, -18],
    [18, -18],
    [-18, 18],
    [18, 18],
    [0, 20],
  ])
    torch(w, tx, tz, FLOOR + 1);

  // Water basin + docked pirate ship off the east (+X) wall.
  for (let x = HALF + 4; x <= 78; x++)
    for (let z = -22; z <= 22; z++) {
      if (Math.hypot(x - 50, z) > 30) continue;
      column(w, x, z, 0, 1, A.stoneDk); // seabed
      column(w, x, z, 2, FLOOR - 2, A.water); // water
    }
  buildPirateShip(w, 52, 0, FLOOR - 2);
  return { playerSpawn: { x: 0, z: 0 } };
}

/** A wooden pirate ship with masts and skull sails, hull bottom at `baseY`. */
function buildPirateShip(w: ChunkWorld, cx: number, cz: number, baseY: number): void {
  const L = 14; // half-length along X
  const Bd = 5; // half-beam along Z
  // Tapered hull.
  for (let dx = -L; dx <= L; dx++) {
    const t = 1 - Math.abs(dx) / (L + 2);
    const beam = Math.max(1, Math.round(Bd * t));
    for (let dz = -beam; dz <= beam; dz++) {
      column(w, cx + dx, cz + dz, baseY, baseY + 3, A.wood);
      set(w, cx + dx, baseY + 4, cz + dz, A.plank); // deck
    }
    // Hull railings.
    column(w, cx + dx, cz - beam, baseY + 4, baseY + 5, A.woodDk);
    column(w, cx + dx, cz + beam, baseY + 4, baseY + 5, A.woodDk);
  }
  // Two masts with crossbeams and red skull sails.
  for (const mx of [cx - 5, cx + 5]) {
    column(w, mx, cz, baseY + 5, baseY + 16, A.woodDk);
    box(w, mx, mx, baseY + 14, baseY + 14, cz - 4, cz + 4, A.wood); // yard
    // Sail (red field) facing ±Z with a white skull.
    for (let dz = -4; dz <= 4; dz++)
      for (let dy = 0; dy < 7; dy++) set(w, mx, baseY + 7 + dy, cz + dz, A.banner);
    for (let r = 0; r < SKULL5.length; r++)
      for (let c = 0; c < SKULL5[r].length; c++) {
        const ch = SKULL5[r][c];
        if (ch === ".") continue;
        set(w, mx, baseY + 13 - r, cz - 2 + c, ch === "o" ? A.black : A.white);
      }
  }
  // Bowsprit.
  column(w, cx + L + 1, cz, baseY + 4, baseY + 5, A.woodDk);
}

// ======================================================= stormy skull-king arena
// Floating wooden platforms and bridges over a dark sea. A giant crowned skull
// with glowing red eyes presides over the back; red skull banners hang from
// posts, a cannon and treasure chests sit on the deck, glowing red rune blocks
// stud the bridges, and lanterns light the rails. Player spawns on the central
// platform.
function buildSkullKing(w: ChunkWorld): ArenaResult {
  const DECK = FLOOR + 6; // floating deck elevation
  // Dark sea floor + water across the whole arena.
  for (let x = -78; x <= 78; x++)
    for (let z = -78; z <= 78; z++) {
      if (Math.hypot(x, z) > 78) continue;
      column(w, x, z, 0, 1, A.rockDk);
      column(w, x, z, 2, TERRAIN.sea, A.water);
    }
  // Central floating platform (two plank layers thick).
  const PR = 28;
  discSlab(w, 0, 0, PR, DECK - 1, DECK, A.plank);
  for (let x = -PR; x <= PR; x++)
    for (let z = -PR; z <= PR; z++) {
      if (x * x + z * z > PR * PR) continue;
      if (((x + z) & 1) === 0) set(w, x, DECK, z, A.plankDk); // plank grain
    }
  // Rune-studded inner ring.
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    rune(w, Math.round(Math.cos(ang) * 10), DECK, Math.round(Math.sin(ang) * 10));
  }

  // Bridges + satellite platforms in the four diagonal directions.
  const sats: [number, number][] = [];
  for (let q = 0; q < 4; q++) {
    const ang = Math.PI / 4 + (q * Math.PI) / 2;
    const dirx = Math.cos(ang);
    const dirz = Math.sin(ang);
    for (let s = PR - 1; s <= PR + 18; s++) {
      const x = Math.round(dirx * s);
      const z = Math.round(dirz * s);
      box(w, x - 2, x + 2, DECK - 1, DECK, z - 2, z + 2, A.plank);
      if (s % 5 === 0) rune(w, x, DECK, z); // glowing runes along the span
    }
    const sx = Math.round(dirx * (PR + 20));
    const sz = Math.round(dirz * (PR + 20));
    discSlab(w, sx, sz, 6, DECK - 1, DECK, A.plank);
    sats.push([sx, sz]);
  }

  // Giant crowned skull with glowing red eyes over the back (-Z), facing +Z.
  const kCz = -(PR + 2);
  const kBase = DECK + 4;
  box(w, -13, 13, DECK, kBase + 4, kCz - 6, kCz, A.woodDk); // throne mass behind
  drawSkullFace(w, 0, kBase, kCz, 3, 1, A.bone, A.eye, A.black, 5);
  // Golden spiked crown across the brow.
  for (let i = -5; i <= 5; i++) {
    const spike = (Math.abs(i) % 2 === 0 ? 3 : 1) + (i === 0 ? 2 : 0);
    const x = i * 3;
    column(w, x, kCz, kBase + 30, kBase + 30 + spike, A.gold);
    set(w, x, kBase + 31 + spike, kCz, A.goldDk);
  }

  // Hanging red skull banners on posts ringing the platform.
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2 + 0.5;
    const x = Math.round(Math.cos(ang) * (PR - 3));
    const z = Math.round(Math.sin(ang) * (PR - 3));
    column(w, x, z, DECK + 1, DECK + 11, A.woodDk); // post
    box(w, x - 3, x, DECK + 11, DECK + 11, z, z, A.woodDk); // arm
    drawBanner(w, x - 2, DECK + 10, z, "x", 8);
  }
  // Lanterns along the rim.
  for (let a = 0; a < 10; a++) {
    const ang = (a / 10) * Math.PI * 2;
    lantern(w, Math.round(Math.cos(ang) * (PR - 1)), DECK + 3, Math.round(Math.sin(ang) * (PR - 1)));
  }

  // A cannon facing the pit, treasure chests + runes on the satellite decks.
  const [c0x, c0z] = sats[0];
  // cannon carriage + barrel
  box(w, c0x - 1, c0x + 1, DECK + 1, DECK + 1, c0z - 1, c0z + 1, A.wood);
  box(w, c0x, c0x + 4, DECK + 2, DECK + 3, c0z, c0z, A.iron);
  set(w, c0x + 4, DECK + 2, c0z, A.ironDk);
  for (let i = 1; i < sats.length; i++) {
    const [sx, sz] = sats[i];
    chest(w, sx, sz, DECK + 1);
    rune(w, sx + 2, DECK, sz + 2);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// ========================================================= primeval dino basin
// A sunken jungle crater: a grassy fighting basin ringed by rising mossy jungle
// hills studded with canopy trees, a mud-rimmed pond, a ring of rune-capped
// standing stones, and the half-buried ribcage + skull of some colossal beast.
// Player spawns at the basin centre.
function buildDinoJungle(w: ChunkWorld): ArenaResult {
  const R = 72; // total footprint radius
  const PIT = 54; // open basin radius; jungle rim rises beyond
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d > R) continue;
      column(w, x, z, FLOOR - 3, FLOOR - 1, A.mud);
      if (d < PIT) {
        const checker = (((x >> 2) + (z >> 2)) & 1) === 0;
        set(w, x, FLOOR, z, checker ? A.grass : A.grassDark);
      } else {
        // Rising mossy jungle rim, jagged via deterministic noise.
        const n = hash2(x, z, 411);
        const h = FLOOR + 2 + Math.floor(n * 10 * ((d - PIT) / 9 + 0.5));
        column(w, x, z, FLOOR, h, n > 0.5 ? A.moss : A.mossDk);
      }
    }

  // Mud-rimmed pond sunk flush into the basin floor (away from spawn).
  discFloor(w, 26, -24, 7, FLOOR, A.mudDk);
  discFloor(w, 26, -24, 5, FLOOR, A.water);

  // Ring of rune-capped standing stones around the centre.
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + 0.3;
    const mx = Math.round(Math.cos(ang) * 20);
    const mz = Math.round(Math.sin(ang) * 20);
    const h = 5 + (a % 3);
    box(w, mx - 1, mx, FLOOR + 1, FLOOR + h, mz - 1, mz, a % 2 === 0 ? A.stone : A.stoneDk);
    set(w, mx, FLOOR + h + 1, mz, A.rune);
  }

  // Half-buried colossal ribcage: a spine along X with arched ribs, and the
  // beast's skull at the west end facing the basin.
  const SPINE_Z = -34;
  box(w, -24, 24, FLOOR + 1, FLOOR + 1, SPINE_Z, SPINE_Z, A.boneDk);
  for (let i = -4; i <= 4; i += 2) {
    const rx = i * 5;
    for (let t = 0; t <= 10; t++) {
      const y = FLOOR + 1 + Math.round(Math.sin((t / 10) * Math.PI) * 8);
      set(w, rx, y, SPINE_Z + t, A.bone);
    }
  }
  drawSkullFace(w, -30, FLOOR + 1, SPINE_Z + 4, 1, 1, A.boneDk, A.black, A.black, 3);

  // Canopy trees scattered over the jungle rim (deterministic).
  for (let i = 0; i < 90; i++) {
    const a = hash2(i, 7, 411) * Math.PI * 2;
    const r = PIT + 2 + hash2(i, 13, 411) * (R - PIT - 4);
    const x = Math.round(Math.cos(a) * r);
    const z = Math.round(Math.sin(a) * r);
    const top = w.surfaceTop(clampXZ(x), clampXZ(z));
    if (top < FLOOR) continue;
    const trunkH = 4 + Math.floor(hash2(i, 31, 411) * 4);
    column(w, x, z, top + 1, top + trunkH, TC.trunk);
    const cy = top + trunkH;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = 0; dy <= 2; dy++) {
          if (dx * dx + dz * dz + (dy - 1) * (dy - 1) > 5) continue;
          const leaf = ((dx + dz + dy) & 1) === 0 ? TC.leafOak : TC.leafOakLt;
          w.setColor(clampXZ(x + dx), clampY(cy + dy), clampXZ(z + dz), leaf);
        }
  }
  // Fern tufts across the basin floor (kept clear of the pond and spawn).
  for (let i = 0; i < 60; i++) {
    const a = hash2(i, 3, 917) * Math.PI * 2;
    const r = 12 + hash2(i, 5, 917) * (PIT - 16);
    const x = Math.round(Math.cos(a) * r);
    const z = Math.round(Math.sin(a) * r);
    if (Math.hypot(x - 26, z + 24) < 9) continue;
    set(w, x, FLOOR + 1, z, hash2(i, 9, 917) > 0.5 ? TC.leafOak : TC.leafOakLt);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// ============================================================== frost citadel
// A frozen keep on an open snowfield: an ice-brick courtyard with an inlaid
// white frost-star, battlemented ice walls with a south gate, tapered corner
// ice spires, an ice throne with a frost skull, pale-blue banners, a frozen
// lake off the west wall and wind-carved ice spikes scattered across the snow.
// Player spawns in the courtyard centre.
function buildFrostCitadel(w: ChunkWorld): ArenaResult {
  const HALF = 26; // courtyard half-extent
  // Snowfield apron.
  for (let x = -64; x <= 64; x++)
    for (let z = -64; z <= 64; z++) {
      if (Math.hypot(x, z) > 64) continue;
      column(w, x, z, FLOOR - 3, FLOOR - 1, A.stoneDk);
      const checker = (((x >> 1) + (z >> 1)) & 1) === 0;
      set(w, x, FLOOR, z, checker ? A.snow : A.snowDk);
    }
  // Frozen lake off the west wall (solid ice — walkable, not liquid).
  for (let x = -60; x <= -HALF - 4; x++)
    for (let z = -18; z <= 18; z++) {
      if (Math.hypot(x + 46, z) > 16) continue;
      set(w, x, FLOOR, z, ((x + z) & 1) === 0 ? A.ice : A.iceDk);
    }
  // Ice-brick courtyard floor with an inlaid white frost-star.
  for (let x = -HALF; x <= HALF; x++)
    for (let z = -HALF; z <= HALF; z++) {
      const checker = (((x >> 1) + (z >> 1)) & 1) === 0;
      set(w, x, FLOOR, z, checker ? A.iceDk : A.iceDeep);
    }
  for (let i = -10; i <= 10; i++) {
    set(w, i, FLOOR, 0, A.white);
    set(w, 0, FLOOR, i, A.white);
    if (Math.abs(i) <= 7) {
      set(w, i, FLOOR, i, A.white);
      set(w, i, FLOOR, -i, A.white);
    }
  }

  // Battlemented ice wall with a gate gap on the south (+Z) side.
  for (let x = -HALF - 1; x <= HALF + 1; x++)
    for (let z = -HALF - 1; z <= HALF + 1; z++) {
      const onEdge = Math.abs(x) >= HALF || Math.abs(z) >= HALF;
      if (!onEdge) continue;
      const gateGap = z >= HALF && Math.abs(x) <= 3;
      if (gateGap) {
        column(w, x, z, FLOOR + 6, FLOOR + 7, A.ice); // lintel over the gate
        continue;
      }
      column(w, x, z, FLOOR + 1, FLOOR + 6, ((x + z) & 1) === 0 ? A.ice : A.iceDk);
      if (((x + z) & 1) === 0) column(w, x, z, FLOOR + 7, FLOOR + 7, A.snow); // merlons
    }

  // Tapered corner ice spires with bright tips.
  const corners: [number, number][] = [
    [-HALF, -HALF],
    [HALF, -HALF],
    [-HALF, HALF],
    [HALF, HALF],
  ];
  for (const [cx, cz] of corners) {
    for (let r = 3; r >= 0; r--) {
      const y0 = FLOOR + 1 + (3 - r) * 5;
      box(w, cx - r, cx + r, y0, y0 + 5, cz - r, cz + r, r % 2 === 0 ? A.ice : A.iceDeep);
    }
    set(w, cx, FLOOR + 22, cz, A.white);
  }

  // Ice throne on a dais against the north wall, crowned by a frost skull.
  box(w, -6, 6, FLOOR + 1, FLOOR + 3, -HALF + 2, -HALF + 6, A.iceDeep);
  box(w, -4, 4, FLOOR + 4, FLOOR + 10, -HALF + 2, -HALF + 3, A.ice);
  drawSkullFace(w, 0, FLOOR + 11, -HALF + 2, 1, 1, A.white, A.iceDeep, A.iceDeep, 2);

  // Pale-blue banners on the inner walls + courtyard lanterns.
  for (const bx of [-14, 14]) drawBanner(w, bx - 2, FLOOR + 6, -HALF + 1, "x", 7, A.iceDeep, A.iceDk);
  for (const bz of [-14, 14]) drawBanner(w, -HALF + 1, FLOOR + 6, bz - 2, "z", 7, A.iceDeep, A.iceDk);
  for (const [lx, lz] of [
    [-16, -16],
    [16, -16],
    [-16, 16],
    [16, 16],
  ])
    lantern(w, lx, FLOOR + 3, lz);

  // Wind-carved ice spikes across the snowfield (gate approach kept clear).
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 11, 733) * Math.PI * 2;
    const r = HALF + 8 + hash2(i, 17, 733) * 24;
    const x = Math.round(Math.cos(a) * r);
    const z = Math.round(Math.sin(a) * r);
    if (z > HALF - 2 && Math.abs(x) < 8) continue;
    const h = 2 + Math.floor(hash2(i, 23, 733) * 5);
    column(w, x, z, FLOOR + 1, FLOOR + h, A.ice);
    set(w, x, FLOOR + h + 1, z, A.white);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

// =============================================================== dragon spire
// A volcanic dragon roost: an obsidian fighting floor ringed by a molten moat
// crossed by four stone bridges, tapered obsidian perch spires with ember
// beacons, jagged crags at the outer rim, purple crystal growths, and a great
// horned dragon skull presiding over a golden hoard at the back. Player spawns
// at the centre of the obsidian floor.
function buildDragonSpire(w: ChunkWorld): ArenaResult {
  const R = 70;
  const MOAT_I = 46;
  const MOAT_O = 50;
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d > R) continue;
      column(w, x, z, FLOOR - 3, FLOOR - 1, A.rockDk);
      if (d >= MOAT_I && d <= MOAT_O) {
        set(w, x, FLOOR, z, ((x + z) & 3) === 0 ? A.lavaHot : A.lava); // molten moat
      } else if (d >= 64) {
        // Jagged obsidian crags rising at the outer rim.
        const n = hash2(x, z, 555);
        const h = FLOOR + 3 + Math.floor(n * 12 * ((d - 64) / 6 + 0.3));
        column(w, x, z, FLOOR, h, n > 0.5 ? A.obsidian : A.rockDk);
      } else {
        const checker = (((x >> 2) + (z >> 2)) & 1) === 0;
        set(w, x, FLOOR, z, checker ? A.obsidian : A.obsidianLt);
      }
    }
  // Gold rune ring inlaid at the centre of the floor.
  ringWall(w, 0, 0, 8, 9, FLOOR, FLOOR, A.gold);

  // Four stone bridges crossing the molten moat (N/S/E/W).
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs)
    for (let s = MOAT_I - 2; s <= MOAT_O + 2; s++) {
      const x = dx * s;
      const z = dz * s;
      const wx = dz !== 0 ? 2 : 0;
      const wz = dx !== 0 ? 2 : 0;
      box(w, x - wx, x + wx, FLOOR, FLOOR, z - wz, z + wz, A.stoneDk);
    }

  // Tapered obsidian perch spires at the diagonals, ember beacons on top.
  for (let q = 0; q < 4; q++) {
    const ang = Math.PI / 4 + (q * Math.PI) / 2;
    const sx = Math.round(Math.cos(ang) * 32);
    const sz = Math.round(Math.sin(ang) * 32);
    for (let r = 3; r >= 1; r--) {
      const y0 = FLOOR + 1 + (3 - r) * 6;
      box(w, sx - r, sx + r, y0, y0 + 6, sz - r, sz + r, r % 2 === 0 ? A.obsidian : A.obsidianLt);
    }
    discFloor(w, sx, sz, 4, FLOOR + 20, A.obsidianLt); // perch platform
    set(w, sx, FLOOR + 21, sz, A.ember);
  }

  // Great horned dragon skull on a rock rise at the back (-Z), facing the pit.
  const skZ = -(MOAT_O + 8);
  discSlab(w, 0, skZ, 12, FLOOR, FLOOR + 4, A.rock);
  drawSkullFace(w, 0, FLOOR + 5, skZ, 3, 1, A.bone, A.eye, A.black, 5);
  for (let i = 0; i < 10; i++) {
    set(w, -(17 + i), FLOOR + 20 + i, skZ, A.bone); // swept-back horns
    set(w, 17 + i, FLOOR + 20 + i, skZ, A.bone);
  }

  // Golden hoard piles + chests strewn before the skull.
  for (let i = 0; i < 6; i++) {
    const hx = Math.round(Math.cos(hash2(i, 5, 555) * Math.PI * 2) * (10 + i));
    const hz = skZ + 14 + Math.round(hash2(i, 9, 555) * 6);
    discFloor(w, hx, hz, 3, FLOOR + 1, A.gold);
    discFloor(w, hx, hz, 2, FLOOR + 2, A.goldDk);
    set(w, hx, FLOOR + 3, hz, A.gold);
  }
  chest(w, -8, skZ + 16, FLOOR + 1);
  chest(w, 8, skZ + 18, FLOOR + 1);

  // Purple crystal growths scattered across the floor (spawn kept clear).
  for (let i = 0; i < 14; i++) {
    const a = hash2(i, 13, 555) * Math.PI * 2;
    const r = 14 + hash2(i, 21, 555) * (MOAT_I - 20);
    const x = Math.round(Math.cos(a) * r);
    const z = Math.round(Math.sin(a) * r);
    const h = 2 + Math.floor(hash2(i, 33, 555) * 4);
    column(w, x, z, FLOOR + 1, FLOOR + h, A.crystal);
    set(w, x + 1, FLOOR + 1, z, A.crystalDk);
  }
  // Torch ring around the inner floor.
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    torch(w, Math.round(Math.cos(ang) * 40), Math.round(Math.sin(ang) * 40), FLOOR + 1);
  }
  return { playerSpawn: { x: 0, z: 0 } };
}

/** Build the battlefield for a mode terrain kind into a (cleared) world. */
export function buildBattlefield(kind: ModeTerrain, world: ChunkWorld): ArenaResult {
  switch (kind) {
    case "flat":
      return buildFlat(world);
    case "arena":
      return buildArena(world);
    case "wilderness":
      return buildWilderness(world);
    case "orc-arena":
      return buildOrcArena(world);
    case "pirate-fortress":
      return buildPirateFortress(world);
    case "skull-king":
      return buildSkullKing(world);
    case "dino-jungle":
      return buildDinoJungle(world);
    case "frost-citadel":
      return buildFrostCitadel(world);
    case "dragon-spire":
      return buildDragonSpire(world);
  }
}
