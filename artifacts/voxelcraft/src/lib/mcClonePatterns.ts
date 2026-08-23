/**
 * minecraft-threejs-clone (dgreenheck) → Grudge Mine-Loader production bridge.
 *
 * Reference: https://github.com/dgreenheck/minecraft-threejs-clone
 * Live demo: https://dgreenheck.github.io/minecraft-threejs-clone/
 *
 * Mine-Loader / voxelcraft already owns Codex blocks, chunk worlds, FPS
 * pointer-lock, crafting, and fleet deploy. This module freezes the **patterns**
 * we adopt from the tutorial clone so we can improve FPS, toolbar, break/place,
 * biomes/resources, and save/load without forking a second game client.
 *
 * All exports are pure data / pure functions (unit-testable).
 */

/** Upstream package modules (for agents + pipeline ledger). */
export const MC_CLONE_SOURCE = {
  repo: "https://github.com/dgreenheck/minecraft-threejs-clone",
  demo: "https://dgreenheck.github.io/minecraft-threejs-clone/",
  scripts: [
    "scripts/main.js",
    "scripts/player.js",
    "scripts/physics.js",
    "scripts/world.js",
    "scripts/worldChunk.js",
    "scripts/blocks.js",
    "scripts/dataStore.js",
    "scripts/ui.js",
    "scripts/modelLoader.js",
    "scripts/rng.js",
  ],
  assets: {
    textures: [
      "dirt",
      "grass",
      "grass_side",
      "stone",
      "sand",
      "snow",
      "snow_side",
      "coal_ore",
      "iron_ore",
      "tree_side",
      "tree_top",
      "leaves",
      "jungle_tree_side",
      "jungle_tree_top",
      "jungle_leaves",
      "cactus_side",
      "cactus_top",
    ],
    models: ["pickaxe.glb"],
  },
} as const;

/** Game-flow beats from the clone → our product routes. */
export const MC_CLONE_GAME_FLOW = [
  {
    step: "boot",
    clone: "index.html + main.js: renderer, scene, world.generate()",
    grudge: "App → /#/lobby → roster → /#/play bootstrap",
  },
  {
    step: "world",
    clone: "World + WorldChunk: noise height, biomes, trees, ores, clouds",
    grudge: "chunkWorld/* + seed protocol + Codex cat:<slug> placement",
  },
  {
    step: "lock_play",
    clone: "PointerLockControls lock → physics + player update",
    grudge: "VoxelEngine play mode + pointer lock on canvas",
  },
  {
    step: "break_place",
    clone: "Center raycast → selection helper → LMB remove/add block",
    grudge: "crosshairTarget + held place/break + block item drops",
  },
  {
    step: "toolbar",
    clone: "Digit 0–8 = empty dig tool or block id hotbar",
    grudge: "HOTBAR_SIZE 9 keys 1–9 + resolveHeldItem",
  },
  {
    step: "viewmodel",
    clone: "tool.container parented to camera + swing animation",
    grudge: "heldHolder on camera + equip/swing/bob/recoil",
  },
  {
    step: "persist",
    clone: "dataStore player edits per chunk",
    grudge: "worldShare / lobby worlds / Railway flush",
  },
  {
    step: "craft_inventory",
    clone: "TODO in upstream clone",
    grudge: "CraftingBench 5×5 grid + RECIPES book + Codex items",
  },
] as const;

/**
 * Numeric block ids from clone `blocks.js` → Mine-Loader terrain / inventory ids.
 * Terrain primitives stay bare; ores map to materials for drops + craft.
 */
export type McCloneBlockDef = {
  cloneId: number;
  cloneName: string;
  /** Engine terrain type when placeable as world cell */
  terrainType: string | null;
  /** Inventory / material id when harvested or crafted */
  materialId: string | null;
  /** Prefer cat: slug when placing from Codex (optional) */
  catSlug?: string;
  visible: boolean;
  resource?: boolean;
  /** Simplex scarcity/scale from clone (ore generation hints) */
  scarcity?: number;
  scale?: { x: number; y: number; z: number };
};

