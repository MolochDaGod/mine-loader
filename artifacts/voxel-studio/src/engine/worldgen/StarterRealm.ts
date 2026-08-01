import { ChunkWorld } from "../core/ChunkWorld";
import { clampXZ, clampY } from "../core/constants";
import { hexToInt } from "../palette";
import { mulberry32 } from "../generators/GeneratorRegistry";
import {
  TERRAIN,
  TC,
  paintTerrain,
  placeTree,
  treeKindFor,
  type TerrainOptions,
} from "./Terrain";
import { BLACKSMITH_VOXELS } from "./blacksmithVoxels.generated";
import { PREFABS, stampBuilding } from "./prefabs";

// ---------------------------------------------------------------------------
// Default world — a large natural landscape with a small settled spawn.
// ---------------------------------------------------------------------------
// Replaces the old cramped "Hearthmere" town. One broad continent of rolling
// hills (a snow mountain in the NW, a smaller ridge in the SE) ringed by ocean
// and sandy beaches, with a small flattened clearing at the origin holding a
// cosy voxel hamlet (plaza, well, a handful of timber cottages) and forests +
// rock outcrops scattered across the countryside.
//
// All terrain comes from the shared `worldgen/Terrain.ts` heightfield so the
// default world, the per-mode battlefields, and the AI terrain generator share
// ONE understanding of natural ground. This module owns ONLY voxel geometry —
// it never imports Engine.ts; the engine spawns entities at the anchors returned
// here. Deterministic from fixed seeds: identical every load.
// ---------------------------------------------------------------------------

// Building-only palette (terrain/foliage colours live in Terrain.TC).
const C = {
  cobble: hexToInt("#9a9387"),
  cobbleDark: hexToInt("#827c70"),
  cobbleLight: hexToInt("#aaa398"),
  cobbleDeep: hexToInt("#6e685e"),
  /** Warm mortar/dirt seams scattered between the stones. */
  cobbleMortar: hexToInt("#8a7f6d"),
  /** Boardwalk plank tones for the town walking paths. */
  plankLight: hexToInt("#b0824e"),
  plankSeam: hexToInt("#684628"),
  plaster: hexToInt("#dccaa2"),
  timber: hexToInt("#5a3a22"),
  plank: hexToInt("#9b6a3c"),
  plankDark: hexToInt("#7a4f2b"),
  roofRed: hexToInt("#8c3b2e"),
  roofBlue: hexToInt("#3a5a78"),
  roofGreen: hexToInt("#3f6b4a"),
  window: hexToInt("#bfe2ff"),
  stone: TC.stone,
  water: TC.water,
  /** Rail steel + gravel ballast for the town train loop. */
  rail: hexToInt("#8f99a4"),
  ballast: hexToInt("#6f6a60"),
  /** Training-yard dummy body + archery-target ring colours. */
  straw: hexToInt("#c9a86a"),
  targetRed: hexToInt("#b03a2c"),
  targetWhite: hexToInt("#e8e2d4"),
};

const GROUND = TERRAIN.ground; // village build elevation (the spawn clearing)

// Shared heightfield config for the default world. A broad continent sized well
// inside the world edit bound (BOUND_XZ) with an ocean ring, leaving open space
// beyond the coast to build into so the world never reads as a small box.
// The world seed varies the noise stack (hills, detail, forests, ore layout)
// while everything the town depends on stays fixed: the origin flat clearing,
// the ocean-ring island shape, and the mountain anchor positions (their local
// noise texture still varies per seed via the shared fbm).
function worldOptions(seed: number): TerrainOptions {
  return {
    seed,
    groundLevel: GROUND,
    hillAmp: 13,
    mountains: [
      { x: -118, z: -104, r: 60, height: 42 },
      { x: 126, z: 110, r: 42, height: 26 },
      { x: 96, z: -120, r: 38, height: 24 },
    ],
    // The settlement flat must cover EVERY stamped structure (inn at x≈-22,
    // farm out to z≈41, smithy at x≈36, rail loop r=56) because prefabs build
    // at a fixed base elevation — on an arbitrary seed a hill inside this
    // radius would bury a building. Hills/forests vary freely beyond it.
    flats: [{ x: 0, z: 0, r: 62, blend: 16 }],
    island: { landRadius: 176, beachRadius: 200 },
  };
}
/** Island ring shared by all seeds (harbor shore scan reads the beach radius). */
const ISLAND_BEACH_R = 200;
const RIM = 206; // outer terrain iteration radius (land + beaches + a little ocean)
const PLAZA_R = 7; // cobbled plaza radius at the spawn clearing

// Town rail loop: a circular track ringing the whole settlement (the smithy
// district reaches x≈36, so the loop sits well outside it), with four stations
// at the compass points. The moving train itself is an engine system (TrainSystem);
// this module only builds the voxel track + platforms and returns the loop
// geometry as data.
const RAIL_R = 56; // loop radius (blocks) around the town center
const RAIL_CX = 0; // loop center
const RAIL_CZ = 0;
const RAIL_BAND = 6; // half-width of the "keep clear" annulus for scenery/trees

/** Low-poly GLB tree kinds available as scattered world scenery. The engine
 *  maps these to prop model URLs (see modelCatalog `sceneryUrl`); this module
 *  only emits the kind + placement so it never imports Engine/URLs. */
export type TreeKind = "oakA" | "oakB" | "pineA" | "pineB" | "bush" | "dead";
/** Blacksmith-pack props that dress the village smithy yard. */
export type BlacksmithKind =
  | "anvil"
  | "barrelWater"
  | "bellow"
  | "blacksmithStand"
  | "crate"
  | "forge01"
  | "forge02"
  | "furRack"
  | "grindstone"
  | "meatRack"
  | "shelvingUnit"
  | "stump"
  | "weaponRack"
  | "weaponRack02"
  | "workbench";
