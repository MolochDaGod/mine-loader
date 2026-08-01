import { ChunkWorld } from "../core/ChunkWorld";
import { clampXZ, clampY } from "../core/constants";
import { hexToInt } from "../palette";
import { TC } from "./Terrain";
import { BLACKSMITH_VOXELS, type BakedProp } from "./blacksmithVoxels.generated";

// ---------------------------------------------------------------------------
// Building prefabs — the data-driven town-structure layer.
// ---------------------------------------------------------------------------
// A building is DATA: a footprint, a wall/roof palette, door + window
// placement, and a furniture list. `stampBuilding` turns that data into real
// editable voxels through the standard `ChunkWorld.setColor` edit path (the
// same path tools/AI use), so stamped towns re-mesh, sync to multiplayer and
// invalidate nav exactly like hand-placed blocks. New buildings are added by
// registering another `BuildingPrefab` — no geometry code.
//
// Interiors are guaranteed walkable by construction: the floor is a plank
// layer at `baseY`, walls rise from `baseY` leaving `wall-1` air blocks of
// headroom, and the door is a 2-high hole whose column scans clear for the
// nav layer (solid foundation, two air blocks above). Furniture stamps are
// small voxel grids placed in LOCAL floor coordinates and quarter-rotated
// like the baked smithy props.
//
// Worldgen-only module: it never imports Engine.ts.
// ---------------------------------------------------------------------------

/** Shared building material palette (terrain colours live in Terrain.TC). */
export const BP = {
  plaster: hexToInt("#dccaa2"),
  timber: hexToInt("#5a3a22"),
  plank: hexToInt("#9b6a3c"),
  plankDark: hexToInt("#7a4f2b"),
  roofRed: hexToInt("#8c3b2e"),
  roofBlue: hexToInt("#3a5a78"),
  roofGreen: hexToInt("#3f6b4a"),
  window: hexToInt("#bfe2ff"),
  stone: TC.stone,
  stoneDark: hexToInt("#565049"),
  // Interior dressing colours.
  woolRed: hexToInt("#a8443c"),
  woolCream: hexToInt("#e6dbc4"),
  blanket: hexToInt("#6d4a66"),
  ember: hexToInt("#e0762f"),
  candle: hexToInt("#f0d488"),
  goodsGreen: hexToInt("#5f7d43"),
  goodsBlue: hexToInt("#4a6d8c"),
  goodsAmber: hexToInt("#c08a3e"),
  potionTeal: hexToInt("#3f8f7d"),
  potionViolet: hexToInt("#7d5296"),
  paper: hexToInt("#d9d2bd"),
} as const;

/**
 * Subtle deterministic per-voxel brightness jitter so large flat surfaces
 * (plaster walls, roof slopes) read as textured material instead of one
 * uniform colour. `amt` is the max ± fraction (e.g. 0.06 = ±6%).
 */