export const MC_CLONE_BLOCKS: McCloneBlockDef[] = [
  { cloneId: 0, cloneName: "empty", terrainType: null, materialId: null, visible: false },
  { cloneId: 1, cloneName: "grass", terrainType: "grass", materialId: "grass_block", visible: true },
  { cloneId: 2, cloneName: "dirt", terrainType: "dirt", materialId: "dirt", visible: true },
  {
    cloneId: 3,
    cloneName: "stone",
    terrainType: "stone",
    materialId: "stone",
    visible: true,
    resource: true,
    scarcity: 0.8,
    scale: { x: 30, y: 30, z: 30 },
  },
  {
    cloneId: 4,
    cloneName: "coal_ore",
    terrainType: "stone",
    materialId: "coal",
    catSlug: "coal-ore",
    visible: true,
    resource: true,
    scarcity: 0.8,
    scale: { x: 20, y: 20, z: 20 },
  },
  {
    cloneId: 5,
    cloneName: "iron_ore",
    terrainType: "stone",
    materialId: "raw_iron",
    catSlug: "iron-vein",
    visible: true,
    resource: true,
    scarcity: 0.9,
    scale: { x: 40, y: 40, z: 40 },
  },
  { cloneId: 6, cloneName: "tree", terrainType: "log", materialId: "oak_log", visible: true },
  { cloneId: 7, cloneName: "leaves", terrainType: "leaves", materialId: null, visible: true },
  { cloneId: 8, cloneName: "sand", terrainType: "sand", materialId: "sand", visible: true },
  { cloneId: 9, cloneName: "cloud", terrainType: null, materialId: null, visible: true },
  { cloneId: 10, cloneName: "snow", terrainType: "snow", materialId: "snow", visible: true },
  { cloneId: 11, cloneName: "jungleTree", terrainType: "log", materialId: "oak_log", visible: true },
  { cloneId: 12, cloneName: "jungleLeaves", terrainType: "leaves", materialId: null, visible: true },
  { cloneId: 13, cloneName: "cactus", terrainType: "cactus", materialId: "cactus", visible: true },
  { cloneId: 14, cloneName: "jungleGrass", terrainType: "grass", materialId: "grass_block", visible: true },
  // Extended from minecraft_block_pack.glb (Minecraft pack codex · 2026-08)
  {
    cloneId: 15,
    cloneName: "gold_ore",
    terrainType: "stone",
    materialId: "raw_gold",
    visible: true,
    resource: true,
    scarcity: 0.92,
    scale: { x: 45, y: 45, z: 45 },
  },
  {
    cloneId: 16,
    cloneName: "diamond_ore",
    terrainType: "stone",
    materialId: "diamond",
    visible: true,
    resource: true,
    scarcity: 0.96,
    scale: { x: 55, y: 55, z: 55 },
  },
  {
    cloneId: 17,
    cloneName: "redstone_ore",
    terrainType: "stone",
    materialId: "redstone",
    visible: true,
    resource: true,
    scarcity: 0.88,
    scale: { x: 35, y: 35, z: 35 },
  },
  { cloneId: 18, cloneName: "cobblestone", terrainType: "stone", materialId: "cobblestone", visible: true },
  { cloneId: 19, cloneName: "planks", terrainType: "planks", materialId: "oak_planks", visible: true },
  { cloneId: 20, cloneName: "brick", terrainType: "brick", materialId: "brick", visible: true },
  { cloneId: 21, cloneName: "gravel", terrainType: "sand", materialId: "gravel", visible: true },
];

export const MC_CLONE_RESOURCES = MC_CLONE_BLOCKS.filter((b) => b.resource);

/** Biomes from WorldChunk.getBiome — seed generation hints for our noise. */
export const MC_CLONE_BIOMES = [
  { id: "Tundra", surface: "snow", tree: "none_or_temperate", notes: "snow surface" },
  { id: "Temperate", surface: "grass", tree: "oak", notes: "default plains/forest" },
  { id: "Jungle", surface: "jungleGrass", tree: "jungle", notes: "dense canopy" },
  { id: "Desert", surface: "sand", tree: "cactus", notes: "cactus pillars" },
] as const;