/** Individual RPG weapon prop kinds (`weapon00`…`weapon27`). No longer placed
 * on the starter map (the smithy display was removed at the user's request);
 * kept so AI ops / other builders can still reference them. */
export type WeaponKind = `weapon${string}`;
/** New-pack hazard / landmark props. Only the steam train remains a GLB (it is
 *  a live engine system on the rail loop); the old meteor/bear-trap scenery
 *  props were retired (the voxel meteorite crash sites that replaced them were
 *  later removed too — they read as out-of-place blobs on the landscape). */
export type HazardKind = "steamTrain";
/** Wooden dock pieces forming the shore harbor (split from the docks pack). */
export type DockKind = "dockLarge" | "dockPier" | "dockPlatform";
// The faction-flag landmark and apothecary beaker clusters were retired: their
// GLBs carry black-painted materials that render as solid-black blobs in the
// envmap-less scene and they had no voxel collision. Saved worlds carrying
// stale "flag"/"beaker*" anchors simply skip them (sceneryUrl → null).
/** "The Voxel Series" town-dressing props (TVS packs) — the fountain plaza,
 *  market row, farmstead, watchtowers and gate of the rebuilt town. Each kind
 *  maps to a TVS manifest id in modelCatalog `SCENERY`. */
export type TvsTownKind =
  | "tvsFountain"
  | "tvsLamppost"
  | "tvsTripleLamppost"
  | "tvsStall"
  | "tvsMarketBox"
  | "tvsCrate"
  | "tvsBarrel"
  | "tvsKeg"
  | "tvsStatue"
  | "tvsVillageTree"
  | "tvsVillageBush"
  | "tvsBarn"
  | "tvsWindmill"
  | "tvsHayBale"
  | "tvsFence"
  | "tvsWaterTrough"
  | "tvsWheat"
  | "tvsPumpkin"
  | "tvsPotato"
  | "tvsRangersTower"
  | "tvsRangersTent"
  | "tvsCampfire"
  | "tvsKnightsGate"
  | "tvsKnightsWall"
  | "tvsWizardsTower"
  | "tvsSwordInStone"
  | "tvsCarriage"
  // Castle Ward set (no longer placed on the starter map).
  | "tvsKnightsKeep"
  | "tvsKnightsTower"
  | "tvsKnightsBanner"
  | "tvsKnightsTable"
  | "tvsKnightsChair"
  | "tvsKnightsChest"
  | "tvsKnightsTree"
  | "tvsCathedral"
  | "tvsCathedralStatue"
  | "tvsCathedralTree"
  | "tvsCathedralBush"
  | "tvsGrave"
  | "tvsCrossGrave"
  | "tvsWizardsStone";
/** Frontier-wave props (baked by scripts/src/bake-frontier.mjs): the Yucatan
 *  totem landmark, market stalls, wagon shell, furniture buildables, the Jeff
 *  mascot and the medkit prop. Lazy plain-mesh scenery like the TVS kinds. */
export type FrontierKind =
  | "frontierTohilTotem"
  | "frontierStall"
  | "frontierWagon"
  | "frontierChair"
  | "frontierStoneLantern"
  | "frontierBedFrame"
  | "frontierJeff"
  | "frontierMedicalKit";
export type SceneryKind =
  | TreeKind
  | BlacksmithKind
  | WeaponKind
  | HazardKind
  | DockKind
  | TvsTownKind
  | FrontierKind;

/** One placed scenery prop: which model, where, how big, and its facing. */
export interface SceneryAnchor {
  kind: SceneryKind;
  x: number;
  z: number;
  /** Surface foot height (top solid voxel + 1) the prop base rests on. */
  y: number;
  scale: number;
  yaw: number;
  /**
   * Absolute target world HEIGHT (voxels) the model is normalized to. When
   * omitted the engine falls back to the tree default (`7 * scale`), so existing
   * tree anchors are unaffected; smithy props/weapons set their own size here.
   */
  height?: number;
}

/** One named train stop on the loop (world position + its angle on the circle). */
export interface TrainStop {
  name: string;
  x: number;
  z: number;
  /** Polar angle (radians) of the stop on the loop — the train's path parameter. */
  angle: number;
}

/** The town rail loop as pure data: a circle the TrainSystem drives around. */
export interface TrainTrack {
  cx: number;
  cz: number;
  radius: number;
  /** World Y of the rail TOP surface (where the train's wheels ride). */
  y: number;
  /** Stops in counter-clockwise travel order (increasing angle). */
  stops: TrainStop[];
}

export interface RealmAnchors {
  playerSpawn: { x: number; z: number };
  npcs: {
    guide: P;
    merchant: P;
    elder: P;
    guard: P;
    /** New-town roles (innkeeper at the inn, trainer at the training yard,
     *  stationmaster at the north platform, apothecary at the potion shop,
     *  smith at the smithy workshop). */
    innkeeper: P;
    trainer: P;
    stationmaster: P;
    apothecary: P;
    smith: P;
    /** Frontier market vendors working the wooden stalls on the south lane. */
    trapper: P;
    apiarist: P;
    /** Court Wizard in the Castle Ward courtyard north of the rail loop. */
    wizard: P;
  };
  /** The town rail loop the steam train drives around (built as real voxels). */
  train: TrainTrack;
  critters: Cluster[];
  birds: Cluster[];
  /** Non-bird winged flocks (skywings) — each cluster names its creature kind so
   *  the engine spawns the right species (unlike `birds`, hardwired to "bird"). */
  skyflocks: (Cluster & { kind: string })[];
  stalkers: P[];
  dinos: { kind: string; x: number; z: number }[];
  /** Aquatic creatures spawned into the ocean ring (placement chosen by the
   *  CreatureSystem's wet-column scan; only kind + count are declared here). */
  seaLife: { kind: string; count: number }[];
  scenery: SceneryAnchor[];
}
interface P {
  x: number;
  z: number;
}
interface Cluster {
  x: number;
  z: number;
  count: number;
  spread: number;
}

