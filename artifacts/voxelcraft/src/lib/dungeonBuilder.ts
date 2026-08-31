/**
 * Pure (THREE-free, headless-testable) modular dungeon builder. Turns a
 * grid-based `DungeonSpec` (an ASCII map, see `DUNGEON_CHARS`) into:
 *   - per-(x,z) voxel COLUMNS (`dungeonColumn`) the engine's `genDungeon`
 *     converts into its `colMap`, plus the walkable `height` for that column;
 *   - feature CONTENT (`dungeonContent`): props, spike hazards, enemy + boss
 *     spawns and the player entrance, all in WORLD coordinates.
 *
 * The "modular kit" (`KIT`) is the single source of truth mapping each feature
 * to the blocks/props/hazards it lays down, so the geometry and the imperative
 * content spawn can never drift. Solid cells (rock walls) enclose carved rooms;
 * each room gets its own ceiling height (stepped ceilings) and a solid cap, so
 * the dungeon is fully enclosed. Cracked-wall cells are solid but mineable —
 * mine through them to open a hidden passage.
 */
import type { DungeonSpec } from "./editorTypes";

export type DungeonFeature =
  | "lava"
  | "water"
  | "well"
  | "spike"
  | "chest"
  | "crystal"
  | "altar"
  | "pillar"
  | "torch"
  | "statue"
  | "ritual"
  | "door"
  | "cracked";

export type DungeonRole = "entrance" | "boss" | "enemy" | "door";

export interface CellInfo {
  open: boolean;
  feature: DungeonFeature | null;
  role: DungeonRole | null;
}

/**
 * Minecraft-style dungeon liquid depth: water/lava pools are this many blocks
 * deep (surface flush with the floor, body sunk below). Wells use the same
 * depth so all fluids share one vertical band for flow sim + bedrock clearance.
 */
export const LIQUID_POOL_DEPTH = 4;

interface KitEntry {
  /** Fill the carved cell with a fluid (sunken pool flush with the floor). */
  fill?: "lava" | "water";
  /** How many blocks below the floor the pool is sunk. */
  fillDepth?: number;
  /** Override the floor-cap block for this cell. */
  floorBlock?: string;
  /** A prop placed at the cell center (model key from the asset catalog). */
  prop?: { model: string; scale?: number; yaw?: number };
  /** A spike hazard that damages the player standing on the cell. */
  spike?: { damage: number; radius: number };
}

/**
 * The modular kit: feature → blocks/props/hazards. Only references model keys
 * that exist in the asset catalog (dungeon OBJ props + a few GLB props).
 */
const KIT: Record<DungeonFeature, KitEntry> = {
  lava: { fill: "lava", fillDepth: LIQUID_POOL_DEPTH },
  water: { fill: "water", fillDepth: LIQUID_POOL_DEPTH },
  well: { fill: "water", fillDepth: LIQUID_POOL_DEPTH, floorBlock: "brickGrey" },
  spike: { spike: { damage: 8, radius: 1.8 }, prop: { model: "bear_trap" } },
  chest: { prop: { model: "dungeon_chest" } },
  crystal: { floorBlock: "ice" },
  altar: { floorBlock: "brickDark", prop: { model: "dungeon_potion", scale: 1.5 } },
  pillar: { prop: { model: "pillar", scale: 1 } },
  torch: { prop: { model: "torch" } },
  statue: { prop: { model: "knight_statue" } },
  ritual: { floorBlock: "brickRed", prop: { model: "torch" } },
  // Frame + leaf; leaf is opened by Play-mode interact (E). Yaw is set in
  // dungeonContent() so the door sits flush on the corridor wall (±90°).
  door: { prop: { model: "door_frame" } },
  cracked: {},
};