/**
 * First-person view-model rest pose from clone Player.setTool:
 *   position (0.6, -0.3, -0.5), scale 0.5, rotation Z=π/2, Y=π+0.2
 * Ours uses a lower-right combat pose; `MC_FP_VIEW` is the improved hybrid.
 */
export type FirstPersonViewConfig = {
  /** Perspective FOV while FPS (clone uses 70°) */
  fov: number;
  /** Third-person FOV */
  fovThird: number;
  /** Rest position of heldHolder relative to camera */
  restPosition: { x: number; y: number; z: number };
  /** Rest rotation (radians) of heldHolder */
  restRotation: { x: number; y: number; z: number };
  /** Tool mesh local scale */
  toolScale: number;
  /** Swing amplitude (radians) on attack */
  swingAmp: number;
  /** Walk bob amplitude */
  bobAmp: number;
  /** Raycast reach for block select (clone: 3) */
  blockReach: number;
  /** Sprint speed multiplier (clone: 1.5) */
  sprintMult: number;
  /** Player height meters (clone: 1.75) */
  heightM: number;
  /** Capsule radius (clone: 0.5) */
  radiusM: number;
  /** Jump speed (clone units) */
  jumpSpeed: number;
  /** Max walk speed */
  maxSpeed: number;
};

/**
 * Production FPS defaults — Minecraft first-person hybrid.
 * Rest pose inspired by dgreenheck/minecraft-threejs-clone Player.setTool
 * (pos 0.6,-0.3,-0.5 · scale 0.5) but shifted for combat readability + larger
 * blocky arm viewmodel (see VoxelEngine.buildFirstPersonArm).
 */
export const MC_FP_VIEW: FirstPersonViewConfig = {
  fov: 72,
  fovThird: 58,
  // Lower-right MC fist: arm fills corner, tool tip near screen center
  restPosition: { x: 0.42, y: -0.38, z: -0.48 },
  restRotation: {
    x: (12 * Math.PI) / 180,
    y: (-28 * Math.PI) / 180,
    z: (28 * Math.PI) / 180,
  },
  toolScale: 0.62,
  swingAmp: 1.75,
  bobAmp: 0.022,
  blockReach: 4.5,
  sprintMult: 1.45,
  /** SI explorer (matches worldScale EXPLORER_HEIGHT_M / box_hero 1.8 m). */
  heightM: 1.8,
  radiusM: 0.4,
  jumpSpeed: 9.5,
  maxSpeed: 5.2,
};

/**
 * First-person gun viewmodel rest (Stavich / FPS hybrid).
 * Same FirstPersonViewConfig as MC_FP_VIEW so VoxelEngine can swap poses.
 * World body stays Mixamo explorer 1.8 m — this is camera-space only.
 */
export const GUN_FP_VIEW: FirstPersonViewConfig = {
  ...MC_FP_VIEW,
  fov: 62,
  restPosition: { x: 0.22, y: -0.16, z: -0.4 },
  restRotation: { x: 0, y: 0, z: 0 },
  toolScale: 1,
  swingAmp: 0.18,
  bobAmp: 0.01,
};

const GUN_VIEWMODEL_KEYS: Record<string, string> = {
  seeker_gun: "fp_rifle",
  rifle: "fp_rifle",
  longrifle: "fp_rifle",
  pistol: "fp_pistol",
  gun: "fp_pistol",
  revolver: "fp_pistol",
};