// --------------------------------------------------------------- helpers
function fillBox(
  w: ChunkWorld,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  color: number,
): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        w.setColor(clampXZ(x), clampY(y), clampXZ(z), color);
}

function removeBox(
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

/** Local standing-ground height at a column, clamped above the waterline. */
function groundAt(w: ChunkWorld, x: number, z: number): number {
  return Math.max(TERRAIN.sea + 1, w.surfaceTop(clampXZ(x), clampXZ(z)));
}

/**
 * Flatten a rectangular footprint so a structure sits on level ground that
 * blends into the surrounding organic terrain: fills any gap up to `surfaceY`
 * and carves away anything above it, then caps with grass.
 */
function levelPad(w: ChunkWorld, cx: number, cz: number, hx: number, hz: number, surfaceY: number): void {
  for (let x = cx - hx; x <= cx + hx; x++)
    for (let z = cz - hz; z <= cz + hz; z++) {
      const gx = clampXZ(x);
      const gz = clampXZ(z);
      for (let y = surfaceY + 1; y <= surfaceY + 24; y++) w.remove(gx, clampY(y), gz);
      for (let y = 0; y <= surfaceY; y++) {
        const cap = y === surfaceY;
        w.setColor(gx, clampY(y), gz, cap ? TC.grass : y >= surfaceY - 2 ? TC.dirt : TC.stone);
      }
    }
}

// ------------------------------------------------------------- structures
/**
 * Deterministic per-column cobblestone tone. A cheap integer hash picks from
 * five stone shades (light → deep, plus warm mortar seams) so streets read as
 * irregular laid stone instead of a flat two-tone checkerboard.
 */
function cobbleColor(x: number, z: number): number {
  let h = (x * 73856093) ^ (z * 19349663);
  h = (h ^ (h >>> 13)) >>> 0;
  const r = h % 20;
  if (r < 4) return C.cobbleLight; // 20%
  if (r < 11) return C.cobble; // 35%
  if (r < 16) return C.cobbleDark; // 25%
  if (r < 18) return C.cobbleDeep; // 10%
  return C.cobbleMortar; // 10%
}

/**
 * Deterministic boardwalk-plank tone for the town walking paths. Planks run
 * as 1-voxel-wide rows along Z, cut into staggered 4-voxel lengths along X;
 * each plank picks one wood shade so paths read as laid timber decking.
 */
function plankColor(x: number, z: number): number {
  const stagger = (z * 2654435761) >>> 0; // per-row plank offset
  const seg = Math.floor((x + (stagger % 4)) / 4);
  let h = (seg * 73856093) ^ (z * 19349663);
  h = (h ^ (h >>> 13)) >>> 0;
  const r = h % 10;
  if (r < 4) return C.plank; // 40%
  if (r < 7) return C.plankDark; // 30%
  if (r < 9) return C.plankLight; // 20%
  return C.plankSeam; // 10%
}

function cobblePlaza(w: ChunkWorld, cx: number, cz: number, r: number): void {
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++) {
      if (x * x + z * z > r * r) continue;
      const gx = clampXZ(cx + x);
      const gz = clampXZ(cz + z);
      w.setColor(gx, GROUND, gz, plankColor(gx, gz));
    }
}

/** Rectangular plank-decked floor at the build elevation (GROUND). */
function cobbleRect(w: ChunkWorld, x0: number, x1: number, z0: number, z1: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      const gx = clampXZ(x);
      const gz = clampXZ(z);
      w.setColor(gx, GROUND, gz, plankColor(gx, gz));
    }
}

/**
 * Stamp a baked blacksmith prop (`blacksmithVoxels.generated.ts`) into the world
 * as real, editable voxels, centred on (cx,cz) with its feet at the surface.
 * `quarter` rotates the footprint by quarter-turns (0..3 × 90°) so each prop can
 * keep its original facing. Returns the rotated footprint (in voxels).
 */
function stampVoxelProp(
  w: ChunkWorld,
  kind: BlacksmithKind,
  cx: number,
  cz: number,
  quarter: number,
): { fw: number; fd: number } {
  const baked = BLACKSMITH_VOXELS[kind];
  if (!baked) return { fw: 0, fd: 0 };
  const { nx, nz, cells } = baked;
  const q = ((quarter % 4) + 4) % 4;
  const fw = q & 1 ? nz : nx; // rotated footprint extent along X
  const fd = q & 1 ? nx : nz; // rotated footprint extent along Z
  const ox = cx - Math.floor(fw / 2);
  const oz = cz - Math.floor(fd / 2);
  const baseY = groundAt(w, cx, cz) + 1;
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
    w.setColor(clampXZ(ox + rx), clampY(baseY + ly), clampXZ(oz + rz), rgb);
  }
  return { fw, fd };
}

function road(w: ChunkWorld, x0: number, z0: number, x1: number, z1: number, half: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2 + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cz = Math.round(z0 + (z1 - z0) * t);
    for (let dx = -half; dx <= half; dx++)
      for (let dz = -half; dz <= half; dz++) {
        const gx = clampXZ(cx + dx);
        const gz = clampXZ(cz + dz);
        const gt = w.columnTop(gx, gz);
        if (gt < 0) continue;
        // Never recolor building walls/roofs the route brushes past — roads
        // only claim columns at (or below) town grade.
        if (gt > GROUND + 2) continue;
        const v = w.get(gx, gt, gz);
        if ((v & 0xffffff) === C.water) continue;
        w.setColor(gx, gt, gz, plankColor(gx, gz));
      }
  }
}