/** Map one grid character to its cell semantics. Unknown/space/'#' = solid. */
function parseCell(ch: string): CellInfo {
  switch (ch) {
    case ".":
      return { open: true, feature: null, role: null };
    case "D":
      return { open: true, feature: "door", role: "door" };
    case "E":
      return { open: true, feature: null, role: "entrance" };
    case "B":
      return { open: true, feature: null, role: "boss" };
    case "e":
      return { open: true, feature: null, role: "enemy" };
    case "L":
      return { open: true, feature: "lava", role: null };
    case "~":
      return { open: true, feature: "water", role: null };
    case "^":
      return { open: true, feature: "spike", role: null };
    case "C":
      return { open: true, feature: "chest", role: null };
    case "*":
      return { open: true, feature: "crystal", role: null };
    case "A":
      return { open: true, feature: "altar", role: null };
    case "O":
      return { open: true, feature: "well", role: null };
    case "I":
      return { open: true, feature: "pillar", role: null };
    case "T":
      return { open: true, feature: "torch", role: null };
    case "S":
      return { open: true, feature: "statue", role: null };
    case "R":
      return { open: true, feature: "ritual", role: null };
    case "K":
      // a cracked wall: solid (blocks the way) but MINEABLE — dig through it.
      return { open: false, feature: "cracked", role: null };
    default:
      return { open: false, feature: null, role: null };
  }
}

export interface ResolvedDungeon {
  spec: DungeonSpec;
  /** Grid dimensions (cells). */
  gw: number;
  gh: number;
  /** World blocks per cell. */
  cell: number;
  /** World origin of grid cell (0,0). */
  ox: number;
  oz: number;
  /** World footprint. */
  worldW: number;
  worldL: number;
  floorY: number;
  /** Topmost solid Y (room ceiling cap top + 1 of all rooms). */
  capTop: number;
  /** Top of the unbreakable bedrock (below the floor). */
  bedrockTop: number;
  bedrockBottom: number;
  wallBlock: string;
  floorBlock: string;
  ceilingBlock: string;
  /** Water surface level (= floorY) for swim detection in water pools. */
  waterLevel: number;
  cellInfo: CellInfo[];
  /** Per-cell ceiling height (blocks above floor). */
  ceil: Int32Array;
  /** Per-cell: 1 = unbreakable solid wall/void. */
  solid: Uint8Array;
  /** Per-cell: 1 = cracked wall (solid but mineable). */
  mineable: Uint8Array;
}

/** Resolve a spec into derived grids + vertical levels (pure, deterministic). */
export function resolveDungeon(spec: DungeonSpec): ResolvedDungeon {
  const cell = Math.max(2, Math.trunc(spec.cellSize));
  const gh = spec.cells.length;
  const gw = spec.cells.reduce((m, r) => Math.max(m, r.length), 1);
  const floorY = Math.trunc(spec.floorY);
  const corridorHeight = Math.max(1, Math.trunc(spec.corridorHeight));
  const bedrockLayers = Math.max(1, Math.trunc(spec.bedrockLayers ?? 2));
  const wallBlock = spec.wallBlock ?? "brickGrey";
  const floorBlock = spec.floorBlock ?? "stone";
  const ceilingBlock = spec.ceilingBlock ?? "brickDark";

  const cellInfo = new Array<CellInfo>(gw * gh);
  const ceil = new Int32Array(gw * gh);
  const solid = new Uint8Array(gw * gh);
  const mineable = new Uint8Array(gw * gh);
  ceil.fill(corridorHeight);

  for (let gz = 0; gz < gh; gz++) {
    const row = spec.cells[gz] ?? "";
    for (let gx = 0; gx < gw; gx++) {
      const ch = gx < row.length ? row[gx] : "#";
      const info = parseCell(ch);
      const idx = gz * gw + gx;
      cellInfo[idx] = info;
      if (!info.open) {
        if (info.feature === "cracked") mineable[idx] = 1;
        else solid[idx] = 1;
      }
    }
  }

  let maxCeil = corridorHeight;
  for (const rm of spec.rooms ?? []) {
    const h = Math.max(1, Math.trunc(rm.height));
    maxCeil = Math.max(maxCeil, h);
    for (let dz = 0; dz < rm.l; dz++) {
      for (let dx = 0; dx < rm.w; dx++) {
        const gx = rm.x + dx;
        const gz = rm.z + dz;
        if (gx < 0 || gx >= gw || gz < 0 || gz >= gh) continue;
        const idx = gz * gw + gx;
        if (h > ceil[idx]) ceil[idx] = h;
      }
    }
  }

  // Leave room under the floor for LIQUID_POOL_DEPTH fluid + a stone buffer so
  // pools never collide with unbreakable bedrock (was floorY-3 → only ~2 deep).
  const bedrockTop = floorY - LIQUID_POOL_DEPTH - 1;
  const bedrockBottom = bedrockTop - bedrockLayers + 1;
  const capTop = floorY + maxCeil + 1;

  return {
    spec,
    gw,
    gh,
    cell,
    ox: 0,
    oz: 0,
    worldW: gw * cell,
    worldL: gh * cell,
    floorY,
    capTop,
    bedrockTop,
    bedrockBottom,
    wallBlock,
    floorBlock,
    ceilingBlock,
    waterLevel: floorY,
    cellInfo,
    ceil,
    solid,
    mineable,
  };
}