export function jitterRgb(rgb: number, x: number, y: number, z: number, amt = 0.06): number {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  h = (h ^ (h >>> 13)) >>> 0;
  const f = 1 + ((h % 1000) / 1000 - 0.5) * 2 * amt;
  const r = Math.min(255, Math.max(0, Math.round(((rgb >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((rgb >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((rgb & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

export type Facing = "N" | "S" | "E" | "W"; // door wall (N = -z, S = +z, E = +x, W = -x)

/** One furniture placement inside a prefab, in LOCAL floor coordinates:
 *  (0,0) is the building's INTERIOR min corner (inside the walls), x grows
 *  east, z grows south. `q` quarter-rotates the piece (0..3 × 90°). */
export interface FurniturePlacement {
  kind: FurnitureKind;
  x: number;
  z: number;
  q?: number;
}

export interface WindowSpec {
  side: Facing;
  /** Offset along the wall from its min corner (in blocks). */
  offset: number;
}

export interface BuildingPrefab {
  id: string;
  /** OUTER footprint (walls inclusive). */
  w: number;
  d: number;
  /** Wall height in blocks (interior headroom = wall - 1 above the floor). */
  wall: number;
  roof: number;
  /** Ridge axis of the gabled roof. Defaults to the longer footprint axis. */
  ridge?: "x" | "z";
  door: {
    side: Facing;
    /** Offset along the wall from its min corner; defaults to centred. */
    offset?: number;
    /** Door width in blocks (1..3). Defaults to 1. */
    width?: number;
  };
  windows: WindowSpec[];
  furniture: FurniturePlacement[];
  /** Where the resident/shopkeeper stands, LOCAL interior coords. */
  npcSpot?: { x: number; z: number };
  /** Stone chimney column rising through the roof (LOCAL interior coords —
   *  place it over the hearth). */
  chimney?: { x: number; z: number };
}

/** World-space results of a stamp: where the door and the NPC ended up. */
export interface StampedBuilding {
  /** Outer bounds (walls inclusive). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Floor level: plank layer Y (feet stand at floorY + 1). */
  floorY: number;
  /** Ground cell just OUTSIDE the door (street side). */
  doorOut: { x: number; z: number };
  /** Ground cell just INSIDE the door. */
  doorIn: { x: number; z: number };
  /** World anchor for the resident NPC (interior npcSpot, or doorOut). */
  npc: { x: number; z: number };
}

// ------------------------------------------------------------- furniture
/** Voxel furniture piece: a small grid of [dx, dy, dz, rgb] cells. dy=0 rests
 *  ON the floor (first air layer); dy=-1 recolours the floor layer itself
 *  (rugs). Baked smithy props plug in via `prop`. */
interface FurnitureDef {
  nx: number;
  nz: number;
  cells?: number[];
  /** Reuse a baked blacksmith voxel prop instead of local cells. */
  prop?: string;
}

/** Tiny builder: push one cell. */
function cell(cells: number[], x: number, y: number, z: number, rgb: number): void {
  cells.push(x, y, z, rgb);
}

function makeBed(): FurnitureDef {
  const c: number[] = [];
  // 2 wide (x), 3 long (z): plank frame, blanket, cream pillow at the head.
  for (let x = 0; x < 2; x++)
    for (let z = 0; z < 3; z++) {
      cell(c, x, 0, z, BP.plankDark);
      cell(c, x, 1, z, z === 0 ? BP.woolCream : BP.blanket);
    }
  return { nx: 2, nz: 3, cells: c };
}

function makeTable(): FurnitureDef {
  const c: number[] = [];
  for (let x = 0; x < 2; x++)
    for (let z = 0; z < 2; z++) {
      cell(c, x, 0, z, BP.timber);
      cell(c, x, 1, z, BP.plank);
    }
  cell(c, 0, 2, 0, BP.candle); // a candle on the tabletop
  return { nx: 2, nz: 2, cells: c };
}

function makeStool(): FurnitureDef {
  return { nx: 1, nz: 1, cells: [0, 0, 0, BP.plank] };
}

function makeCounter(): FurnitureDef {
  // 1x1 bar segment, 2 high with a dark top — run several in a row.
  return { nx: 1, nz: 1, cells: [0, 0, 0, BP.plank, 0, 1, 0, BP.plankDark] };
}

function makeShelf(): FurnitureDef {
  // 3 wide, 1 deep, 3 tall against a wall; goods rows in varied colours.
  const c: number[] = [];
  const goods = [BP.goodsAmber, BP.goodsGreen, BP.goodsBlue];
  for (let x = 0; x < 3; x++) {
    cell(c, x, 0, 0, BP.plankDark);
    cell(c, x, 1, 0, goods[x % 3]);
    cell(c, x, 2, 0, BP.plank);
    cell(c, x, 3, 0, goods[(x + 1) % 3]);
  }
  return { nx: 3, nz: 1, cells: c };
}

function makePotionShelf(): FurnitureDef {
  const c: number[] = [];
  const brews = [BP.potionTeal, BP.potionViolet, BP.goodsGreen];
  for (let x = 0; x < 3; x++) {
    cell(c, x, 0, 0, BP.plankDark);
    cell(c, x, 1, 0, brews[x % 3]);
    cell(c, x, 2, 0, BP.plank);
    cell(c, x, 3, 0, brews[(x + 2) % 3]);
  }
  return { nx: 3, nz: 1, cells: c };
}

function makeHearth(): FurnitureDef {
  // 3 wide stone fireplace with a glowing ember box; back sits against a wall.
  const c: number[] = [];
  for (let x = 0; x < 3; x++) {
    cell(c, x, 0, 0, BP.stone);
    cell(c, x, 1, 0, x === 1 ? BP.ember : BP.stone);
    cell(c, x, 2, 0, BP.stone);
  }
  return { nx: 3, nz: 1, cells: c };
}

function makeCauldron(): FurnitureDef {
  const c: number[] = [];
  for (let x = 0; x < 2; x++)
    for (let z = 0; z < 2; z++) {
      cell(c, x, 0, z, BP.stoneDark);
      cell(c, x, 1, z, BP.potionTeal);
    }
  return { nx: 2, nz: 2, cells: c };
}

function makeRugRed(): FurnitureDef {
  const c: number[] = [];
  for (let x = 0; x < 3; x++) for (let z = 0; z < 2; z++) cell(c, x, -1, z, BP.woolRed);
  return { nx: 3, nz: 2, cells: c };
}

function makeDesk(): FurnitureDef {
  const c: number[] = [];
  for (let x = 0; x < 2; x++) {
    cell(c, x, 0, 0, BP.timber);
    cell(c, x, 1, 0, BP.plank);
  }
  cell(c, 1, 2, 0, BP.paper); // ledger on the desktop
  return { nx: 2, nz: 1, cells: c };
}

/** Wrap a baked blacksmith prop as furniture (footprint from the baked grid). */
function fromProp(prop: string): FurnitureDef {
  const b = BLACKSMITH_VOXELS[prop];
  return { nx: b?.nx ?? 1, nz: b?.nz ?? 1, prop };
}

/** The furniture registry: add a piece by registering another def. */
const FURNITURE = {
  bed: makeBed(),
  table: makeTable(),
  stool: makeStool(),
  counter: makeCounter(),
  shelf: makeShelf(),
  potionShelf: makePotionShelf(),
  hearth: makeHearth(),
  cauldron: makeCauldron(),
  rugRed: makeRugRed(),
  desk: makeDesk(),
  // Baked smithy props reused as interior dressing (real voxel grids).
  crate: fromProp("crate"),
  barrel: fromProp("barrelWater"),
  anvil: fromProp("anvil"),
  forge: fromProp("forge01"),
  workbench: fromProp("workbench"),
  shelvingUnit: fromProp("shelvingUnit"),
} satisfies Record<string, FurnitureDef>;

export type FurnitureKind = keyof typeof FURNITURE;

/** Stamp one furniture piece with its LOCAL min corner at world (wx, wz),
 *  standing layer at `standY` (floor voxels sit at standY - 1). */
function stampFurniture(
  w: ChunkWorld,
  kind: FurnitureKind,
  wx: number,
  wz: number,
  standY: number,
  quarter: number,
): void {
  const def = FURNITURE[kind] as FurnitureDef;
  const baked: BakedProp | undefined = def.prop ? BLACKSMITH_VOXELS[def.prop] : undefined;
  const cells = baked ? baked.cells : (def.cells ?? []);
  const nx = baked ? baked.nx : def.nx;
  const nz = baked ? baked.nz : def.nz;
  const q = ((quarter % 4) + 4) % 4;
  for (let i = 0; i < cells.length; i += 4) {
    const lx = cells[i];
    const ly = cells[i + 1];
    const lz = cells[i + 2];
    const rgb = cells[i + 3];
    let rx: number;
    let rz: number;
    switch (q) {
      case 1:
        rx = lz;
        rz = nx - 1 - lx;
        break;
      case 2:
        rx = nx - 1 - lx;
        rz = nz - 1 - lz;
        break;
      case 3:
        rx = nz - 1 - lz;
        rz = lx;
        break;
      default:
        rx = lx;
        rz = lz;
        break;
    }
    w.setColor(clampXZ(wx + rx), clampY(standY + ly), clampXZ(wz + rz), rgb);
  }
}

/** Rotated footprint of a furniture kind (for layout math in prefab defs). */
export function furnitureFootprint(kind: FurnitureKind, quarter = 0): { fw: number; fd: number } {
  const def = FURNITURE[kind] as FurnitureDef;
  return quarter & 1 ? { fw: def.nz, fd: def.nx } : { fw: def.nx, fd: def.nz };
}

// ------------------------------------------------------------- stamping
function fill(
  w: ChunkWorld,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  rgb: number,
): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        w.setColor(clampXZ(x), clampY(y), clampXZ(z), rgb);
}

function carve(
  w: ChunkWorld,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        w.remove(clampXZ(x), clampY(y), clampXZ(z));
}

/** Flatten the footprint pad (fill below, clear above, grass cap). */
function pad(w: ChunkWorld, x0: number, x1: number, z0: number, z1: number, surfaceY: number): void {
  for (let x = x0 - 1; x <= x1 + 1; x++)
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      const gx = clampXZ(x);
      const gz = clampXZ(z);
      for (let y = surfaceY + 1; y <= surfaceY + 24; y++) w.remove(gx, clampY(y), gz);
      for (let y = 0; y <= surfaceY; y++) {
        const cap = y === surfaceY;
        w.setColor(gx, clampY(y), gz, cap ? TC.grass : y >= surfaceY - 2 ? TC.dirt : TC.stone);
      }
    }
}

/**
 * Stamp `prefab` with its outer min corner at world (x0, z0), floor plank layer
 * at `baseY` (the pad surface is baseY - 1). All writes go through the standard
 * `setColor`/`remove` edit path. Returns door/NPC world anchors.
 */
export function stampBuilding(
  w: ChunkWorld,
  prefab: BuildingPrefab,
  x0: number,
  z0: number,
  baseY: number,
): StampedBuilding {
  const x1 = x0 + prefab.w - 1;
  const z1 = z0 + prefab.d - 1;
  const top = baseY + prefab.wall; // first roof layer
  pad(w, x0, x1, z0, z1, baseY - 1);

  // Foundation + plank floor (walls sit on the foundation ring).
  fill(w, x0, x1, baseY - 1, baseY - 1, z0, z1, BP.stone);
  fill(w, x0 + 1, x1 - 1, baseY, baseY, z0 + 1, z1 - 1, BP.plank);
  // Hollow interior: everything above the floor up to the roof line is air.
  carve(w, x0 + 1, x1 - 1, baseY + 1, top + prefab.w + prefab.d, z0 + 1, z1 - 1);

  // Walls (plaster, per-voxel jittered so they read as textured stucco)
  // with timber corner posts + eave beam.
  for (let y = baseY; y < top; y++) {
    for (let x = x0; x <= x1; x++) {
      w.setColor(clampXZ(x), y, clampXZ(z0), jitterRgb(BP.plaster, x, y, z0));
      w.setColor(clampXZ(x), y, clampXZ(z1), jitterRgb(BP.plaster, x, y, z1));
    }
    for (let z = z0; z <= z1; z++) {
      w.setColor(clampXZ(x0), y, clampXZ(z), jitterRgb(BP.plaster, x0, y, z));
      w.setColor(clampXZ(x1), y, clampXZ(z), jitterRgb(BP.plaster, x1, y, z));
    }
    w.setColor(clampXZ(x0), y, clampXZ(z0), BP.timber);
    w.setColor(clampXZ(x1), y, clampXZ(z0), BP.timber);
    w.setColor(clampXZ(x0), y, clampXZ(z1), BP.timber);
    w.setColor(clampXZ(x1), y, clampXZ(z1), BP.timber);
  }
  for (let x = x0; x <= x1; x++) {
    w.setColor(clampXZ(x), top - 1, clampXZ(z0), BP.timber);
    w.setColor(clampXZ(x), top - 1, clampXZ(z1), BP.timber);
  }

  // Windows (glass at eye level, baseY + 2 — one above the floor layer).
  for (const win of prefab.windows) {
    const p = wallPoint(prefab, x0, z0, win.side, win.offset);
    w.setColor(clampXZ(p.x), baseY + 2, clampXZ(p.z), BP.window);
  }

  // Door: a `width`-wide, 2-high hole. The foundation stays solid under it, so
  // the nav scan (solid + 2 air) resolves the door column as walkable.
  const dw = Math.max(1, Math.min(3, prefab.door.width ?? 1));
  const wallLen = prefab.door.side === "N" || prefab.door.side === "S" ? prefab.w : prefab.d;
  const dOff = prefab.door.offset ?? Math.floor((wallLen - dw) / 2);
  let doorMid = { x: x0, z: z0 };
  for (let i = 0; i < dw; i++) {
    const p = wallPoint(prefab, x0, z0, prefab.door.side, dOff + i);
    carve(w, p.x, p.x, baseY, baseY + 2, p.z, p.z);
    // Re-lay a plank threshold so the doorway floor matches the interior.
    w.setColor(clampXZ(p.x), baseY - 1, clampXZ(p.z), BP.plankDark);
    if (i === Math.floor((dw - 1) / 2)) doorMid = { x: p.x, z: p.z };
  }
  const out = outward(prefab.door.side);
  const doorOut = { x: doorMid.x + out.dx, z: doorMid.z + out.dz };
  const doorIn = { x: doorMid.x - out.dx, z: doorMid.z - out.dz };

  // Gabled roof along the ridge axis (default: the longer side).
  const ridge = prefab.ridge ?? (prefab.w >= prefab.d ? "x" : "z");
  if (ridge === "x") {
    const hz = (prefab.d - 1) / 2;
    const czm = z0 + hz;
    for (let i = 0; ; i++) {
      const za = czm - (hz - i);
      const zb = czm + (hz - i);
      if (za > zb + 0.01) break;
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const rza = Math.round(za);
        const rzb = Math.round(zb);
        w.setColor(clampXZ(x), top + i, clampXZ(rza), jitterRgb(prefab.roof, x, top + i, rza));
        w.setColor(clampXZ(x), top + i, clampXZ(rzb), jitterRgb(prefab.roof, x, top + i, rzb));
      }
      if (Math.round(za) === Math.round(zb)) break;
    }
  } else {
    const hx = (prefab.w - 1) / 2;
    const cxm = x0 + hx;
    for (let i = 0; ; i++) {
      const xa = cxm - (hx - i);
      const xb = cxm + (hx - i);
      if (xa > xb + 0.01) break;
      for (let z = z0 - 1; z <= z1 + 1; z++) {
        const rxa = Math.round(xa);
        const rxb = Math.round(xb);
        w.setColor(clampXZ(rxa), top + i, clampXZ(z), jitterRgb(prefab.roof, rxa, top + i, z));
        w.setColor(clampXZ(rxb), top + i, clampXZ(z), jitterRgb(prefab.roof, rxb, top + i, z));
      }
      if (Math.round(xa) === Math.round(xb)) break;
    }
  }
  // Gable end infill so the attic doesn't gape open above the walls.
  const gableSpan = ridge === "x" ? Math.floor((prefab.d - 1) / 2) : Math.floor((prefab.w - 1) / 2);
  for (let i = 1; i < gableSpan; i++) {
    if (ridge === "x") {
      for (let z = z0 + i; z <= z1 - i; z++) {
        w.setColor(clampXZ(x0), top + i - 1, clampXZ(z), jitterRgb(BP.plaster, x0, top + i - 1, z));
        w.setColor(clampXZ(x1), top + i - 1, clampXZ(z), jitterRgb(BP.plaster, x1, top + i - 1, z));
      }
    } else {
      for (let x = x0 + i; x <= x1 - i; x++) {
        w.setColor(clampXZ(x), top + i - 1, clampXZ(z0), jitterRgb(BP.plaster, x, top + i - 1, z0));
        w.setColor(clampXZ(x), top + i - 1, clampXZ(z1), jitterRgb(BP.plaster, x, top + i - 1, z1));
      }
    }
  }

  // Furniture (LOCAL interior coords → world). Standing layer is baseY + 1.
  for (const f of prefab.furniture) {
    stampFurniture(w, f.kind, x0 + 1 + f.x, z0 + 1 + f.z, baseY + 1, f.q ?? 0);
  }

  // Chimney: stone column from the floor through the roof, capped dark.
  if (prefab.chimney) {
    const chx = clampXZ(x0 + 1 + prefab.chimney.x);
    const chz = clampXZ(z0 + 1 + prefab.chimney.z);
    const roofPeak = top + gableSpan;
    for (let y = top; y <= roofPeak + 1; y++) w.setColor(chx, clampY(y), chz, BP.stone);
    w.setColor(chx, clampY(roofPeak + 2), chz, BP.stoneDark);
  }

  const npc = prefab.npcSpot
    ? { x: x0 + 1 + prefab.npcSpot.x, z: z0 + 1 + prefab.npcSpot.z }
    : doorOut;

  return { x0, x1, z0, z1, floorY: baseY, doorOut, doorIn, npc };
}

/** World cell of the `offset`-th block along a wall (min corner = offset 0). */
function wallPoint(
  prefab: BuildingPrefab,
  x0: number,
  z0: number,
  side: Facing,
  offset: number,
): { x: number; z: number } {
  const x1 = x0 + prefab.w - 1;
  const z1 = z0 + prefab.d - 1;
  switch (side) {
    case "N":
      return { x: x0 + offset, z: z0 };
    case "S":
      return { x: x0 + offset, z: z1 };
    case "W":
      return { x: x0, z: z0 + offset };
    case "E":
      return { x: x1, z: z0 + offset };
  }
}

function outward(side: Facing): { dx: number; dz: number } {
  switch (side) {
    case "N":
      return { dx: 0, dz: -1 };
    case "S":
      return { dx: 0, dz: 1 };
    case "W":
      return { dx: -1, dz: 0 };
    case "E":
      return { dx: 1, dz: 0 };
  }
}

// ------------------------------------------------------------- the prefabs
/** Window helper: one window every ~3 blocks along a wall, skipping corners
 *  and the door span. */
function windowsAlong(side: Facing, wallLen: number, skip: number[] = []): WindowSpec[] {
  const out: WindowSpec[] = [];
  for (let o = 2; o <= wallLen - 3; o += 3) {
    if (skip.some((s) => Math.abs(s - o) <= 1)) continue;
    out.push({ side, offset: o });
  }
  return out;
}

/**
 * The Hearthmere building set. Doors are declared toward the street each
 * building fronts in the town plan (see StarterRealm.buildVillage).
 */
export const PREFABS: Record<string, BuildingPrefab> = {
  /** The Hearth & Kettle — common room with hearth, tables and a sleeping
   *  nook; Odette works behind the counter left of the door. */
  inn: {
    id: "inn",
    w: 13,
    d: 10,
    wall: 5,
    roof: BP.roofBlue,
    door: { side: "E", offset: 4, width: 2 },
    windows: [
      ...windowsAlong("E", 10, [4, 5]),
      ...windowsAlong("N", 13),
      ...windowsAlong("S", 13),
    ],
    furniture: [
      // Bar counter along the north wall, keeper's desk + ale barrel behind it.
      { kind: "counter", x: 6, z: 1 },
      { kind: "counter", x: 7, z: 1 },
      { kind: "counter", x: 8, z: 1 },
      { kind: "counter", x: 9, z: 1 },
      { kind: "desk", x: 5, z: 0 },
      { kind: "barrel", x: 0, z: 0 },
      // Common room: hearth on the west wall, two tables with stools, a rug.
      { kind: "hearth", x: 0, z: 4, q: 1 },
      { kind: "rugRed", x: 3, z: 4 },
      { kind: "table", x: 4, z: 5 },
      { kind: "stool", x: 3, z: 5 },
      { kind: "stool", x: 6, z: 6 },
      { kind: "table", x: 7, z: 5 },
      { kind: "stool", x: 7, z: 7 },
      // Sleeping nook: two beds along the south wall.
      { kind: "bed", x: 1, z: 5, q: 0 },
      { kind: "bed", x: 9, z: 5, q: 0 },
    ],
    npcSpot: { x: 7, z: 0 },
    chimney: { x: 0, z: 5 },
  },

  /** Bram's general store — counter facing the door, stocked shelves, crates. */
  generalStore: {
    id: "generalStore",
    w: 9,
    d: 8,
    wall: 4,
    roof: BP.roofGreen,
    door: { side: "S", offset: 4 },
    windows: [...windowsAlong("S", 9, [4]), ...windowsAlong("E", 8)],
    furniture: [
      { kind: "counter", x: 2, z: 3 },
      { kind: "counter", x: 3, z: 3 },
      { kind: "counter", x: 4, z: 3 },
      { kind: "shelf", x: 1, z: 0 },
      { kind: "shelf", x: 4, z: 0 },
      { kind: "stool", x: 0, z: 2 },
      { kind: "rugRed", x: 3, z: 4 },
    ],
    npcSpot: { x: 3, z: 2 },
  },

  /** Silas's apothecary — brewing cauldron, potion shelves, herb desk. */
  apothecary: {
    id: "apothecary",
    w: 9,
    d: 8,
    wall: 4,
    roof: BP.roofRed,
    door: { side: "E", offset: 3 },
    windows: [...windowsAlong("E", 8, [3]), ...windowsAlong("N", 9)],
    furniture: [
      { kind: "counter", x: 4, z: 2 },
      { kind: "counter", x: 4, z: 3 },
      { kind: "counter", x: 4, z: 4 },
      { kind: "potionShelf", x: 1, z: 0 },
      { kind: "potionShelf", x: 0, z: 3, q: 1 },
      { kind: "cauldron", x: 1, z: 4 },
      { kind: "desk", x: 5, z: 0 },
    ],
    npcSpot: { x: 3, z: 3 },
    chimney: { x: 1, z: 5 },
  },

  /** Garrick's smithy — wide workshop door, forge + anvil + bench inside.
   *  No prefab chimney: the baked forge01 prop carries its own tall stack,
   *  which pokes through the roof line by design. */
  smithy: {
    id: "smithy",
    w: 15,
    d: 12,
    wall: 5,
    roof: BP.roofRed,
    door: { side: "W", offset: 4, width: 3 },
    windows: [...windowsAlong("N", 15), ...windowsAlong("S", 15)],
    furniture: [
      { kind: "forge", x: 7, z: 0 },
      { kind: "barrel", x: 2, z: 0 },
      { kind: "anvil", x: 0, z: 7, q: 0 },
      { kind: "workbench", x: 7, z: 6, q: 1 },
    ],
    npcSpot: { x: 4, z: 5 },
  },

  /** Cottage home — hearth, bed, table; two mirrored door variants. */
  homeS: {
    id: "homeS",
    w: 7,
    d: 6,
    wall: 4,
    roof: BP.roofRed,
    door: { side: "S", offset: 3 },
    windows: [...windowsAlong("S", 7, [3]), { side: "N", offset: 3 }],
    furniture: [
      { kind: "bed", x: 0, z: 0 },
      { kind: "hearth", x: 2, z: 0 },
      { kind: "table", x: 3, z: 2 },
      { kind: "stool", x: 2, z: 2 },
    ],
    chimney: { x: 3, z: 0 },
  },
  homeN: {
    id: "homeN",
    w: 7,
    d: 6,
    wall: 4,
    roof: BP.roofBlue,
    door: { side: "N", offset: 3 },
    windows: [...windowsAlong("N", 7, [3]), { side: "S", offset: 3 }],
    furniture: [
      { kind: "bed", x: 3, z: 1, q: 0 },
      { kind: "hearth", x: 0, z: 3, q: 2 },
      { kind: "table", x: 0, z: 0 },
      { kind: "stool", x: 2, z: 2 },
    ],
    chimney: { x: 1, z: 3 },
  },
};