/** Convenience: an anchor whose base rests on the current surface at (x,z). */
function grounded(
  w: ChunkWorld,
  kind: SceneryKind,
  x: number,
  z: number,
  height: number,
  yaw = 0,
): SceneryAnchor {
  return { kind, x, z, y: groundAt(w, x, z) + 1, scale: 1, yaw, height };
}

// -------------------------------------------------------- training yard
/**
 * A fenced practice yard south-west of the plaza: cobbled floor, three voxel
 * training dummies (post + straw body), two archery targets on the south
 * fence, and a couple of stamped smithy props (stump, rack, crate, barrel) so
 * it reads as a working drill ground. Pure voxels — the trainer NPC anchor is
 * returned to the caller.
 */
function buildTrainingYard(w: ChunkWorld): P {
  const cx = -14;
  const cz = 26;
  const hx = 6;
  const hz = 5;
  levelPad(w, cx, cz, hx + 1, hz + 1, GROUND);
  cobbleRect(w, cx - hx, cx + hx, cz - hz, cz + hz);

  // Low plank fence around the perimeter with a gap on the north side (entry).
  for (let x = cx - hx; x <= cx + hx; x++) {
    if (Math.abs(x - cx) > 1) w.setColor(clampXZ(x), GROUND + 1, clampXZ(cz - hz), C.plank);
    w.setColor(clampXZ(x), GROUND + 1, clampXZ(cz + hz), C.plank);
  }
  for (let z = cz - hz; z <= cz + hz; z++) {
    w.setColor(clampXZ(cx - hx), GROUND + 1, clampXZ(z), C.plank);
    w.setColor(clampXZ(cx + hx), GROUND + 1, clampXZ(z), C.plank);
  }

  // Three training dummies in a row across the middle of the yard.
  for (let i = -1; i <= 1; i++) {
    const dx = clampXZ(cx + i * 4);
    const dz = clampXZ(cz + 1);
    w.setColor(dx, GROUND + 1, dz, C.timber); // post
    w.setColor(dx, GROUND + 2, dz, C.straw); // body
    w.setColor(dx, GROUND + 3, dz, C.straw);
    w.setColor(clampXZ(dx - 1), GROUND + 3, dz, C.plank); // arms
    w.setColor(clampXZ(dx + 1), GROUND + 3, dz, C.plank);
    w.setColor(dx, GROUND + 4, dz, C.plaster); // head
  }

  // Two archery targets standing against the south fence (ring face north).
  for (const tx of [cx - 3, cx + 3]) {
    const tz = clampXZ(cz + hz - 1);
    w.setColor(clampXZ(tx), GROUND + 1, tz, C.timber); // stand
    for (let dy = 0; dy < 3; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const ring = Math.abs(dx) + Math.abs(dy - 1);
        w.setColor(
          clampXZ(tx + dx),
          GROUND + 2 + dy,
          tz,
          ring === 0 ? C.targetRed : ring === 1 ? C.targetWhite : C.targetRed,
        );
      }
  }

  // Gear dressing: stump chopping block, a weapon rack, crate + water barrel.
  stampVoxelProp(w, "stump", cx - 4, cz - 3, 0);
  stampVoxelProp(w, "weaponRack02", cx + 4, cz - 3, 2);
  stampVoxelProp(w, "crate", cx + hx - 2, cz + 2, 0);
  stampVoxelProp(w, "barrelWater", cx - hx + 2, cz + 2, 0);

  return { x: cx, z: cz - hz - 2 }; // trainer waits at the gate
}

// ---------------------------------------------------------------- village
/**
 * Stamp the Hearthmere town onto the already-built terrain near the origin.
 * The plaza is the hub; every shop/home is a building PREFAB (walkable
 * furnished interior, door fronting a street) and every door is connected to
 * the plaza by a cobbled street. Shopkeeper NPCs anchor INSIDE their shops at
 * the prefab's npcSpot (the smith is anchored separately by buildSmithy).
 */