export interface DungeonSeg {
  y: number;
  block: string;
}

export interface DungeonColumnResult {
  /** Stacked block segments (bottom→top) for this world column. */
  segs: DungeonSeg[];
  /** Topmost walkable solid surface (drives `heights`/`surfaceY`). */
  height: number;
}

/** Which grid cell a world column belongs to (or null if outside the grid). */
function cellAt(d: ResolvedDungeon, wx: number, wz: number): CellInfo | null {
  const gx = Math.floor((wx - d.ox) / d.cell);
  const gz = Math.floor((wz - d.oz) / d.cell);
  if (gx < 0 || gx >= d.gw || gz < 0 || gz >= d.gh) return null;
  return d.cellInfo[gz * d.gw + gx] ?? null;
}

/**
 * Build the full voxel column at world (wx,wz). Solid cells (and everything
 * outside the grid) are floor-to-ceiling rock; open cells are carved rooms with
 * a floor cap, optional fluid pool / crystal cluster, and a stepped ceiling cap.
 */
export function dungeonColumn(
  d: ResolvedDungeon,
  wx: number,
  wz: number,
): DungeonColumnResult {
  const gx = Math.floor((wx - d.ox) / d.cell);
  const gz = Math.floor((wz - d.oz) / d.cell);
  const inGrid = gx >= 0 && gx < d.gw && gz >= 0 && gz < d.gh;
  const info = inGrid ? d.cellInfo[gz * d.gw + gx] : null;
  const segs: DungeonSeg[] = [];

  // unbreakable bedrock at the very bottom
  for (let y = d.bedrockBottom; y <= d.bedrockTop; y++)
    segs.push({ y, block: "deep" });

  if (!info || !info.open) {
    // solid rock wall / void / cracked wall, full height to the cap
    const block = info && info.feature === "cracked" ? "brickDark" : d.wallBlock;
    for (let y = d.bedrockTop + 1; y <= d.capTop; y++) segs.push({ y, block });
    return { segs, height: d.capTop };
  }

  const ceilH = d.ceil[gz * d.gw + gx];
  const kit = info.feature ? KIT[info.feature] : undefined;
  let height: number;

  if (kit?.fill) {
    const depth = Math.max(1, kit.fillDepth ?? LIQUID_POOL_DEPTH);
    const poolFloor = d.floorY - depth;
    // Stone buffer under the pool (never overlaps bedrock; bedrockTop is below poolFloor).
    for (let y = d.bedrockTop + 1; y <= poolFloor; y++)
      segs.push({ y, block: "stone" });
    const fluid = kit.fill === "lava" ? "lava" : "water";
    // `depth` full fluid cells: poolFloor+1 … floorY (inclusive) = depth blocks.
    for (let y = poolFloor + 1; y <= d.floorY; y++) segs.push({ y, block: fluid });
    // Water swims (surface below the player) — report the pool floor so the
    // water test triggers. Lava is non-solid for collision but its DoT/buoyancy
    // is driven by the lava block itself, so treat it like a normal floor here.
    height = kit.fill === "lava" ? d.floorY : poolFloor;
  } else {
    for (let y = d.bedrockTop + 1; y <= d.floorY - 1; y++)
      segs.push({ y, block: "stone" });
    segs.push({ y: d.floorY, block: kit?.floorBlock ?? d.floorBlock });
    if (info.feature === "crystal") {
      const cx = d.ox + gx * d.cell + (d.cell >> 1);
      const cz = d.oz + gz * d.cell + (d.cell >> 1);
      if (wx === cx && wz === cz) {
        const top = d.floorY + Math.min(3, ceilH);
        for (let y = d.floorY + 1; y <= top; y++) segs.push({ y, block: "ice" });
      }
    }
    height = d.floorY;
  }

  // stepped ceiling: solid cap from above the room's open height to the global cap
  for (let y = d.floorY + ceilH + 1; y <= d.capTop; y++)
    segs.push({ y, block: d.ceilingBlock });

  return { segs, height };
}

