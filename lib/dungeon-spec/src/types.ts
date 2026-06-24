/**
 * The grid-based modular dungeon map shared across the engine (voxelcraft),
 * the 2D minimap renderer, the pre-made dungeon templates, and the AI dungeon
 * generator (api-server). Keeping the type + normalizer + reference dungeons in
 * one dependency-free lib guarantees the server's generated/validated specs and
 * the client's engine can never drift.
 *
 * The layout is an ASCII grid: each character is one square cell (see
 * DUNGEON_CHARS) encoding both whether the cell is solid rock (a wall) or carved
 * open floor, AND an optional feature/role baked onto an open cell (lava/water
 * pool, spike trap, chest, crystal, torch, statue, pillar, altar, well, ritual,
 * door, cracked-wall passage, the player entrance, enemy spawns, the boss). The
 * engine's `genDungeon` turns this into a fully enclosed 3D voxel dungeon.
 * Measurements are in voxels; world footprint = grid size × cellSize and must
 * fit the chunk (set by world.chunkIdx).
 */
export interface DungeonRoom {
  /** Label shown on the 2D minimap. */
  name: string;
  /** Room rect in GRID cells (origin + size). */
  x: number;
  z: number;
  w: number;
  l: number;
  /** Ceiling height in blocks above the floor for cells inside this rect. */
  height: number;
}

export interface DungeonSpec {
  kind: "dungeon";
  /** World blocks per grid cell. */
  cellSize: number;
  /** Floor surface Y (entities stand at floorY + 1). */
  floorY: number;
  /** Ceiling height (blocks) for open cells not inside any room rect. */
  corridorHeight: number;
  /** Solid wall/void block. Default "brickGrey". */
  wallBlock?: string;
  /** Floor cap block. Default "stone". */
  floorBlock?: string;
  /** Ceiling cap block. Default "brickDark". */
  ceilingBlock?: string;
  /** Unbreakable bedrock layers at the very bottom. Default 2. */
  bedrockLayers?: number;
  /** ASCII layout rows (top→bottom = +z). Each char is one cell. */
  cells: string[];
  /** Optional per-room ceiling heights + labels (rects in grid cells). */
  rooms?: DungeonRoom[];
  /** Boss name/scale; its position comes from the 'B' cell in the grid. */
  boss?: { name: string; scale?: number } | null;
}