function buildVillage(w: ChunkWorld): {
  npcs: Omit<RealmAnchors["npcs"], "smith" | "wizard">;
  anchors: SceneryAnchor[];
} {
  cobblePlaza(w, 0, 0, PLAZA_R);
  const BY = GROUND + 1; // uniform town floor level (pads flatten to GROUND)
  const anchors: SceneryAnchor[] = [];

  // --- the town buildings (prefab layer, walkable interiors) --------------
  // North-west: the inn, door facing east onto the west lane.
  const inn = stampBuilding(w, PREFABS.inn, -30, -16, BY);
  // North: the general store, door facing south down the high street.
  const store = stampBuilding(w, PREFABS.generalStore, -6, -26, BY);
  // South-west: the apothecary's potion shop, door facing east.
  const apoth = stampBuilding(w, PREFABS.apothecary, -28, 8, BY);
  // Cottages: two flanking the north gate road, one by the farm lane, one south of the inn.
  const homeA = stampBuilding(w, PREFABS.homeS, -20, -30, BY);
  const homeB = stampBuilding(w, PREFABS.homeS, 8, -32, BY);
  const homeC = stampBuilding(w, PREFABS.homeN, 6, 26, BY);
  const homeD = stampBuilding(w, PREFABS.homeS, -34, 0, BY);

  // The fenced training yard south-west of the village.
  const trainer = buildTrainingYard(w);

  // --- streets: a cobbled spoke from the plaza to every door --------------
  road(w, -PLAZA_R, 0, inn.doorOut.x, inn.doorOut.z, 1); // west lane: the inn
  road(w, -2, -PLAZA_R, store.doorOut.x, store.doorOut.z, 1); // high street north
  road(w, -5, 5, apoth.doorOut.x, apoth.doorOut.z, 1); // southwest: apothecary
  // On past the store, out through the north gate.
  road(w, store.doorOut.x, store.doorOut.z, -2, -34, 1);
  // Gate-road cottages.
  road(w, -2, -24, homeA.doorOut.x, homeA.doorOut.z, 1);
  road(w, -2, -26, homeB.doorOut.x, homeB.doorOut.z, 1);
  // South lane: market row, then the farm-lane cottage.
  road(w, 0, PLAZA_R, 0, 20, 1);
  road(w, 0, 20, homeC.doorOut.x, homeC.doorOut.z, 1);
  // West-side connections: inn lane down to the apothecary + south cottage.
  road(w, inn.doorOut.x, inn.doorOut.z, apoth.doorOut.x, apoth.doorOut.z, 1);
  road(w, apoth.doorOut.x, apoth.doorOut.z, homeD.doorOut.x, homeD.doorOut.z, 1);
  // Down to the training-yard gate.
  road(w, -4, 8, -5, 23, 1);
  road(w, -5, 23, -14, 24, 1);

  // --- town dressing ---------------------------------------------------
  // (ALL decorative GLB props were removed at the user's request: the TVS
  // palette-strip set first — fountain, lampposts, statue, carriage, trees,
  // gate, rangers camp — and later the frontier dressing too (market stalls,
  // stone lanterns, chair, Jeff mascot, Tohil totem). Their flat single-mesh
  // look clashed with the voxel world and none were interactive. Only
  // functional GLBs remain in the realm: harbor docks/boats, the storage
  // wagon, and the train. The market vendors still stand along the south
  // lane as tradeable NPCs — just without stall props.)

  return {
    npcs: {
      guide: { x: 4, z: -4 },
      merchant: store.npc,
      elder: { x: -4, z: 4 },
      guard: { x: 8, z: 3 },
      innkeeper: inn.npc,
      trainer,
      stationmaster: { x: -33, z: -33 },
      apothecary: apoth.npc,
      // Frontier market vendors standing beside their stalls on the south lane.
      trapper: { x: -2, z: 23 },
      apiarist: { x: 2, z: 21 },
    },
    anchors,
  };
}

// --------------------------------------------------------------- farmstead
/**
 * A tilled farm field south-east of the town (inside the rail loop). The field
 * is real editable voxels. (The TVS crop/barn/windmill/fence GLB props were
 * removed at the user's request — flat teal/beige single-mesh models that
 * clashed with the voxel world.)
 */
function buildFarmstead(w: ChunkWorld): SceneryAnchor[] {
  // Level the whole farm terrace, then till the field.
  levelPad(w, 22, 36, 9, 8, GROUND);
  const FX0 = 17;
  const FX1 = 27;
  const FZ0 = 34;
  const FZ1 = 41;
  for (let x = FX0; x <= FX1; x++)
    for (let z = FZ0; z <= FZ1; z++)
      w.setColor(clampXZ(x), GROUND, clampXZ(z), (x & 1) === 0 ? TC.dirt : TC.grass);

  // Lane from the town's south road out to the field.
  road(w, 6, 28, 16, 30, 1);
  return [];
}

// ------------------------------------------------------------- scatter
/**
 * Plant altitude-zoned forests across the countryside (clear of the hamlet).
 * Every candidate reads the REAL surface height and asks the shared biome
 * zoning (`treeKindFor`) what grows there: mixed broadleaf woods (oak with
 * autumn/golden groves) in the lowlands, conifers on the mid slopes, sparse
 * pines near the treeline, and nothing on beaches or above the snow line.
 * A spacing grid keeps canopies from merging into one blob, and the seed
 * makes every world deal its own forest layout.
 */
function scatterNature(w: ChunkWorld, seed: number): void {
  const rng = mulberry32((0xf0_4e_57 ^ Math.imul(seed, 0x9e3779b1)) >>> 0);
  const VILLAGE_CLEAR = 26; // keep the spawn hamlet open
  const SPREAD = 340; // scatter span across the continent (off-land hits are skipped)
  // Trunk spacing: one tree per 4×4 grid cell (cheap Set test, no O(n²) scan).
  const taken = new Set<number>();
  const cellKey = (x: number, z: number) =>
    ((x + 512) >> 2) * 4096 + ((z + 512) >> 2);
  let planted = 0;
  for (let i = 0; i < 2600 && planted < 560; i++) {
    const x = Math.round((rng() - 0.5) * SPREAD);
    const z = Math.round((rng() - 0.5) * SPREAD);
    if (Math.hypot(x, z) < VILLAGE_CLEAR) continue;
    const key = cellKey(x, z);
    if (taken.has(key)) continue;
    const top = w.surfaceTop(clampXZ(x), clampXZ(z));
    if (top < 0) continue;
    const kind = treeKindFor(top, rng);
    if (!kind) continue;
    placeTree(w, x, z, rng, kind);
    taken.add(key);
    planted++;
  }
  // (Rock outcrops and GLB scatter scenery were removed at the user's request —
  // the altitude-zoned voxel forests are the only countryside dressing.)
}

// --------------------------------------------------------------- harbor
/**
 * Place a wooden-dock harbor on the south shore (the side facing the boat
 * spawn): scan the z+ axis from the village until the terrain drops below the
 * waterline, then anchor the dock pieces straddling the shore — posts in the
 * water, deck above the waterline. Returns the anchors plus the dry shore
 * point so raider spawns can cluster around the harbor. Anchors normalize by
 * model height (same system as every other prop); the engine grounds each
 * piece's bbox bottom at `y`.
 */