export interface DungeonProp {
  model: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  scale: number;
}

export interface DungeonSpike {
  x: number;
  z: number;
  y: number;
  radius: number;
  damage: number;
}

export interface DungeonEnemySpawn {
  x: number;
  z: number;
  packId?: string;
}

/** SI furniture along room walls — chairs, tables, cages, lanterns (existing OBJ pack). */
function dressRooms(d: ResolvedDungeon, props: DungeonProp[]): void {
  const rooms = d.spec.rooms ?? [];
  const infoAt = (gx: number, gz: number) => {
    if (gx < 0 || gz < 0 || gx >= d.gw || gz >= d.gh) return null;
    return d.cellInfo[gz * d.gw + gx];
  };
  const cx = (gx: number) => d.ox + gx * d.cell + d.cell / 2;
  const cz = (gz: number) => d.oz + gz * d.cell + d.cell / 2;
  const y = d.floorY + 1;
  const themes = ["mess", "cells", "library", "store"] as const;
  for (let ri = 0; ri < rooms.length; ri++) {
    const r = rooms[ri]!;
    const theme = themes[ri % themes.length]!;
    const wallCells: { gx: number; gz: number }[] = [];
    for (let z = r.z; z < r.z + r.l; z++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const info = infoAt(x, z);
        if (!info?.open || info.role || info.feature) continue;
        const wallN = !infoAt(x, z - 1)?.open;
        const wallS = !infoAt(x, z + 1)?.open;
        const wallW = !infoAt(x - 1, z)?.open;
        const wallE = !infoAt(x + 1, z)?.open;
        if (wallN || wallS || wallW || wallE) wallCells.push({ gx: x, gz: z });
      }
    }
    const pickCell = (i: number) => wallCells[i % Math.max(1, wallCells.length)];
    const place = (i: number, model: string, scale = 1, yaw = 0) => {
      const c = pickCell(i);
      if (!c || !wallCells.length) return;
      props.push({ model, x: cx(c.gx), z: cz(c.gz), y, yaw, scale });
    };
    if (theme === "mess") {
      place(0, "dungeon_table", 1, 0);
      place(1, "dungeon_chair", 1, Math.PI / 2);
      place(2, "dungeon_chair", 1, -Math.PI / 2);
      place(3, "crate", 1, 0.2);
    } else if (theme === "cells") {
      place(0, "dungeon_cage", 1, Math.PI / 2);
      place(1, "dungeon_cage", 1, -Math.PI / 2);
      place(2, "dungeon_bench", 1, 0);
    } else if (theme === "library") {
      place(0, "dungeon_bookshelf", 1, 0);
      place(1, "dungeon_armchair", 1, Math.PI);
      place(2, "dungeon_lantern", 1, 0);
    } else {
      place(0, "crate", 1, 0);
      place(1, "dungeon_table", 1, 0.3);
      place(2, "dungeon_barstool", 1, 0);
    }
    place(4, "torch", 1, 0);
    place(5, "dungeon_tile_flat", 1, 0);
  }
}