/** Catalog key for a first-person gun GLB, or null → procedural fallback. */
export function resolveGunViewmodel(
  visKey: string,
  itemId?: string | null,
): string | null {
  const raw = String(itemId || visKey || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_");
  if (!raw) return null;
  if (GUN_VIEWMODEL_KEYS[raw]) return GUN_VIEWMODEL_KEYS[raw]!;
  if (raw.includes("rifle") || raw.includes("shotgun")) return "fp_rifle";
  if (raw.includes("pistol") || raw.includes("gun") || raw.includes("revolver"))
    return "fp_pistol";
  return null;
}

/** Toolbar: clone Digit0 = dig (empty id 0); Digit1–8 = blocks. */
export const MC_TOOLBAR = {
  digSlot: 0,
  maxSlots: 9,
  digShowsTool: true,
} as const;

/** Resolve clone numeric id → def. */
export function mcBlockById(id: number): McCloneBlockDef | undefined {
  return MC_CLONE_BLOCKS.find((b) => b.cloneId === id);
}

/** Resolve clone name → def. */
export function mcBlockByName(name: string): McCloneBlockDef | undefined {
  const n = name.toLowerCase();
  return MC_CLONE_BLOCKS.find((b) => b.cloneName.toLowerCase() === n);
}

/**
 * Map a harvested terrain type (engine) to material stacks using clone lore.
 * Complements BLOCK_DROPS in items.ts.
 */
export function mcStyleDropsForTerrain(
  terrainType: string,
): { id: string; chance: number; min: number; max: number }[] {
  switch (terrainType) {
    case "grass":
      return [
        { id: "dirt", chance: 1, min: 1, max: 1 },
        { id: "grass_block", chance: 0.15, min: 1, max: 1 },
      ];
    case "dirt":
      return [{ id: "dirt", chance: 1, min: 1, max: 1 }];
    case "stone":
      return [
        { id: "stone", chance: 1, min: 1, max: 1 },
        { id: "coal", chance: 0.08, min: 1, max: 1 },
        { id: "raw_iron", chance: 0.04, min: 1, max: 1 },
      ];
    case "sand":
      return [{ id: "sand", chance: 1, min: 1, max: 1 }];
    case "snow":
      return [{ id: "snow", chance: 1, min: 1, max: 1 }];
    case "log":
    case "pinelog":
      return [{ id: "oak_log", chance: 1, min: 1, max: 2 }];
    case "cactus":
      return [{ id: "cactus", chance: 1, min: 1, max: 2 }];
    default:
      return [];
  }
}

/** Smelting-style craft intermediates from clone resource loop. */
export type McSmeltRecipe = {
  id: string;
  input: string;
  inputCount: number;
  output: string;
  outputCount: number;
  blurb: string;
};

export const MC_SMELT_RECIPES: McSmeltRecipe[] = [
  {
    id: "smelt_raw_iron",
    input: "raw_iron",
    inputCount: 1,
    output: "iron_ingot",
    outputCount: 1,
    blurb: "Heat raw iron into an ingot (forge / book).",
  },
  {
    id: "smelt_coal_torch_fuel",
    input: "coal",
    inputCount: 1,
    output: "torch",
    outputCount: 4,
    blurb: "Coal + stick path uses grid; book lists coal as fuel lore.",
  },
];

/** Default hotbar seed inspired by clone toolbar (dig tool + basics). */
export function mcStarterHotbarIds(): string[] {
  return [
    "pickaxe_stone",
    "axe_stone",
    "shovel_stone",
    "oak_log",
    "stone",
    "dirt",
    "grass_block",
    "torch",
    "sword_stone",
  ];
}

/** Agent checklist — production deploy readiness. */
export const MC_PRODUCTION_CHECKLIST = [
  "Pointer-lock FPS on canvas (not Orbit-only)",
  "View-model parented to camera with swing on dig/attack",
  "Center-screen raycast block select + highlight",
  "Hotbar 1–9 maps held item + dig/place",
  "Codex cat:<slug> placeable + primitive terrain ids",
  "Chunk seed + player edits persist (dataStore → worldShare)",
  "5×5 grid craft + recipe book (clone TODO filled by us)",
  "Ore materials (coal, raw_iron) + smelt to iron_ingot",
  "Fleet SSO / characters for multiplayer lobby",
  "Deploy: mine-loader.vercel.app + Railway API Codex",
] as const;