function buildHarbor(w: ChunkWorld): { anchors: SceneryAnchor[]; shore: P } {
  // Find the last dry column walking south from the village along x = 8.
  const HX = 8;
  let shoreZ = ISLAND_BEACH_R;
  for (let z = 120; z <= RIM; z++) {
    if (w.surfaceTop(clampXZ(HX), clampXZ(z)) <= TERRAIN.sea) {
      shoreZ = z - 1;
      break;
    }
  }
  // Deck sits just above the waterline; posts submerge. (bbox bottom at y)
  const deckY = TERRAIN.sea - 1;
  const anchors: SceneryAnchor[] = [
    // Main dock running out to sea (long axis native X → yaw 90° to point south).
    { kind: "dockLarge", x: HX, z: shoreZ + 6, y: deckY, scale: 1, yaw: Math.PI / 2, height: 4 },
    // A straight pier alongside, reaching a bit further out.
    { kind: "dockPier", x: HX - 10, z: shoreZ + 5, y: deckY, scale: 1, yaw: 0, height: 3.5 },
    // Small floating platform at the pier's end.
    { kind: "dockPlatform", x: HX - 10, z: shoreZ + 12, y: deckY, scale: 1, yaw: Math.PI / 4, height: 2.5 },
  ];
  return { anchors, shore: { x: HX, z: shoreZ } };
}

// --------------------------------------------------------------- smithy
/**
 * Build Garrick's smithy district east of the plaza: the workshop BUILDING
 * (a prefab with the forge, anvil and workbench stamped inside, Garrick at
 * its npcSpot) plus an open-air cobbled forecourt to its south with the
 * heavy machinery, curing racks and the armory display — the full set of RPG
 * weapons stood up in tidy rows in front of the two weapon racks. Returns the
 * weapon GLB anchors and the smith's world anchor.
 *
 * NOTE: MagicaVoxel exports vary in their up-axis, and a headless build can't
 * verify a model's resting orientation. Anchors normalize by Y-height assuming
 * the longest axis is up; if a weapon ships lying flat it may need a per-kind
 * fix later — placement/scale here is correct, only source orientation is the
 * remaining unknown.
 */
function buildSmithy(w: ChunkWorld): { anchors: SceneryAnchor[]; npc: P } {
  // --- the workshop building (prefab): forge, anvil, bench, Garrick inside --
  const shop = stampBuilding(w, PREFABS.smithy, 12, -8, GROUND + 1);
  road(w, PLAZA_R, 0, shop.doorOut.x, shop.doorOut.z, 1); // east spoke to its door

  // --- the open-air forecourt south of the workshop ------------------------
  // The remaining blacksmith props are STAMPED as real editable voxels (baked
  // from their GLBs into blacksmithVoxels.generated.ts) on a leveled+cobbled
  // grid: heavy machinery at the back, curing racks + weapon racks in front.
  // Each prop's footprint comes from its baked grid; rows are measured so
  // props never collide. The 28 RPG weapons stay GLB anchors on the cobble in
  // front of the racks. (Stump/crate/barrel duplicates live in the training
  // yard; the forecourt keeps only the working-smithy set.)
  const GAP = 1; // gap (voxels) between props in a row
  const ROWGAP = 2; // gap (voxels) between rows
  const MARGIN = 2; // cobble border around the props

  // Rows north -> south. q = footprint quarter-turn (×90°) to keep facing.
  const rows: { kind: BlacksmithKind; q: number }[][] = [
    [
      { kind: "forge02", q: 1 },
      { kind: "bellow", q: 2 },
      { kind: "grindstone", q: 1 },
    ],
    [
      { kind: "furRack", q: 3 },
      { kind: "meatRack", q: 3 },
      { kind: "weaponRack", q: 0 },
      { kind: "weaponRack02", q: 0 },
    ],
  ];

  const fp = (kind: BlacksmithKind, q: number): { fw: number; fd: number } => {
    const b = BLACKSMITH_VOXELS[kind];
    if (!b) return { fw: 1, fd: 1 };
    return { fw: q & 1 ? b.nz : b.nx, fd: q & 1 ? b.nx : b.nz };
  };

  // --- measure: row widths/depths and overall yard footprint --------------
  const rowW = rows.map(
    (r) => r.reduce((s, p) => s + fp(p.kind, p.q).fw, 0) + GAP * (r.length - 1),
  );
  const rowD = rows.map((r) => Math.max(...r.map((p) => fp(p.kind, p.q).fd)));
  const yardW = Math.max(...rowW);

  // Anchor the forecourt just south of the workshop building (its south wall
  // is at z = 3), aligned to the building's west edge.
  const WEST = 12;
  const centerX = WEST + Math.floor(yardW / 2);
  const northZ = 6;

  // --- position every prop (footprint-aware, centred per row) -------------
  const placed: { kind: BlacksmithKind; q: number; cx: number; cz: number }[] = [];
  let zc = northZ;
  for (let r = 0; r < rows.length; r++) {
    const depth = rowD[r];
    let xc = centerX - Math.floor(rowW[r] / 2);
    for (const p of rows[r]) {
      const { fw } = fp(p.kind, p.q);
      placed.push({ kind: p.kind, q: p.q, cx: xc + Math.floor(fw / 2), cz: zc + Math.floor(depth / 2) });
      xc += fw + GAP;
    }
    zc += depth + ROWGAP;
  }
  const southZ = zc - ROWGAP; // south edge of the last (racks) row

  const minX = WEST - MARGIN;
  const maxX = WEST + yardW - 1 + MARGIN;
  const minZ = northZ - MARGIN;
  const maxZ = southZ + MARGIN;

  // --- level the ground flat, then lay the cobble yard, then stamp props ---
  const rectCx = (minX + maxX) >> 1;
  const rectCz = (minZ + maxZ) >> 1;
  levelPad(w, rectCx, rectCz, Math.ceil((maxX - minX) / 2), Math.ceil((maxZ - minZ) / 2), GROUND);
  cobbleRect(w, minX, maxX, minZ, maxZ);
  for (const p of placed) stampVoxelProp(w, p.kind, p.cx, p.cz, p.q);

  // (The 28-weapon GLB display that stood in rows south of the racks was
  // removed at the user's request — non-interactive decorative items don't
  // belong on the starter map. The voxel racks/forge props above remain.)
  return { anchors: [], npc: shop.npc };
}