export interface DungeonContent {
  props: DungeonProp[];
  spikes: DungeonSpike[];
  enemies: DungeonEnemySpawn[];
  spawn: { x: number; y: number; z: number };
  boss: { x: number; z: number; name: string; scale?: number } | null;
}

/** World-space feature content (props/hazards/spawns) derived from the kit. */
export function dungeonContent(d: ResolvedDungeon): DungeonContent {
  const props: DungeonProp[] = [];
  const spikes: DungeonSpike[] = [];
  const enemies: DungeonEnemySpawn[] = [];
  let spawn: { x: number; y: number; z: number } | null = null;
  let firstFloor: { x: number; z: number } | null = null;
  let boss: DungeonContent["boss"] = null;

  const cx = (gx: number) => d.ox + gx * d.cell + d.cell / 2;
  const cz = (gz: number) => d.oz + gz * d.cell + d.cell / 2;

  for (let gz = 0; gz < d.gh; gz++) {
    for (let gx = 0; gx < d.gw; gx++) {
      const info = d.cellInfo[gz * d.gw + gx];
      if (!info || !info.open) continue;
      const wx = cx(gx);
      const wz = cz(gz);
      if (!firstFloor) firstFloor = { x: wx, z: wz };
      if (info.role === "entrance" && !spawn)
        spawn = { x: wx, y: d.floorY + 2, z: wz };
      if (info.role === "boss")
        boss = {
          x: wx,
          z: wz,
          name: d.spec.boss?.name ?? "Boss",
          scale: d.spec.boss?.scale ?? 2.2,
        };
      if (info.role === "enemy") {
        const room = (d.spec.rooms ?? []).find(
          (rm) => gx >= rm.x && gx < rm.x + rm.w && gz >= rm.z && gz < rm.z + rm.l,
        );
        enemies.push({
          x: wx,
          z: wz,
          packId: room ? `pack-${room.name}` : undefined,
        });
      }
      const kit = info.feature ? KIT[info.feature] : undefined;
      if (kit?.prop) {
        // Orient doors along the solid-wall axis: if N/S neighbors are solid,
        // face E-W (±90°); if E/W solid, face N-S (0). Puts the leaf "up on
        // the wall" instead of floating in the corridor center.
        let yaw = kit.prop.yaw ?? 0;
        if (info.feature === "door") {
          const solid = (x: number, z: number) => {
            if (x < 0 || z < 0 || x >= d.gw || z >= d.gh) return true;
            const c = d.cellInfo[z * d.gw + x];
            return !c || !c.open;
          };
          const ns = solid(gx, gz - 1) || solid(gx, gz + 1);
          const ew = solid(gx - 1, gz) || solid(gx + 1, gz);
          if (ns && !ew) yaw = Math.PI / 2;
          else if (ew && !ns) yaw = 0;
          else yaw = ns ? Math.PI / 2 : 0;
        }
        props.push({
          model: kit.prop.model,
          x: wx,
          z: wz,
          y: d.floorY + 1,
          yaw,
          scale: kit.prop.scale ?? 1,
        });
        // Companion door leaf (same pose); engine tags it for E-open swing
        if (info.feature === "door") {
          props.push({
            model: "door",
            x: wx,
            z: wz,
            y: d.floorY + 1,
            yaw,
            scale: 1,
          });
        }
      }
      if (kit?.spike)
        spikes.push({
          x: wx,
          z: wz,
          y: d.floorY + 1,
          radius: kit.spike.radius,
          damage: kit.spike.damage,
        });
    }
  }

  dressRooms(d, props);

  if (!spawn)
    spawn = firstFloor
      ? { x: firstFloor.x, y: d.floorY + 2, z: firstFloor.z }
      : { x: d.worldW / 2, y: d.floorY + 2, z: d.worldL / 2 };

  return { props, spikes, enemies, spawn, boss };
}

/** Convenience: the player spawn point for a spec (used by map templates). */
export function dungeonSpawnPoint(spec: DungeonSpec): {
  x: number;
  y: number;
  z: number;
} {
  return dungeonContent(resolveDungeon(spec)).spawn;
}