// --------------------------------------------------------------- railway
/**
 * Build the town rail loop as real editable voxels: a circular gravel bed with
 * timber ties and two steel rails ringing the settlement, plus four station
 * platforms at the compass points (plank deck one step up, posts + canopy).
 * The bed is cut/filled to a constant height so the loop reads as a proper
 * railway with cuttings and embankments through the rolling terrain. Built
 * LAST so it clears any scattered forest trees off the right-of-way. Returns
 * the loop geometry as data for the engine's TrainSystem.
 */
function buildRailLoop(w: ChunkWorld): TrainTrack {
  const R = RAIL_R;
  const BED_HALF = 3.5; // flattened right-of-way half-width
  // --- bed: flatten an annulus strip to GROUND, ballast under the rails ----
  for (let x = RAIL_CX - R - 4; x <= RAIL_CX + R + 4; x++)
    for (let z = RAIL_CZ - R - 4; z <= RAIL_CZ + R + 4; z++) {
      const d = Math.hypot(x - RAIL_CX, z - RAIL_CZ);
      if (Math.abs(d - R) > BED_HALF) continue;
      const gx = clampXZ(x);
      const gz = clampXZ(z);
      // Clear anything above the bed (trees, hillside), then fill to grade.
      for (let y = GROUND + 1; y <= GROUND + 24; y++) w.remove(gx, clampY(y), gz);
      for (let y = 0; y <= GROUND; y++) {
        const cap = y === GROUND;
        const surf = cap
          ? Math.abs(d - R) <= 2.2
            ? C.ballast
            : TC.grass
          : y >= GROUND - 2
            ? TC.dirt
            : TC.stone;
        w.setColor(gx, clampY(y), gz, surf);
      }
    }
  // --- stations: four platforms just INSIDE the loop at the DIAGONALS ------
  // (The compass points collide with the town: the smithy yard reaches x≈50
  // on the east axis. The diagonals are open country on all four sides.)
  // Built BEFORE the ties/rails so each platform's levelPad can't shave the
  // track laid alongside it.
  const stops: TrainStop[] = [
    { name: "Town Central", angle: (-3 * Math.PI) / 4, x: 0, z: 0 }, // NW
    { name: "Smithy Gate", angle: -Math.PI / 4, x: 0, z: 0 }, // NE
    { name: "Harbor Halt", angle: Math.PI / 4, x: 0, z: 0 }, // SE
    { name: "Westwood Halt", angle: (3 * Math.PI) / 4, x: 0, z: 0 }, // SW
  ];
  for (const s of stops) {
    const ux = Math.cos(s.angle);
    const uz = Math.sin(s.angle);
    s.x = Math.round(RAIL_CX + ux * R);
    s.z = Math.round(RAIL_CZ + uz * R);
    // Platform center sits inside the loop, clear of the ballast strip.
    const pcx = Math.round(RAIL_CX + ux * (R - 5));
    const pcz = Math.round(RAIL_CZ + uz * (R - 5));
    // Tangent direction (along the track) — the platform's long axis.
    const txv = -uz;
    const tzv = ux;
    levelPad(w, pcx, pcz, 6, 6, GROUND);
    for (let along = -6; along <= 6; along++)
      for (let across = -1; across <= 1; across++) {
        const px = clampXZ(Math.round(pcx + txv * along + ux * across));
        const pz = clampXZ(Math.round(pcz + tzv * along + uz * across));
        w.setColor(px, GROUND + 1, pz, ((along + across) & 1) === 0 ? C.plank : C.plankDark);
      }
    // Canopy: four timber posts + a flat dark-plank roof over the middle.
    for (const along of [-4, 4])
      for (const across of [-1, 1]) {
        const px = clampXZ(Math.round(pcx + txv * along + ux * across));
        const pz = clampXZ(Math.round(pcz + tzv * along + uz * across));
        for (let y = GROUND + 2; y <= GROUND + 4; y++) w.setColor(px, y, pz, C.timber);
      }
    for (let along = -5; along <= 5; along++)
      for (let across = -2; across <= 2; across++) {
        const px = clampXZ(Math.round(pcx + txv * along + ux * across));
        const pz = clampXZ(Math.round(pcz + tzv * along + uz * across));
        w.setColor(px, GROUND + 5, pz, C.plankDark);
      }
    // Re-ballast the strip beside the platform (its levelPad grass-capped it).
    for (let x = pcx - 8; x <= pcx + 8; x++)
      for (let z = pcz - 8; z <= pcz + 8; z++) {
        const d = Math.hypot(x - RAIL_CX, z - RAIL_CZ);
        if (Math.abs(d - R) <= 2.2) w.setColor(clampXZ(x), GROUND, clampXZ(z), C.ballast);
      }
  }
  // --- ties: timber sleepers across the ballast every few blocks of arc ----
  const tieCount = Math.round((Math.PI * 2 * R) / 3);
  for (let i = 0; i < tieCount; i++) {
    const a = (i / tieCount) * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    for (let t = -1; t <= 1; t++) {
      const tx = clampXZ(Math.round(RAIL_CX + ux * (R + t)));
      const tz = clampXZ(Math.round(RAIL_CZ + uz * (R + t)));
      w.setColor(tx, GROUND, tz, C.timber);
    }
  }
  // --- rails: two continuous steel rings one voxel above the bed -----------
  const steps = Math.round(Math.PI * 2 * R * 4); // fine steps → no gaps
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    for (const rr of [R - 1.2, R + 1.2]) {
      const rx = clampXZ(Math.round(RAIL_CX + ux * rr));
      const rz = clampXZ(Math.round(RAIL_CZ + uz * rr));
      w.setColor(rx, GROUND + 1, rz, C.rail);
    }
  }
  // Rails occupy the GROUND+1 layer, so their top surface is GROUND+2.
  return { cx: RAIL_CX, cz: RAIL_CZ, radius: R, y: GROUND + 2, stops };
}

// ---------------------------------------------------------------- public
// ------------------------------------------------------------------ quarry
/** Open mining quarry east of town — a stepped pit dug through the surface
 *  band into the ore strata, so the underground (coal/iron/gold/lapis/
 *  redstone/diamond veins, lava pools, bedrock floor) is visible and mineable
 *  right away without tunnelling blind. Square benches step down 1 block per
 *  ring, so the player can simply walk in and out. */
export const QUARRY = { x: 74, z: 18, r: 8 };
function buildQuarry(w: ChunkWorld): void {
  for (let dx = -QUARRY.r; dx <= QUARRY.r; dx++)
    for (let dz = -QUARRY.r; dz <= QUARRY.r; dz++) {
      const d = Math.max(Math.abs(dx), Math.abs(dz)); // square rings = benches
      // Center floor rests at y=2 (inside the deep-ore band, one above the
      // ragged bedrock) and each ring outward raises the bench by one.
      const floor = Math.max(2, 2 + (d - 3));
      const gx = clampXZ(QUARRY.x + dx);
      const gz = clampXZ(QUARRY.z + dz);
      // Carve well above local ground too so any tree that landed on the
      // footprint is removed with the terrain.
      for (let y = floor + 1; y <= 60; y++) w.remove(gx, clampY(y), gz);
    }
}

export function buildStarterRealm(world: ChunkWorld, seed = 1): RealmAnchors {
  world.clear();
  // 1) Lay the natural ground from the shared heightfield (seed varies the
  //    hills/detail noise + ore layout; town flats + island ring stay fixed).
  paintTerrain(world, RIM, worldOptions(seed));
  world.flush();
  // 2) Settle the town at the origin clearing (plaza, shops, homes, streets)
  //    plus the farmstead field. (The TVS landmark/castle-ward props were
  //    removed at the user's request.)
  const village = buildVillage(world);
  const farm = buildFarmstead(world);
  // 3) Stamp the smithy district (workshop building + forecourt + armory).
  const smithy = buildSmithy(world);
  const npcs: RealmAnchors["npcs"] = {
    ...village.npcs,
    smith: smithy.npc,
    // The Court Wizard studies on the hills just north of the rail loop
    // (the castle-ward GLB set that used to stand there is gone; his old
    // plateau spot is unlevelled low ground now, so he stands on the rise).
    wizard: { x: 0, z: -66 },
  };
  world.flush();
  // 4) Collect the functional GLB anchors (village shops, farm, smithy,
  //    harbor) — decorative scatter scenery is gone, so this is all of them.
  const harbor = buildHarbor(world);
  const scenery = [...village.anchors, ...farm, ...smithy.anchors, ...harbor.anchors];
  // 5) Dress the countryside with voxel forests (GLB scatter scenery and rock
  //    outcrops were removed at the user's request).
  scatterNature(world, seed);
  // Dig the open test quarry AFTER nature so any tree on its footprint is
  // carved away with the ground.
  buildQuarry(world);
  // 6) Cut the town rail loop LAST so its right-of-way clears any forest
  //    trees that landed on the alignment, then drop its platforms.
  const train = buildRailLoop(world);
  world.flush();

  return {
    // Spawn just off the plaza centre.
    playerSpawn: { x: 4, z: 4 },
    npcs,
    train,
    scenery,
    // Ocean wildlife: peaceful schools plus a few hunters, scattered around the
    // ocean ring by the CreatureSystem (it snaps each to a wet column).
    seaLife: [
      { kind: "clownfish", count: 6 },
      { kind: "bluefish", count: 6 },
      { kind: "ray", count: 2 },
      { kind: "squid", count: 2 },
      { kind: "jellyfish", count: 3 },
      { kind: "shark", count: 2 },
      { kind: "hammershark", count: 1 },
      { kind: "orca", count: 1 },
      { kind: "whale", count: 1 },
    ],
    critters: [
      { x: 44, z: 30, count: 4, spread: 7 },
      { x: -56, z: 52, count: 3, spread: 7 },
      { x: 30, z: -48, count: 3, spread: 7 },
    ],
    birds: [
      { x: 60, z: 60, count: 8, spread: 14 },
      { x: -84, z: -70, count: 6, spread: 14 },
    ],
    // Skywing flocks wheeling over the wilderness, well clear of the village.
    skyflocks: [
      { kind: "skywing", x: -40, z: 90, count: 7, spread: 16 },
      { kind: "skywing", x: 96, z: -40, count: 6, spread: 16 },
    ],
    stalkers: [
      { x: -70, z: -58 },
      { x: -60, z: -70 },
      { x: 64, z: 56 },
    ],
    // A handful of dinos roaming the far wilderness, away from the village: a
    // lone alpha, a couple of adults, and a juvenile pair.
    dinos: [
      { kind: "dino-alpha", x: -96, z: 84 },
      { kind: "dino", x: 92, z: -88 },
      { kind: "dino", x: 108, z: 70 },
      { kind: "dino-juvenile", x: 100, z: 78 },
      { kind: "dino-juvenile", x: -88, z: -96 },
      // Pirate raiders prowling the beach around the harbor docks (the spawn
      // path snaps each to the nearest dry column, so shore-adjacent is safe).
      { kind: "pirate", x: harbor.shore.x - 14, z: harbor.shore.z - 6 },
      { kind: "pirate", x: harbor.shore.x + 12, z: harbor.shore.z - 10 },
      { kind: "pirate", x: harbor.shore.x + 2, z: harbor.shore.z - 18 },
    ],
  };
}
