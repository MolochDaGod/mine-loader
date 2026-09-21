/* =====================================================
   MODEL CATALOG (pure data)
   The single source of truth for the 3D model / tool / weapon
   asset library: every distributable FBX/OBJ/GLB asset, the
   folder it lives under, and the metadata the engine needs to
   normalise + animate it. Kept dependency-free (no THREE) so it
   can be consumed by both the game engine (modelLibrary.ts) and
   the public asset-distribution API (api-server).
===================================================== */

export type ModelKind = "character" | "prop" | "animal" | "tool";

/** Placement metadata for large "structure" props (houses, shops, villasΓÇª).
 *  Lets the site-preparation system level a terrain pad under the footprint
 *  and rotate the building so its door faces open, walkable ground. */
export interface StructureMeta {
  /** ground footprint in whole voxel blocks at scale 1 / yaw 0
   *  (w along local X, d along local Z). Derived from each GLB's bounding box
   *  scaled by targetHeight / bboxHeight (measured offline via gltf-transform);
   *  the FBX `building` footprint is estimated from its proportions. */
  footprint: { w: number; d: number };
  /** which local footprint edge the door sits on (facing outward from that
   *  edge) plus its lateral offset in voxels from the edge's centre.
   *  NOTE: sides are reasoned from the models' front elevations, not yet
   *  visually verified in-engine ΓÇö flip the side if a door ends up buried. */
  door: { side: "+x" | "-x" | "+z" | "-z"; offset: number };
}

export interface ModelDef {
  key: string;
  kind: ModelKind;
  format: "fbx" | "obj" | "glb" | "gltf" | "efjson";
  /** subfolder under /assets and the file name */
  dir: string;
  file: string;
  /** desired height in voxel blocks once placed in-world */
  targetHeight: number;
  /** force this texture (in the same dir) onto every material ΓÇö used for
   *  MagicaVoxel/Synty palette characters whose per-part PNGs are missing.
   *  For `efjson` models this is the figure's (single) texture map. */
  paletteOverride?: string;
  /** extra yaw applied so the model faces a sensible default direction */
  yaw?: number;
  /** Epic Fight `efjson` only: extra animation-only JSON files in the same dir,
   *  each loaded as a named clip alongside the model's own embedded clip. */
  animationFiles?: { name: string; file: string }[];
  /** large placeable buildings only: footprint + door metadata used by the
   *  site-preparation / smart-placement system. */
  structure?: StructureMeta;
  /**
   * Showcase / atlas mesh (whole village sheet, block display pack, hat pack).
   * Never auto-scatter; normalize by max AABB so it stays a small diorama, not
   * a broken full-size map or 100├ù prop.
   */
  displayOnly?: boolean;
  /** Optional R2 key when binary lives on assets.grudge-studio.com */
  cdnKey?: string;
  /** Multi-mesh pack isolation (never place whole pack) */
  meshName?: string;
  meshNames?: string[];
  /**
   * SI scale band for organization / UI filters.
   * See propOrganization.ts ΓÇö optional; inferred from targetHeight when omitted.
   */
  scaleBand?:
    | "tool"
    | "furniture"
    | "vehicle"
    | "tree"
    | "building"
    | "landmark"
    | "display"
    | "character";
}

/* ---------- CATALOG ---------- */
export const CHARACTERS: ModelDef[] = [
  // paletteOverride: FBX embeds VoxelApocalypse_Character.png path ΓÇö we ship an alias of DungeonCrawler palette
  { key: "hero", kind: "character", format: "fbx", dir: "characters", file: "Character_Hero.fbx", targetHeight: 2.6, paletteOverride: "VoxelApocalypse_Character.png" },
  { key: "zombie", kind: "character", format: "fbx", dir: "characters", file: "Character_Zombie.fbx", targetHeight: 2.6, paletteOverride: "VoxelApocalypse_Character.png" },
  { key: "villager0", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager1", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character01.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager2", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character02.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager3", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character03.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager4", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character04.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager5", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character05.fbx", targetHeight: 1.8, paletteOverride: "DungeonCrawler_Character.png" },
  // Rigged, skeletally-animated humanoid: the "box" Mixamo character baked with
  // a curated mixamorig clip set (Idle/Walk/Run/Punch/Kick/Hit/Death + sword/
  // magic/rifle/bow attacks). Unlike the static FBX above, this IS skinned and
  // carries clips, so its instances expose an AnimationMixer + named actions
  // (see .local/bake_character.mjs for the bake). Used for villagers + foes.
  { key: "box_hero", kind: "character", format: "glb", dir: "characters", file: "box_hero.glb", targetHeight: 1.8, cdnKey: "models/mineloader/characters/box_hero.glb" },
  // GRUDOX Mixamo explorer (CDN idle.fbx + bone boxes). Default play body.
  { key: "grudge_explorer", kind: "character", format: "fbx", dir: "characters", file: "grudge_explorer.fbx", targetHeight: 1.8, cdnKey: "voxgrudge/models/anims/idle.fbx" },
  // Grudge6 race bases (R2 CDN) ΓÇö fleet Warlords / Foundry 4-slot heroes.
  // Prefer models/grudge6/{race}.glb; races/ mirror also exists for several.
  { key: "grudge6_human", kind: "character", format: "glb", dir: "models/grudge6", file: "human.glb", targetHeight: 1.85, cdnKey: "models/grudge6/human.glb" },
  { key: "grudge6_orc", kind: "character", format: "glb", dir: "models/grudge6", file: "orc.glb", targetHeight: 1.95, cdnKey: "models/grudge6/orc.glb" },
  { key: "grudge6_elf", kind: "character", format: "glb", dir: "models/grudge6", file: "elf.glb", targetHeight: 1.9, cdnKey: "models/grudge6/elf.glb" },
  { key: "grudge6_dwarf", kind: "character", format: "glb", dir: "models/grudge6", file: "dwarf.glb", targetHeight: 1.55, cdnKey: "models/grudge6/dwarf.glb" },
  { key: "grudge6_undead", kind: "character", format: "glb", dir: "models/grudge6", file: "undead.glb", targetHeight: 1.85, cdnKey: "models/grudge6/undead.glb" },
  { key: "grudge6_barbarian", kind: "character", format: "glb", dir: "models/grudge6", file: "barbarian.glb", targetHeight: 2.0, cdnKey: "models/grudge6/barbarian.glb" },
  // Race mirror pack (same meshes, alternate path)
  { key: "race_human", kind: "character", format: "glb", dir: "models/races", file: "human.glb", targetHeight: 1.85, cdnKey: "models/races/human.glb" },
  { key: "race_orc", kind: "character", format: "glb", dir: "models/races", file: "orc.glb", targetHeight: 1.95, cdnKey: "models/races/orc.glb" },
  { key: "race_dwarf", kind: "character", format: "glb", dir: "models/races", file: "dwarf.glb", targetHeight: 1.55, cdnKey: "models/races/dwarf.glb" },
  { key: "race_undead", kind: "character", format: "glb", dir: "models/races", file: "undead.glb", targetHeight: 1.85, cdnKey: "models/races/undead.glb" },
  { key: "race_barbarian", kind: "character", format: "glb", dir: "models/races", file: "barbarian.glb", targetHeight: 2.0, cdnKey: "models/races/barbarian.glb" },
  // Elf_Free (CraftPix-style free pack) ΓÇö grudge-convert fbx2gltf+glb2glb @ 1.8 m.
  // Source: D:\Games\Models\_extract\Elf_Free\Elf_Free (0 embedded clips ΓåÆ
  // .anims.json semantic aliases; combat loco still uses box_hero when needed).
  {
    key: "elf_free",
    kind: "character",
    format: "glb",
    dir: "characters/elf_free",
    file: "elf.glb",
    targetHeight: 1.8,
    cdnKey: "models/free/elf/characters/elf.glb",
  },
  {
    key: "fire_elf",
    kind: "character",
    format: "glb",
    dir: "characters/elf_free",
    file: "fire_elf.glb",
    targetHeight: 1.8,
    cdnKey: "models/free/elf/characters/fire_elf.glb",
  },
  {
    key: "ice_elf",
    kind: "character",
    format: "glb",
    dir: "characters/elf_free",
    file: "ice_elf.glb",
    targetHeight: 1.8,
    cdnKey: "models/free/elf/characters/ice_elf.glb",
  },
  // TVS voxel packs (Village/Knights/Farm/Palace/Cathedral/Wizards/Rangers),
  // baked offline by voxelcraft/scripts/bake_tvs_packs.mjs (FBX -> meshopt GLB,
  // per-model webp texture, rig-shared Human_* clips bound by name). Dims &
  // footprints derive from .local/tvs_bake_report.json (100 raw units ~ 1 block).
  { key: "village_barmaid", kind: "character", format: "glb", dir: "tvs/characters", file: "village_barmaid.glb", targetHeight: 1.8 },
  { key: "village_butcher", kind: "character", format: "glb", dir: "tvs/characters", file: "village_butcher.glb", targetHeight: 1.8 },
  { key: "village_chef", kind: "character", format: "glb", dir: "tvs/characters", file: "village_chef.glb", targetHeight: 1.8 },
  { key: "village_jeweller", kind: "character", format: "glb", dir: "tvs/characters", file: "village_jeweller.glb", targetHeight: 1.8 },
  { key: "village_market_woman", kind: "character", format: "glb", dir: "tvs/characters", file: "village_market_woman.glb", targetHeight: 1.8 },
  { key: "village_old_man", kind: "character", format: "glb", dir: "tvs/characters", file: "village_old_man.glb", targetHeight: 1.8 },
  { key: "village_old_woman", kind: "character", format: "glb", dir: "tvs/characters", file: "village_old_woman.glb", targetHeight: 1.8 },
  { key: "village_pub_landlord", kind: "character", format: "glb", dir: "tvs/characters", file: "village_pub_landlord.glb", targetHeight: 1.8 },
  { key: "village_young_man", kind: "character", format: "glb", dir: "tvs/characters", file: "village_young_man.glb", targetHeight: 1.8 },
  { key: "village_young_woman", kind: "character", format: "glb", dir: "tvs/characters", file: "village_young_woman.glb", targetHeight: 1.8 },
  { key: "farm_farmer", kind: "character", format: "glb", dir: "tvs/characters", file: "farm_farmer.glb", targetHeight: 1.8 },
  { key: "farm_daughter", kind: "character", format: "glb", dir: "tvs/characters", file: "farm_daughter.glb", targetHeight: 1.8 },
  { key: "farm_hand", kind: "character", format: "glb", dir: "tvs/characters", file: "farm_hand.glb", targetHeight: 1.8 },
  { key: "knight_archer", kind: "character", format: "glb", dir: "tvs/characters", file: "knight_archer.glb", targetHeight: 1.8 },
  { key: "knight_captain", kind: "character", format: "glb", dir: "tvs/characters", file: "knight_captain.glb", targetHeight: 1.8 },
  { key: "knight_champion", kind: "character", format: "glb", dir: "tvs/characters", file: "knight_champion.glb", targetHeight: 1.8 },
  { key: "knight_commander", kind: "character", format: "glb", dir: "tvs/characters", file: "knight_commander.glb", targetHeight: 1.8 },
  { key: "knight", kind: "character", format: "glb", dir: "tvs/characters", file: "knight.glb", targetHeight: 1.8 },
  { key: "knight_helm_down", kind: "character", format: "glb", dir: "tvs/characters", file: "knight_helm_down.glb", targetHeight: 1.8 },
  { key: "palace_guard", kind: "character", format: "glb", dir: "tvs/characters", file: "palace_guard.glb", targetHeight: 1.8 },
  { key: "king", kind: "character", format: "glb", dir: "tvs/characters", file: "king.glb", targetHeight: 1.8 },
  { key: "prince", kind: "character", format: "glb", dir: "tvs/characters", file: "prince.glb", targetHeight: 1.8 },
  { key: "princess", kind: "character", format: "glb", dir: "tvs/characters", file: "princess.glb", targetHeight: 1.8 },
  { key: "queen", kind: "character", format: "glb", dir: "tvs/characters", file: "queen.glb", targetHeight: 1.8 },
  { key: "crusader", kind: "character", format: "glb", dir: "tvs/characters", file: "crusader.glb", targetHeight: 1.8 },
  { key: "monk", kind: "character", format: "glb", dir: "tvs/characters", file: "monk.glb", targetHeight: 1.8 },
  { key: "nun", kind: "character", format: "glb", dir: "tvs/characters", file: "nun.glb", targetHeight: 1.8 },
  { key: "priest", kind: "character", format: "glb", dir: "tvs/characters", file: "priest.glb", targetHeight: 1.8 },
  { key: "master_witch", kind: "character", format: "glb", dir: "tvs/characters", file: "master_witch.glb", targetHeight: 1.8 },
  { key: "master_wizard", kind: "character", format: "glb", dir: "tvs/characters", file: "master_wizard.glb", targetHeight: 1.8 },
  { key: "warlock", kind: "character", format: "glb", dir: "tvs/characters", file: "warlock.glb", targetHeight: 1.8 },
  { key: "witch", kind: "character", format: "glb", dir: "tvs/characters", file: "witch.glb", targetHeight: 1.8 },
  { key: "wizard", kind: "character", format: "glb", dir: "tvs/characters", file: "wizard.glb", targetHeight: 1.8 },
  { key: "ranger_captain", kind: "character", format: "glb", dir: "tvs/characters", file: "ranger_captain.glb", targetHeight: 1.8 },
  { key: "ranger_hooded", kind: "character", format: "glb", dir: "tvs/characters", file: "ranger_hooded.glb", targetHeight: 1.8 },
  { key: "ranger_hooded_stubble", kind: "character", format: "glb", dir: "tvs/characters", file: "ranger_hooded_stubble.glb", targetHeight: 1.8 },
  { key: "ranger_longhair", kind: "character", format: "glb", dir: "tvs/characters", file: "ranger_longhair.glb", targetHeight: 1.8 },
  { key: "ranger_longhair_beard", kind: "character", format: "glb", dir: "tvs/characters", file: "ranger_longhair_beard.glb", targetHeight: 1.8 },
];

export const PROPS: ModelDef[] = [
  // beach / tropical / village
  { key: "palm", kind: "prop", format: "fbx", dir: "props", file: "PalmTree.fbx", targetHeight: 9 },
  { key: "rock4", kind: "prop", format: "fbx", dir: "props", file: "Rock_4.fbx", targetHeight: 3 },
  // ΓöÇΓöÇ Kenney world (fleet CDN models/world/kenney/* ┬╖ 2026-08) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  // Single-file GLBs ΓÇö no multipack isolate. SI modular; trees use canopy targetHeight.
  {
    key: "kenney_oak_tree",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "tree_oak.glb",
    targetHeight: 3.2,
    cdnKey: "models/world/kenney/nature-kit/tree_oak.glb",
  },
  {
    key: "kenney_default_tree",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "tree_default.glb",
    targetHeight: 3.1,
    cdnKey: "models/world/kenney/nature-kit/tree_default.glb",
  },
  {
    key: "kenney_pine_tree",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "tree_pineDefaultA.glb",
    targetHeight: 3.4,
    cdnKey: "models/world/kenney/nature-kit/tree_pineDefaultA.glb",
  },
  {
    key: "kenney_detailed_tree",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "tree_detailed.glb",
    targetHeight: 3.0,
    cdnKey: "models/world/kenney/nature-kit/tree_detailed.glb",
  },
  {
    key: "kenney_nature_palm",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "tree_palm.glb",
    targetHeight: 3.5,
    cdnKey: "models/world/kenney/nature-kit/tree_palm.glb",
  },
  {
    key: "kenney_cliff_rock",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "cliff_blockCave_rock.glb",
    targetHeight: 1.2,
    cdnKey: "models/world/kenney/nature-kit/cliff_blockCave_rock.glb",
  },
  {
    key: "kenney_flower",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/nature-kit",
    file: "flower_purpleA.glb",
    targetHeight: 0.35,
    cdnKey: "models/world/kenney/nature-kit/flower_purpleA.glb",
  },
  {
    key: "kenney_palm",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/pirate-kit",
    file: "palm-straight.glb",
    targetHeight: 4.2,
    cdnKey: "models/world/kenney/pirate-kit/palm-straight.glb",
  },
  {
    key: "kenney_boat_row",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/pirate-kit",
    file: "boat-row-large.glb",
    targetHeight: 1.6,
    cdnKey: "models/world/kenney/pirate-kit/boat-row-large.glb",
  },
  {
    key: "kenney_boat_sail",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/watercraft-pack",
    file: "boat-sail-a.glb",
    targetHeight: 2.4,
    cdnKey: "models/world/kenney/watercraft-pack/boat-sail-a.glb",
  },
  {
    key: "kenney_fence",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/fantasy-town-kit",
    file: "fence.glb",
    targetHeight: 1.2,
    cdnKey: "models/world/kenney/fantasy-town-kit/fence.glb",
  },
  {
    key: "kenney_cart",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/fantasy-town-kit",
    file: "cart.glb",
    targetHeight: 1.4,
    cdnKey: "models/world/kenney/fantasy-town-kit/cart.glb",
  },
  {
    key: "kenney_tower_base",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/castle-kit",
    file: "tower-base.glb",
    targetHeight: 3.5,
    cdnKey: "models/world/kenney/castle-kit/tower-base.glb",
  },
  {
    key: "kenney_gate",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/castle-kit",
    file: "gate.glb",
    targetHeight: 2.5,
    cdnKey: "models/world/kenney/castle-kit/gate.glb",
  },
  {
    key: "kenney_build_wall",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/prototype-kit",
    file: "wall.glb",
    targetHeight: 1.0,
    cdnKey: "models/world/kenney/prototype-kit/wall.glb",
  },
  {
    key: "kenney_build_floor",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/prototype-kit",
    file: "floor-square.glb",
    targetHeight: 0.2,
    cdnKey: "models/world/kenney/prototype-kit/floor-square.glb",
  },
  {
    key: "kenney_dungeon_wall",
    kind: "prop",
    format: "glb",
    dir: "models/world/kenney/mini-dungeon",
    file: "wall.glb",
    targetHeight: 2.0,
    cdnKey: "models/world/kenney/mini-dungeon/wall.glb",
  },
  {
    key: "world_anvil",
    kind: "prop",
    format: "glb",
    dir: "models/world/props",
    file: "anvil_blender_guru.glb",
    targetHeight: 0.9,
    cdnKey: "models/world/props/anvil_blender_guru.glb",
  },
  {
    key: "trailer_ores",
    kind: "prop",
    format: "glb",
    dir: "models/world/harvest",
    file: "trailer_style_ores.glb",
    targetHeight: 1.2,
    cdnKey: "models/world/harvest/trailer_style_ores.glb",
  },
  // Stylized rock multipack (CDN) ΓÇö isolate meshName Plain_Rock* / Mossy_Rock*
  {
    key: "stylised_rocks",
    kind: "prop",
    format: "glb",
    dir: "models/nature/stylized/rocks",
    file: "stylised_rocks.glb",
    targetHeight: 2.5,
    cdnKey: "models/nature/stylized/rocks/stylised_rocks.glb",
    meshNames: [
      "Plain_Rock1", "Plain_Rock2", "Plain_Rock5", "Plain_Rock10", "Plain_Rock16",
      "Mossy_Rock1", "Mossy_Rock4", "Mossy_Rock8",
    ],
  },
  {
    key: "70_stylized_rocks",
    kind: "prop",
    format: "glb",
    dir: "models/nature/stylized/rocks",
    file: "70_stylized_rocks.glb",
    targetHeight: 0.35,
    cdnKey: "models/nature/stylized/rocks/70_stylized_rocks.glb",
    meshNames: Array.from({ length: 24 }, (_, i) => `Object_${i + 2}`),
  },
  {
    key: "rocks_and_foliage_woods",
    kind: "prop",
    format: "glb",
    dir: "models/nature/stylized/harvest",
    file: "rocks_and_foliage_woods.glb",
    targetHeight: 1.8,
    cdnKey: "models/nature/stylized/harvest/rocks_and_foliage_woods.glb",
    meshNames: [
      "Icosphere", "Icosphere.001", "Cube.001", "grass", "grass bush", "Plane.012",
    ],
  },
  // Harvest seed aliases ΓåÆ pack isolations
  { key: "plain_rock", kind: "prop", format: "glb", dir: "models/nature/stylized/rocks", file: "stylised_rocks.glb", targetHeight: 2.2, meshName: "Plain_Rock5", cdnKey: "models/nature/stylized/rocks/stylised_rocks.glb" },
  { key: "mossy_rock", kind: "prop", format: "glb", dir: "models/nature/stylized/rocks", file: "stylised_rocks.glb", targetHeight: 2.2, meshName: "Mossy_Rock3", cdnKey: "models/nature/stylized/rocks/stylised_rocks.glb" },
  { key: "woods_boulder", kind: "prop", format: "glb", dir: "models/nature/stylized/harvest", file: "rocks_and_foliage_woods.glb", targetHeight: 1.6, meshName: "Icosphere.002", cdnKey: "models/nature/stylized/harvest/rocks_and_foliage_woods.glb" },
  { key: "woods_grass_bush", kind: "prop", format: "glb", dir: "models/nature/stylized/harvest", file: "rocks_and_foliage_woods.glb", targetHeight: 0.8, meshName: "grass bush", cdnKey: "models/nature/stylized/harvest/rocks_and_foliage_woods.glb" },
  // beach sand mounds (decorative shore props)
  { key: "sand1", kind: "prop", format: "fbx", dir: "props", file: "Sand_1.fbx", targetHeight: 1.2 },
  { key: "sand2", kind: "prop", format: "fbx", dir: "props", file: "Sand_2.fbx", targetHeight: 0.9 },
  // cleaned pirate village island shell (trees/camp/pack rocks stripped)
  {
    key: "pirate_test_island",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "pirate_test_island.glb",
    targetHeight: 26,
    cdnKey: "models/islands/world-fleet/pirate_test_island.glb",
  },
  // tropical practice island (sail target / modular event island)
  {
    key: "tropical_practice_island",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "tropical_practice_island.glb",
    targetHeight: 18,
    cdnKey: "models/islands/world-fleet/tropical_practice_island.glb",
  },
  // Improved fleet shells (sectors / events / beaches)
  {
    key: "tropical_island",
    kind: "prop",
    format: "glb",
    dir: "islands/shells",
    file: "tropical_island.glb",
    targetHeight: 16,
    cdnKey: "models/islands/shells/tropical_island.glb",
  },
  {
    key: "low_poly_island",
    kind: "prop",
    format: "glb",
    dir: "islands/shells",
    file: "low_poly_island.glb",
    targetHeight: 14,
    cdnKey: "models/islands/shells/low_poly_island.glb",
  },
  {
    // Multi-map pack ΓÇö display/catalog only. Never a realm sole shell
    // (realmShellLaw MULTI_MAP_PACK_KEYS). meshName isolates one island if placed.
    key: "islands_pack",
    kind: "prop",
    format: "glb",
    dir: "islands/shells",
    file: "islands_pack.glb",
    targetHeight: 12,
    cdnKey: "models/islands/shells/islands_pack.glb",
    meshName: "Island 1",
    meshNames: ["Island 1", "Island 2", "Island 3", "Island 4", "Island 5", "Island 6"],
    displayOnly: true,
    scaleBand: "display",
  },
  {
    // Multi-map pack ΓÇö display/catalog only (same law as islands_pack).
    key: "chicken_gun_islands",
    kind: "prop",
    format: "glb",
    dir: "islands/shells",
    file: "chicken_gun_islands.glb",
    targetHeight: 14,
    cdnKey: "models/islands/shells/chicken_gun_islands.glb",
    meshName: "island_base",
    meshNames: ["island_base", "island_small", "island_tiny", "island_vulcano", "palm", "palm_high"],
    displayOnly: true,
    scaleBand: "display",
  },
  {
    key: "shallowstead_pirate_tavern",
    kind: "prop",
    format: "glb",
    dir: "islands/landmarks",
    file: "shallowstead_pirate_tavern.glb",
    targetHeight: 8,
    cdnKey: "models/islands/landmarks/shallowstead_pirate_tavern.glb",
  },
  // Redwood trees 4ΓÇô8 m (isolate Wood + TreeBranch pairs)
  {
    key: "redwood_tree",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/biome",
    file: "stylised_redwood_trees.glb",
    targetHeight: 6,
    cdnKey: "models/nature/stylized/biome/stylised_redwood_trees.glb",
    meshName: "TreePackDisplayScene_TreeBig001:Wood_0",
    meshNames: [
      "TreePackDisplayScene_TreeBig001:Wood_0",
      "TreePackDisplayScene_TreeBig002:Wood_0",
      "TreePackDisplayScene_TreeMedium001:Wood_0",
      "TreePackDisplayScene_TreeSmall001:Wood_0",
    ],
  },
  {
    key: "green_plant",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "plants_asset_set.glb",
    targetHeight: 0.9,
    cdnKey: "models/nature/stylized/harvest/plants_asset_set.glb",
    meshNames: Array.from({ length: 16 }, (_, i) => `Object_${i + 2}`),
  },
  {
    key: "florida_foliage",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "florida_foliage.glb",
    targetHeight: 1.2,
    cdnKey: "models/nature/stylized/harvest/florida_foliage.glb",
    meshNames: ["fern_3", "fern1_5", "leaves02_7", "palm_plant03_13", "trunk01_10", "trunk03_15"],
  },
  {
    key: "florida_fern",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "florida_foliage.glb",
    targetHeight: 0.85,
    cdnKey: "models/nature/stylized/harvest/florida_foliage.glb",
    meshName: "fern_3",
  },
  {
    key: "florida_palm_plant",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "florida_foliage.glb",
    targetHeight: 1.4,
    cdnKey: "models/nature/stylized/harvest/florida_foliage.glb",
    meshName: "palm_plant03_13",
  },
  {
    key: "leaf_generation",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "plant_generation_only_leaves.glb",
    targetHeight: 0.6,
    cdnKey: "models/nature/stylized/harvest/plant_generation_only_leaves.glb",
    meshNames: Array.from({ length: 24 }, (_, i) => `gwIvy001_mesh_2_${i}`),
  },
  // Underwater coral / alien plants ΓÇö CDN key not published yet (404).
  // Keep catalog entry for future upload; maps/harvest use florida_* until then.
  {
    key: "alien_plant",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/underwater",
    file: "alien_plants_kit.glb",
    targetHeight: 1.2,
    // No cdnKey until R2 has the binary (avoids double CDN+local 404 storm)
    meshNames: Array.from({ length: 11 }, (_, i) => {
      const n = String(i + 1).padStart(3, "0");
      return `Alien Plant_${n}_gameasset`;
    }),
  },
  // Nature pack vol.1 trees
  {
    key: "nature_tree_vol1",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/biome",
    file: "stylized_nature_pack_vol1.glb",
    targetHeight: 5.5,
    cdnKey: "models/nature/stylized/biome/stylized_nature_pack_vol1.glb",
    meshNames: ["Object_2", "Object_3", "Object_4", "Object_5", "Object_6"],
  },
  // Faction smeltery GLB is not on R2 / Vercel (404). Use shipped forge.obj.
  {
    key: "smeltery_setup",
    kind: "prop",
    format: "obj",
    dir: "blacksmith",
    file: "forge.obj",
    targetHeight: 6,
  },
  // Placeable / drape / grow ivy
  {
    key: "gameready_ivy",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "gameready_ivy.glb",
    targetHeight: 2.5,
    cdnKey: "models/nature/stylized/harvest/gameready_ivy.glb",
    meshNames: ["IVY_Curve_2", "IvyLeaf_1", "IVY_Curve.001_4", "IvyLeaf.001_3"],
  },
  // Mountain scenic (no dungeon)
  {
    key: "asiatic_lily",
    kind: "prop",
    format: "glb",
    dir: "nature/stylized/harvest",
    file: "asiatic_lily.glb",
    targetHeight: 1.1,
    cdnKey: "models/nature/stylized/harvest/asiatic_lily.glb",
    meshNames: ["GFAL01", "GFAL04", "GFAL05"],
  },
  // Mountain with cave dungeon entrance
  {
    key: "mountain_cave",
    kind: "prop",
    format: "glb",
    dir: "nature/mountain",
    file: "rock_mountain_with_cave_realistic_85k.glb",
    targetHeight: 48,
    cdnKey: "models/nature/mountain/rock_mountain_with_cave_realistic_85k.glb",
  },
  // dock raft + boat extracted from pirates village pack (home-island start)
  {
    key: "home_raft",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "home_raft.glb",
    targetHeight: 1.2,
    cdnKey: "models/islands/world-fleet/home_raft.glb",
  },
  {
    key: "dock_boat",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "dock_boat.glb",
    targetHeight: 2.4,
    cdnKey: "models/islands/world-fleet/dock_boat.glb",
  },
  // Viking fisherman house ΓÇö island town dock + neutral NPC nav
  {
    key: "viking_fisherman_house",
    kind: "prop",
    format: "glb",
    dir: "buildings/docks",
    file: "viking_fisherman_house.glb",
    targetHeight: 8,
    cdnKey: "models/buildings/docks/viking_fisherman_house.glb",
    meshNames: [
      "DAE_Villages",
      "pPlane104",
      "pPlane76",
      "polySurface1346",
      "polySurface5508",
      "pCylinder55",
    ],
  },
  // Elven treehouse ΓÇö Fabled islands + dark-elf event zones
  {
    key: "elven_treehouse",
    kind: "prop",
    format: "glb",
    dir: "buildings/elven",
    file: "elven_treehouse.glb",
    targetHeight: 14,
    cdnKey: "models/buildings/elven/elven_treehouse.glb",
    meshNames: ["Stairs_and_Treehouse", "Tree"],
  },
  // Turtle event (A'Tuin + disc islands) + arena3 combat pad
  {
    key: "turtle_event",
    kind: "prop",
    format: "glb",
    dir: "events/turtle",
    file: "turtle_event.glb",
    targetHeight: 28,
    cdnKey: "models/events/turtle/turtle_event.glb",
    meshNames: [
      "ATuin.005_Turtle_0",
      "RootTurtle_0250",
      "OnlyFlatWorld1_World_0",
      "OnlyFlatWorld1_Water_0",
      "Discworld",
    ],
  },
  {
    key: "arena3",
    kind: "prop",
    format: "glb",
    dir: "events/arena",
    file: "arena3.glb",
    targetHeight: 12,
    cdnKey: "models/events/arena/arena3.glb",
  },
  // QuickCraft full upgrade visual (sails + structure; engine attaches chest/cannon modules)
  {
    key: "upgraded_raft",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "upgraded_raft.glb",
    targetHeight: 3.2,
  },
  // --- World fleet: 9 sectors / lobby / events / instances (process-world-fleet) ---
  // CDN: models/islands/world-fleet/** (upload_world_fleet_r2.mjs)
  { key: "sector_01_home_reef", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_01_home_reef.glb", targetHeight: 14, cdnKey: "models/islands/world-fleet/sectors/sector_01_home_reef.glb" },
  { key: "sector_02_tropical", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_02_tropical.glb", targetHeight: 16, cdnKey: "models/islands/world-fleet/sectors/sector_02_tropical.glb" },
  { key: "sector_03_lowpoly", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_03_lowpoly.glb", targetHeight: 18, cdnKey: "models/islands/world-fleet/sectors/sector_03_lowpoly.glb" },
  { key: "sector_04_docks", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_04_docks.glb", targetHeight: 8, cdnKey: "models/islands/world-fleet/sectors/sector_04_docks.glb" },
  { key: "sector_05_terrain", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_05_terrain.glb", targetHeight: 10, cdnKey: "models/islands/world-fleet/sectors/sector_05_terrain.glb" },
  { key: "sector_06_beach", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_06_beach.glb", targetHeight: 12, cdnKey: "models/islands/world-fleet/sectors/sector_06_beach.glb" },
  { key: "sector_07_village", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_07_village.glb", targetHeight: 16, cdnKey: "models/islands/world-fleet/sectors/sector_07_village.glb" },
  { key: "sector_08_skycastle", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_08_skycastle.glb", targetHeight: 22, cdnKey: "models/islands/world-fleet/sectors/sector_08_skycastle.glb" },
  { key: "sector_09_castle_town", kind: "prop", format: "glb", dir: "islands/sectors", file: "sector_09_castle_town.glb", targetHeight: 20, cdnKey: "models/islands/world-fleet/sectors/sector_09_castle_town.glb" },
  { key: "lobby_hub_island", kind: "prop", format: "glb", dir: "islands/lobby", file: "lobby_hub_island.glb", targetHeight: 14, cdnKey: "models/islands/world-fleet/lobby/lobby_hub_island.glb" },
  { key: "lobby_docks", kind: "prop", format: "glb", dir: "islands/lobby", file: "lobby_docks.glb", targetHeight: 6, cdnKey: "models/islands/world-fleet/lobby/lobby_docks.glb" },
  { key: "event_beach_skirmish", kind: "prop", format: "glb", dir: "islands/events", file: "event_beach_skirmish.glb", targetHeight: 12, cdnKey: "models/islands/world-fleet/events/event_beach_skirmish.glb" },
  { key: "event_sky_fort", kind: "prop", format: "glb", dir: "islands/events", file: "event_sky_fort.glb", targetHeight: 22, cdnKey: "models/islands/world-fleet/events/event_sky_fort.glb" },
  { key: "reward_tropical_rich", kind: "prop", format: "glb", dir: "islands/events", file: "reward_tropical_rich.glb", targetHeight: 16, cdnKey: "models/islands/world-fleet/events/reward_tropical_rich.glb" },
  { key: "sink_salvage_isle", kind: "prop", format: "glb", dir: "islands/events", file: "sink_salvage_isle.glb", targetHeight: 12, cdnKey: "models/islands/world-fleet/events/sink_salvage_isle.glb" },
  { key: "instance_dungeon_isle", kind: "prop", format: "glb", dir: "islands/instances", file: "instance_dungeon_isle.glb", targetHeight: 18, cdnKey: "models/islands/world-fleet/instances/instance_dungeon_isle.glb" },
  { key: "instance_raft_encounter", kind: "prop", format: "glb", dir: "islands/instances", file: "instance_raft_encounter.glb", targetHeight: 4, cdnKey: "models/islands/world-fleet/instances/instance_raft_encounter.glb" },
  { key: "building", kind: "prop", format: "fbx", dir: "props", file: "Building_1.fbx", targetHeight: 7, structure: { footprint: { w: 7, d: 7 }, door: { side: "-z", offset: 0 } } },
  { key: "bridge", kind: "prop", format: "fbx", dir: "props", file: "Bridge_2.fbx", targetHeight: 3 },
  // classic Minecraft-style chest GLB (rigged lid; replaces the old Chest.fbx
  // visual ΓÇö same key so villages/dungeons/editor scenes keep working)
  { key: "chest", kind: "prop", format: "glb", dir: "props", file: "mc_chest.glb", targetHeight: 1.4 },
  { key: "lantern", kind: "prop", format: "fbx", dir: "props", file: "Lantern_1.fbx", targetHeight: 2.2 },
  { key: "boat", kind: "prop", format: "fbx", dir: "props", file: "Boat.fbx", targetHeight: 4 },
  { key: "rowboat", kind: "prop", format: "fbx", dir: "props", file: "Rowboat.fbx", targetHeight: 1.6 },
  // Naval cannon (voxgrudge creatures/cannon.glb) ΓÇö deck mount + E-fire + craftable
  { key: "cannon", kind: "prop", format: "glb", dir: "creatures", file: "cannon.glb", targetHeight: 1.35 },
  // converted from a Blockbench .bbmodel via .local/convert_bbmodel.mjs (textures
  // baked into the GLB); deployed above the player in Play mode (P to glide).
  { key: "parachute", kind: "prop", format: "glb", dir: "props", file: "parachute.glb", targetHeight: 4.2 },
  // mountain / barren
  { key: "rock3", kind: "prop", format: "fbx", dir: "props", file: "Rock_3.fbx", targetHeight: 4 },
  { key: "rock10", kind: "prop", format: "fbx", dir: "props", file: "Rock_10.fbx", targetHeight: 5 },
  { key: "rock11", kind: "prop", format: "fbx", dir: "props", file: "Rock_11.fbx", targetHeight: 6 },
  { key: "rock12", kind: "prop", format: "fbx", dir: "props", file: "Rock_12.fbx", targetHeight: 4 },
  // dungeon (MagicaVoxel OBJ)
  { key: "knight_statue", kind: "prop", format: "obj", dir: "dungeon", file: "knight_statue.obj", targetHeight: 2.2 },
  { key: "pillar", kind: "prop", format: "obj", dir: "dungeon", file: "pillar.obj", targetHeight: 2.8 },
  { key: "dungeon_chest", kind: "prop", format: "obj", dir: "dungeon", file: "chest.obj", targetHeight: 1.1 },
  { key: "door_frame", kind: "prop", format: "obj", dir: "dungeon", file: "door_frame.obj", targetHeight: 2.4 },
  /** Hinged leaf for dungeon door cells ΓÇö wall-mounted; engine swings open on E. */
  { key: "door", kind: "prop", format: "obj", dir: "dungeon", file: "door.obj", targetHeight: 2.2 },
  { key: "dungeon_chair", kind: "prop", format: "obj", dir: "dungeon", file: "chair.obj", targetHeight: 1.0 },
  { key: "dungeon_armchair", kind: "prop", format: "obj", dir: "dungeon", file: "armchair.obj", targetHeight: 1.1 },
  { key: "dungeon_barstool", kind: "prop", format: "obj", dir: "dungeon", file: "barstool.obj", targetHeight: 0.9 },
  { key: "dungeon_bench", kind: "prop", format: "obj", dir: "dungeon", file: "bench.obj", targetHeight: 0.5 },
  { key: "dungeon_table", kind: "prop", format: "obj", dir: "dungeon", file: "table_2x2.obj", targetHeight: 0.75 },
  { key: "dungeon_bookshelf", kind: "prop", format: "obj", dir: "dungeon", file: "bookshelf.obj", targetHeight: 2.2 },
  { key: "dungeon_lantern", kind: "prop", format: "obj", dir: "dungeon", file: "lantern.obj", targetHeight: 0.4 },
  { key: "dungeon_tile_flat", kind: "prop", format: "obj", dir: "dungeon", file: "tile_flat.obj", targetHeight: 0.12 },
  { key: "dungeon_tile_raised", kind: "prop", format: "obj", dir: "dungeon", file: "tile_raised.obj", targetHeight: 0.22 },
  { key: "dungeon_cage", kind: "prop", format: "obj", dir: "dungeon", file: "door_frame.obj", targetHeight: 2.2 },
  // blacksmith pack — live Vercel ships MagicaVoxel OBJ (+ MTL), not GLB.
  // Source: D:\Games\Models\_codex_ingest_2026-07-24\blacksmith\blacksmith_asset_pack\vox
  { key: "forge", kind: "prop", format: "obj", dir: "blacksmith", file: "forge.obj", targetHeight: 2.4 },
  { key: "forge_01", kind: "prop", format: "obj", dir: "blacksmith", file: "forge.obj", targetHeight: 2.4 },
  { key: "forge_02", kind: "prop", format: "obj", dir: "blacksmith", file: "forge.obj", targetHeight: 2.6 },
  { key: "anvil", kind: "prop", format: "obj", dir: "blacksmith", file: "anvil.obj", targetHeight: 1.1 },
  { key: "grindstone", kind: "prop", format: "obj", dir: "blacksmith", file: "grindstone.obj", targetHeight: 1.3 },
  { key: "bellow", kind: "prop", format: "obj", dir: "blacksmith", file: "bellow.obj", targetHeight: 1.1 },
  { key: "blacksmith_stand", kind: "prop", format: "obj", dir: "blacksmith", file: "blacksmith_stand.obj", targetHeight: 1.6 },
  { key: "weapon_rack", kind: "prop", format: "obj", dir: "blacksmith", file: "weapon_rack.obj", targetHeight: 2.0 },
  { key: "weapon_rack_02", kind: "prop", format: "obj", dir: "blacksmith", file: "weapon_rack.obj", targetHeight: 2.0 },
  { key: "barrel_water", kind: "prop", format: "obj", dir: "blacksmith", file: "barrel_water.obj", targetHeight: 1.2 },
  { key: "crate", kind: "prop", format: "obj", dir: "blacksmith", file: "crate.obj", targetHeight: 0.9 },
  // stump / racks / shelves GLBs are not on Vercel (404). Use shipped crate.obj.
  { key: "stump", kind: "prop", format: "obj", dir: "blacksmith", file: "crate.obj", targetHeight: 0.8 },
  { key: "meat_rack", kind: "prop", format: "obj", dir: "blacksmith", file: "crate.obj", targetHeight: 1.6 },
  { key: "fur_rack", kind: "prop", format: "obj", dir: "blacksmith", file: "crate.obj", targetHeight: 1.8 },
  { key: "shelving_unit", kind: "prop", format: "obj", dir: "blacksmith", file: "crate.obj", targetHeight: 2.0 },
  // workbench.glb is not shipped — use the live stations bench (maps place this).
  { key: "blacksmith_workbench", kind: "prop", format: "glb", dir: "stations", file: "workbench_advanced.glb", targetHeight: 1.1 },

  // decorative GLB props (self-contained, embedded textures)
  { key: "bear_trap", kind: "prop", format: "glb", dir: "props", file: "bear_trap.glb", targetHeight: 0.7 },
  { key: "meteor", kind: "prop", format: "glb", dir: "props", file: "meteor.glb", targetHeight: 2.5 },

  // onboarded crafting stations / functional props (meshopt-compressed GLB,
  // built by scripts/optimize_models.mjs). Editor-placeable (not auto-scattered).
  { key: "blast_furnace", kind: "prop", format: "glb", dir: "stations", file: "blast_furnace.glb", targetHeight: 2.4 },
  // second "version" of the blast furnace (animated-texture variant)
  { key: "blast_furnace_animated", kind: "prop", format: "glb", dir: "stations", file: "blast_furnace_animated.glb", targetHeight: 2.4 },
  { key: "antique_loom", kind: "prop", format: "glb", dir: "stations", file: "antique_loom.glb", targetHeight: 1.8 },
  { key: "dwarven_minecart", kind: "prop", format: "glb", dir: "stations", file: "dwarven_minecart.glb", targetHeight: 1.6 },
  { key: "campfire", kind: "prop", format: "glb", dir: "stations", file: "campfire.glb", targetHeight: 0.8 },
  { key: "torch", kind: "prop", format: "glb", dir: "stations", file: "torch.glb", targetHeight: 1.2, cdnKey: "models/mineloader/stations/torch.glb" },
  // Advanced voxel workbench (Minecraft-style GLB) ΓÇö craft / timed jobs / RMB menu
  {
    key: "workbench_advanced",
    kind: "prop",
    format: "glb",
    dir: "stations",
    file: "workbench_advanced.glb",
    targetHeight: 1.1,
  },
  // Default workbench key — blacksmith/workbench.glb is 404 on Vercel.
  {
    key: "workbench",
    kind: "prop",
    format: "glb",
    dir: "stations",
    file: "workbench_advanced.glb",
    targetHeight: 1.1,
  },

  // Free Low Poly Resources Pack (d1mee) ΓÇö FBXΓåÆGLB vertex-color props for craft
  // stages: raw coal ΓåÆ ore ΓåÆ ingot. Dir: public/assets/resources/lp/
  // NOT tools/weapons (see TOOLS) and NOT avatar anims (static meshes only).
  { key: "lp_coal_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Coal_1.glb", targetHeight: 0.35 },
  { key: "lp_coal_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Coal_2.glb", targetHeight: 0.35 },
  { key: "lp_ore_coal_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Coal_1.glb", targetHeight: 0.55 },
  { key: "lp_ore_coal_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Coal_2.glb", targetHeight: 0.55 },
  { key: "lp_ore_copper_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Copper_1.glb", targetHeight: 0.55 },
  { key: "lp_ore_copper_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Copper_2.glb", targetHeight: 0.55 },
  { key: "lp_ore_iron_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Iron_1.glb", targetHeight: 0.55 },
  { key: "lp_ore_iron_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Iron_2.glb", targetHeight: 0.55 },
  { key: "lp_ore_gold_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Gold_1.glb", targetHeight: 0.55 },
  { key: "lp_ore_gold_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ore_Gold_2.glb", targetHeight: 0.55 },
  { key: "lp_ingot_copper_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Copper_1.glb", targetHeight: 0.18 },
  { key: "lp_ingot_copper_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Copper_2.glb", targetHeight: 0.22 },
  { key: "lp_ingot_copper_3", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Copper_3.glb", targetHeight: 0.28 },
  { key: "lp_ingot_iron_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Iron_1.glb", targetHeight: 0.18 },
  { key: "lp_ingot_iron_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Iron_2.glb", targetHeight: 0.22 },
  { key: "lp_ingot_iron_3", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Iron_3.glb", targetHeight: 0.28 },
  { key: "lp_ingot_gold_1", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Gold_1.glb", targetHeight: 0.18 },
  { key: "lp_ingot_gold_2", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Gold_2.glb", targetHeight: 0.22 },
  { key: "lp_ingot_gold_3", kind: "prop", format: "glb", dir: "resources/lp", file: "Ingot_Gold_3.glb", targetHeight: 0.28 },
  // onboarded hero structures ΓÇö editor-placeable landmark builds
  // footprints below were measured offline from each GLB's bounds (scaled by
  // targetHeight / bboxHeight) and rounded up to whole voxels; door sides are
  // reasoned from the models' front elevations (see StructureMeta note).
  { key: "forest_villa", kind: "prop", format: "glb", dir: "structures", file: "forest_villa.glb", targetHeight: 12, structure: { footprint: { w: 21, d: 12 }, door: { side: "-z", offset: 0 } } },
  { key: "wood_shop", kind: "prop", format: "glb", dir: "structures", file: "wood_shop.glb", targetHeight: 10, structure: { footprint: { w: 20, d: 23 }, door: { side: "-z", offset: 0 } } },
  { key: "pyramid", kind: "prop", format: "glb", dir: "structures", file: "pyramid.glb", targetHeight: 14, structure: { footprint: { w: 58, d: 39 }, door: { side: "-z", offset: 0 } } },
  { key: "survival_house", kind: "prop", format: "glb", dir: "structures", file: "survival_house.glb", targetHeight: 9, structure: { footprint: { w: 5, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "taiga_house", kind: "prop", format: "glb", dir: "structures", file: "taiga_house.glb", targetHeight: 10, structure: { footprint: { w: 21, d: 21 }, door: { side: "-z", offset: 0 } } },
  { key: "houses", kind: "prop", format: "glb", dir: "structures", file: "houses.glb", targetHeight: 8, structure: { footprint: { w: 10, d: 17 }, door: { side: "-z", offset: 0 } } },
  // Showcase packs ΓÇö not live buildings (displayOnly: diorama scale only)
  { key: "australia_pack", kind: "prop", format: "glb", dir: "structures", file: "australia_pack.glb", targetHeight: 4, displayOnly: true },
  // Water Taiga Village ΓÇö default lobby / deploy-test landmark.
  // Footprint ~52├ù41 blocks @ hero scale (~2.4) Γëê village plaza SI fit.
  // Height 16 so roofs sit above 2.4 m humans without shrinking XZ.
  {
    key: "water_taiga_village",
    kind: "prop",
    format: "glb",
    dir: "structures",
    file: "water_taiga_village.glb",
    targetHeight: 16,
    scaleBand: "landmark",
    structure: { footprint: { w: 56, d: 44 }, door: { side: "-z", offset: 0 } },
  },
  // Whole block atlas sheet ΓÇö never flatten land under this; diorama only
  { key: "block_assets", kind: "prop", format: "glb", dir: "structures", file: "block_assets.glb", targetHeight: 4, displayOnly: true },
  // modular building kit ΓÇö grid-snapping construction pieces baked at world
  // scale by voxelcraft/scripts/build_kit_pieces.mjs. targetHeight equals each
  // piece's real bbox height so normalisation resolves to scale 1, letting the
  // pieces tile perfectly on the editor's 3-block snap grid.
  { key: "kit_floor", kind: "prop", format: "glb", dir: "kit", file: "kit_floor.glb", targetHeight: 0.3 },
  { key: "kit_wall", kind: "prop", format: "glb", dir: "kit", file: "kit_wall.glb", targetHeight: 3 },
  { key: "kit_wall_corner", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_corner.glb", targetHeight: 3 },
  { key: "kit_wall_door", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_door.glb", targetHeight: 3 },
  { key: "kit_wall_window", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_window.glb", targetHeight: 3 },
  { key: "kit_roof", kind: "prop", format: "glb", dir: "kit", file: "kit_roof.glb", targetHeight: 1.78 },
  // TNT crate ΓÇö doubles as the bomb's held/thrown view-model (SMART_HELD_MODEL)
  // Updated from minecraft_block_tnt.glb pack (2026-08)
  { key: "tnt", kind: "prop", format: "glb", dir: "props", file: "tnt.glb", targetHeight: 1 },
  // flat minecart rail tile (1.6:0.2 W:H ΓÇö targetHeight 0.25 Γëê a 2-block tile)
  { key: "rail", kind: "prop", format: "glb", dir: "props", file: "rail.glb", targetHeight: 0.25 },
  // merged Sketchfab block packs ΓÇö showcase sheets (not placeable terrain blocks)
  { key: "blocks_pack_ores", kind: "prop", format: "glb", dir: "props", file: "blocks_pack_ores.glb", targetHeight: 3, displayOnly: true },
  { key: "blocks_collection", kind: "prop", format: "glb", dir: "props", file: "blocks_collection.glb", targetHeight: 3, displayOnly: true },
  { key: "blocks_pack_2", kind: "prop", format: "glb", dir: "props", file: "blocks_pack_2.glb", targetHeight: 3, displayOnly: true },
  // ΓöÇΓöÇ Minecraft pack intake (D:\Games\Models ┬╖ 2026-08) ΓÇö seed/codex props ΓöÇΓöÇ
  // Placeable/interact: boat, minecarts, medkit, arrow, tnt. Display-only: block atlases.
  // Full map: minecraft_arena_map.glb (~118MB) is NOT vendored ΓÇö seed shell optional later.
  {
    key: "mc_boat",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "boat.glb",
    targetHeight: 1.2,
  },
  {
    key: "mc_minecarts",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "minecarts.glb",
    targetHeight: 1.5,
  },
  {
    key: "mc_medkit",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "medkit.glb",
    targetHeight: 0.45,
  },
  {
    key: "mc_arrow",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "arrow.glb",
    targetHeight: 0.35,
  },
  {
    key: "mc_tnt",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "tnt_mc.glb",
    targetHeight: 1,
  },
  { key: "kenney_oak_tree", kind: "prop", format: "glb", dir: "props/kenney", file: "tree_oak.glb", targetHeight: 3.2, cdnKey: "models/world/kenney/nature-kit/tree_oak.glb" },
  { key: "kenney_pine_tree", kind: "prop", format: "glb", dir: "props/kenney", file: "tree_pineDefaultA.glb", targetHeight: 3.2, cdnKey: "models/world/kenney/nature-kit/tree_pineDefaultA.glb" },
  { key: "kenney_flower_herb", kind: "prop", format: "glb", dir: "props/kenney", file: "flower_purpleA.glb", targetHeight: 0.35, cdnKey: "models/world/kenney/nature-kit/flower_purpleA.glb" },
  { key: "kenney_palm", kind: "prop", format: "glb", dir: "props/kenney", file: "palm-straight.glb", targetHeight: 4.2, cdnKey: "models/world/kenney/pirate-kit/palm-straight.glb" },
  {
    key: "sector_02_tropical",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "sector_02_tropical.glb",
    targetHeight: 40,
    cdnKey: "models/islands/world-fleet/sectors/sector_02_tropical.glb",
  },
  {
    key: "sector_08_skycastle",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "sector_08_skycastle.glb",
    targetHeight: 48,
    cdnKey: "models/islands/world-fleet/sectors/sector_08_skycastle.glb",
  },
  {
    key: "pirate_test_island",
    kind: "prop",
    format: "glb",
    dir: "islands",
    file: "pirate_test_island.glb",
    targetHeight: 36,
    cdnKey: "models/islands/world-fleet/pirate_test_island.glb",
  },
  {
    key: "mc_adventure_kit",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "adventure_start_kit.glb",
    targetHeight: 2.4,
    displayOnly: true,
  },
  {
    key: "mc_block_pack",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "block_pack.glb",
    targetHeight: 3,
    displayOnly: true,
  },
  {
    key: "mc_blocks_collection",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "blocks_collection.glb",
    targetHeight: 3,
    displayOnly: true,
  },
  {
    key: "mc_blocks_low_poly",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "blocks_pack_low_poly.glb",
    targetHeight: 3,
    displayOnly: true,
  },
  {
    key: "mc_blocks_normal",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "blocks_with_normal_map.glb",
    targetHeight: 3,
    displayOnly: true,
  },
  {
    key: "mc_six_sided_blocks",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "six_sided_blocks.glb",
    targetHeight: 4,
    displayOnly: true,
  },
  {
    key: "mc_assets_voxel",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "assets_voxel.glb",
    targetHeight: 3,
    displayOnly: true,
  },
  {
    key: "mc_block_assets",
    kind: "prop",
    format: "glb",
    dir: "props/minecraft",
    file: "block_assets.glb",
    targetHeight: 4,
    displayOnly: true,
  },
  // decorative weapon-rack display (merged spear pack, not a held weapon)
  { key: "spear_rack", kind: "prop", format: "glb", dir: "props", file: "spear_rack.glb", targetHeight: 2.2, displayOnly: true },
  { key: "dungeon_potion", kind: "prop", format: "glb", dir: "props", file: "dungeon_potion.glb", targetHeight: 0.6 },
  // cosmetic wearables ΓÇö rendered on the avatar rig when equipped (also
  // editor-placeable as decor). Singles extracted from the hat packs by
  // voxelcraft/scripts/extract_hats.mjs.
  { key: "pirate_hat", kind: "prop", format: "glb", dir: "cosmetics", file: "pirate_hat.glb", targetHeight: 0.6 },
  { key: "cape", kind: "prop", format: "glb", dir: "cosmetics", file: "cape.glb", targetHeight: 1.6 },
  { key: "crown", kind: "prop", format: "glb", dir: "cosmetics", file: "crown.glb", targetHeight: 0.4 },
  // targetHeights picked so the width/depth land near the 0.5-unit head after
  // height-normalisation (flat-brimmed hats need small heights or the brim blows up)
  { key: "santa_hat", kind: "prop", format: "glb", dir: "cosmetics", file: "santa_hat.glb", targetHeight: 0.35 },
  { key: "straw_hat", kind: "prop", format: "glb", dir: "cosmetics", file: "straw_hat.glb", targetHeight: 0.2 },
  { key: "chef_hat", kind: "prop", format: "glb", dir: "cosmetics", file: "chef_hat.glb", targetHeight: 0.55 },
  { key: "miner_helmet", kind: "prop", format: "glb", dir: "cosmetics", file: "miner_helmet.glb", targetHeight: 0.3 },
  { key: "traffic_cone", kind: "prop", format: "glb", dir: "cosmetics", file: "traffic_cone.glb", targetHeight: 0.6 },
  { key: "hats_pack_4", kind: "prop", format: "glb", dir: "cosmetics", file: "hats_pack_4.glb", targetHeight: 2, displayOnly: true },
  { key: "hats_pack_5", kind: "prop", format: "glb", dir: "cosmetics", file: "hats_pack_5.glb", targetHeight: 2, displayOnly: true },
  // TVS voxel packs (Village/Knights/Farm/Palace/Cathedral/Wizards/Rangers),
  // baked offline by voxelcraft/scripts/bake_tvs_packs.mjs (FBX -> meshopt GLB,
  // per-model webp texture, rig-shared Human_* clips bound by name). Dims &
  // footprints derive from .local/tvs_bake_report.json (100 raw units ~ 1 block).
  { key: "village_barrel", kind: "prop", format: "glb", dir: "tvs/env", file: "village_barrel.glb", targetHeight: 1.5 },
  { key: "tvs_bush", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_bush.glb", targetHeight: 1.4 },
  { key: "tvs_chair", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_chair.glb", targetHeight: 1.6 },
  { key: "village_crate", kind: "prop", format: "glb", dir: "tvs/env", file: "village_crate.glb", targetHeight: 0.6 },
  { key: "tvs_fence", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_fence.glb", targetHeight: 1.5 },
  { key: "tvs_fence_post", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_fence_post.glb", targetHeight: 1.5 },
  { key: "village_house", kind: "prop", format: "glb", dir: "tvs/env", file: "village_house.glb", targetHeight: 7.1, structure: { footprint: { w: 8, d: 8 }, door: { side: "-z", offset: 0 } } },
  { key: "village_inn", kind: "prop", format: "glb", dir: "tvs/env", file: "village_inn.glb", targetHeight: 12, structure: { footprint: { w: 16, d: 14 }, door: { side: "-z", offset: 0 } } },
  /** Neutral inn / vendor tavern (taberna_del_wow). Author AABB ~81 m; engine fits targetHeight. */
  { key: "taberna_inn", kind: "prop", format: "glb", dir: "tvs/env", file: "taberna_del_wow.glb", targetHeight: 12, scaleBand: "building", cdnKey: "models/buildings/taberna_del_wow.glb", structure: { footprint: { w: 7, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "village_lamppost", kind: "prop", format: "glb", dir: "tvs/env", file: "village_lamppost.glb", targetHeight: 6 },
  { key: "village_market_box", kind: "prop", format: "glb", dir: "tvs/env", file: "village_market_box.glb", targetHeight: 0.5 },
  { key: "village_shop", kind: "prop", format: "glb", dir: "tvs/env", file: "village_shop.glb", targetHeight: 12, structure: { footprint: { w: 14, d: 14 }, door: { side: "-z", offset: 0 } } },
  { key: "village_stall", kind: "prop", format: "glb", dir: "tvs/env", file: "village_stall.glb", targetHeight: 4 },
  { key: "tvs_table", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_table.glb", targetHeight: 0.8 },
  { key: "tvs_tree", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_tree.glb", targetHeight: 5.2 },
  { key: "village_triple_lamppost", kind: "prop", format: "glb", dir: "tvs/env", file: "village_triple_lamppost.glb", targetHeight: 6 },
  { key: "knights_banner", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_banner.glb", targetHeight: 5 },
  { key: "knights_bridge", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_bridge.glb", targetHeight: 10.7 },
  { key: "knights_chair", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_chair.glb", targetHeight: 1.6 },
  { key: "knights_chest", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_chest.glb", targetHeight: 1.5 },
  { key: "castle_gate", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_gate.glb", targetHeight: 10.7, structure: { footprint: { w: 12, d: 5 }, door: { side: "-z", offset: 0 } } },
  { key: "castle_keep", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_keep.glb", targetHeight: 15, structure: { footprint: { w: 25, d: 25 }, door: { side: "-z", offset: 0 } } },
  { key: "tvs_keg", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_keg.glb", targetHeight: 1.9 },
  { key: "knights_statue", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_statue.glb", targetHeight: 5 },
  { key: "tvs_stool", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_stool.glb", targetHeight: 0.5 },
  { key: "knights_table", kind: "prop", format: "glb", dir: "tvs/env", file: "knights_table.glb", targetHeight: 0.8 },
  { key: "castle_tower", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_tower.glb", targetHeight: 16, structure: { footprint: { w: 9, d: 9 }, door: { side: "-z", offset: 0 } } },
  { key: "castle_tower_door", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_tower_door.glb", targetHeight: 16, structure: { footprint: { w: 9, d: 9 }, door: { side: "-z", offset: 0 } } },
  { key: "castle_wall", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_wall.glb", targetHeight: 10.7 },
  { key: "castle_wall_stairs", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_wall_stairs.glb", targetHeight: 10.7 },
  { key: "apple_tree", kind: "prop", format: "glb", dir: "tvs/env", file: "apple_tree.glb", targetHeight: 3.1 },
  { key: "farm_barn", kind: "prop", format: "glb", dir: "tvs/env", file: "farm_barn.glb", targetHeight: 10.6, structure: { footprint: { w: 9, d: 12 }, door: { side: "-z", offset: 0 } } },
  { key: "blackberry_bush", kind: "prop", format: "glb", dir: "tvs/env", file: "blackberry_bush.glb", targetHeight: 1.1 },
  { key: "blueberry_bush", kind: "prop", format: "glb", dir: "tvs/env", file: "blueberry_bush.glb", targetHeight: 1.1 },
  { key: "trough_empty", kind: "prop", format: "glb", dir: "tvs/env", file: "trough_empty.glb", targetHeight: 0.9 },
  { key: "farm_house", kind: "prop", format: "glb", dir: "tvs/env", file: "farm_house.glb", targetHeight: 7.1, structure: { footprint: { w: 16, d: 8 }, door: { side: "-z", offset: 0 } } },
  { key: "farm_fence", kind: "prop", format: "glb", dir: "tvs/env", file: "farm_fence.glb", targetHeight: 1.5 },
  { key: "farm_fence_post", kind: "prop", format: "glb", dir: "tvs/env", file: "farm_fence_post.glb", targetHeight: 1.5 },
  { key: "trough_food", kind: "prop", format: "glb", dir: "tvs/env", file: "trough_food.glb", targetHeight: 0.9 },
  { key: "hay_bale", kind: "prop", format: "glb", dir: "tvs/env", file: "hay_bale.glb", targetHeight: 1.1 },
  { key: "lemon_tree", kind: "prop", format: "glb", dir: "tvs/env", file: "lemon_tree.glb", targetHeight: 3.1 },
  { key: "med_plant", kind: "prop", format: "glb", dir: "tvs/env", file: "med_plant.glb", targetHeight: 1.1 },
  { key: "orange_tree", kind: "prop", format: "glb", dir: "tvs/env", file: "orange_tree.glb", targetHeight: 3.1 },
  { key: "crop_potato", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_potato.glb", targetHeight: 1.3 },
  { key: "crop_pumpkin", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_pumpkin.glb", targetHeight: 0.6 },
  { key: "crop_soil", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_soil.glb", targetHeight: 0.3 },
  { key: "strawberry_bush", kind: "prop", format: "glb", dir: "tvs/env", file: "strawberry_bush.glb", targetHeight: 1.1 },
  { key: "crop_tomato", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_tomato.glb", targetHeight: 2.3 },
  { key: "tvs_tree2", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_tree2.glb", targetHeight: 5.2 },
  { key: "trough_water", kind: "prop", format: "glb", dir: "tvs/env", file: "trough_water.glb", targetHeight: 0.9 },
  { key: "crop_wheat", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_wheat.glb", targetHeight: 2.6 },
  { key: "farm_windmill", kind: "prop", format: "glb", dir: "tvs/env", file: "farm_windmill.glb", targetHeight: 12.4, structure: { footprint: { w: 7, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "crop_young", kind: "prop", format: "glb", dir: "tvs/env", file: "crop_young.glb", targetHeight: 0.5 },
  { key: "palace_carriage", kind: "prop", format: "glb", dir: "tvs/env", file: "palace_carriage.glb", targetHeight: 2.1 },
  { key: "palace_fence", kind: "prop", format: "glb", dir: "tvs/env", file: "palace_fence.glb", targetHeight: 1.5 },
  { key: "palace_fence_post", kind: "prop", format: "glb", dir: "tvs/env", file: "palace_fence_post.glb", targetHeight: 1.5 },
  { key: "palace_fountain", kind: "prop", format: "glb", dir: "tvs/env", file: "palace_fountain.glb", targetHeight: 3.1 },
  { key: "palace", kind: "prop", format: "glb", dir: "tvs/env", file: "palace.glb", targetHeight: 25.6, structure: { footprint: { w: 26, d: 26 }, door: { side: "-z", offset: 0 } } },
  { key: "potted_bush", kind: "prop", format: "glb", dir: "tvs/env", file: "potted_bush.glb", targetHeight: 2 },
  { key: "potted_tree", kind: "prop", format: "glb", dir: "tvs/env", file: "potted_tree.glb", targetHeight: 3 },
  { key: "tvs_bush2", kind: "prop", format: "glb", dir: "tvs/env", file: "tvs_bush2.glb", targetHeight: 1.4 },
  { key: "cathedral", kind: "prop", format: "glb", dir: "tvs/env", file: "cathedral.glb", targetHeight: 20, structure: { footprint: { w: 23, d: 20 }, door: { side: "-z", offset: 0 } } },
  { key: "grave_cross", kind: "prop", format: "glb", dir: "tvs/env", file: "grave_cross.glb", targetHeight: 1.3 },
  { key: "grave_stone", kind: "prop", format: "glb", dir: "tvs/env", file: "grave_stone.glb", targetHeight: 1.2 },
  { key: "cathedral_statue", kind: "prop", format: "glb", dir: "tvs/env", file: "cathedral_statue.glb", targetHeight: 5 },
  { key: "magic_stone", kind: "prop", format: "glb", dir: "tvs/env", file: "magic_stone.glb", targetHeight: 1.6 },
  { key: "sword_in_stone", kind: "prop", format: "glb", dir: "tvs/env", file: "sword_in_stone.glb", targetHeight: 3.2 },
  { key: "wizard_tower", kind: "prop", format: "glb", dir: "tvs/env", file: "wizard_tower.glb", targetHeight: 20, structure: { footprint: { w: 7, d: 7 }, door: { side: "-z", offset: 0 } } },
  { key: "ranger_banner", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_banner.glb", targetHeight: 5 },
  { key: "ranger_campfire", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_campfire.glb", targetHeight: 1.3 },
  { key: "ranger_chair", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_chair.glb", targetHeight: 1.6 },
  { key: "ranger_table", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_table.glb", targetHeight: 0.8 },
  { key: "ranger_tent", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_tent.glb", targetHeight: 3.2 },
  { key: "ranger_tower", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_tower.glb", targetHeight: 11.4, structure: { footprint: { w: 6, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "ranger_tower_door", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_tower_door.glb", targetHeight: 11.4, structure: { footprint: { w: 6, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "ranger_wall", kind: "prop", format: "glb", dir: "tvs/env", file: "ranger_wall.glb", targetHeight: 7.8 },
  { key: "castle_wall_ladder", kind: "prop", format: "glb", dir: "tvs/env", file: "castle_wall_ladder.glb", targetHeight: 7.8 },
  // TVS small props (food, gems, potions, loot)
  { key: "food_apple", kind: "prop", format: "glb", dir: "tvs/props", file: "food_apple.glb", targetHeight: 0.5 },
  { key: "food_beer", kind: "prop", format: "glb", dir: "tvs/props", file: "food_beer.glb", targetHeight: 0.5 },
  { key: "food_beer_glass", kind: "prop", format: "glb", dir: "tvs/props", file: "food_beer_glass.glb", targetHeight: 0.43 },
  { key: "gem_blue", kind: "prop", format: "glb", dir: "tvs/props", file: "gem_blue.glb", targetHeight: 0.4 },
  { key: "food_bread_bun", kind: "prop", format: "glb", dir: "tvs/props", file: "food_bread_bun.glb", targetHeight: 0.5 },
  { key: "food_bread_loaf", kind: "prop", format: "glb", dir: "tvs/props", file: "food_bread_loaf.glb", targetHeight: 0.36 },
  { key: "food_chicken_leg", kind: "prop", format: "glb", dir: "tvs/props", file: "food_chicken_leg.glb", targetHeight: 0.17 },
  { key: "loot_coin", kind: "prop", format: "glb", dir: "tvs/props", file: "loot_coin.glb", targetHeight: 0.13 },
  { key: "loot_coin_purse", kind: "prop", format: "glb", dir: "tvs/props", file: "loot_coin_purse.glb", targetHeight: 0.5 },
  { key: "loot_gold_bar", kind: "prop", format: "glb", dir: "tvs/props", file: "loot_gold_bar.glb", targetHeight: 0.13 },
  { key: "food_grapes", kind: "prop", format: "glb", dir: "tvs/props", file: "food_grapes.glb", targetHeight: 0.5 },
  { key: "gem_green", kind: "prop", format: "glb", dir: "tvs/props", file: "gem_green.glb", targetHeight: 0.4 },
  { key: "food_pie", kind: "prop", format: "glb", dir: "tvs/props", file: "food_pie.glb", targetHeight: 0.29 },
  { key: "food_pork_chop", kind: "prop", format: "glb", dir: "tvs/props", file: "food_pork_chop.glb", targetHeight: 0.06 },
  { key: "gem_red", kind: "prop", format: "glb", dir: "tvs/props", file: "gem_red.glb", targetHeight: 0.4 },
  { key: "food_sausage", kind: "prop", format: "glb", dir: "tvs/props", file: "food_sausage.glb", targetHeight: 0.21 },
  { key: "food_sausage_links", kind: "prop", format: "glb", dir: "tvs/props", file: "food_sausage_links.glb", targetHeight: 0.07 },
  { key: "food_tomatoes", kind: "prop", format: "glb", dir: "tvs/props", file: "food_tomatoes.glb", targetHeight: 0.21 },
  { key: "potion_blue", kind: "prop", format: "glb", dir: "tvs/props", file: "potion_blue.glb", targetHeight: 0.7 },
  { key: "potion_green", kind: "prop", format: "glb", dir: "tvs/props", file: "potion_green.glb", targetHeight: 0.7 },
  { key: "potion_red", kind: "prop", format: "glb", dir: "tvs/props", file: "potion_red.glb", targetHeight: 0.7 },
  { key: "potion_yellow", kind: "prop", format: "glb", dir: "tvs/props", file: "potion_yellow.glb", targetHeight: 0.7 },
  { key: "grail", kind: "prop", format: "glb", dir: "tvs/props", file: "grail.glb", targetHeight: 1 },
  { key: "tome", kind: "prop", format: "glb", dir: "tvs/props", file: "tome.glb", targetHeight: 0.6 },
  { key: "knights_arrow", kind: "prop", format: "glb", dir: "tvs/props", file: "knights_arrow.glb", targetHeight: 0.19 },
  { key: "ranger_arrow", kind: "prop", format: "glb", dir: "tvs/props", file: "ranger_arrow.glb", targetHeight: 0.19 },
  /** Fallen Kings Horn ΓÇö survival portal relic (Codex item + world prop). */
  {
    key: "the_fallen_kings_horn",
    kind: "prop",
    format: "glb",
    dir: "props",
    file: "the_fallen_kings_horn.glb",
    targetHeight: 0.85,
  },
];

/* Animated GLB animals (skeletal; carry Walk/Idle/Run/... clips). Placed as
   wandering wildlife and available in the editor's NPC palette. */
export const ANIMALS: ModelDef[] = [
  { key: "pig", kind: "animal", format: "glb", dir: "animals", file: "Pig.glb", targetHeight: 1.4 },
  { key: "sheep", kind: "animal", format: "glb", dir: "animals", file: "Sheep.glb", targetHeight: 1.6 },
  { key: "horse", kind: "animal", format: "glb", dir: "animals", file: "Horse.glb", targetHeight: 2.6 },
  { key: "cat", kind: "animal", format: "glb", dir: "animals", file: "Cat.glb", targetHeight: 0.9 },
  { key: "dog", kind: "animal", format: "glb", dir: "animals", file: "Dog.glb", targetHeight: 1.3 },
  { key: "wolf", kind: "animal", format: "glb", dir: "animals", file: "Wolf.glb", targetHeight: 1.5 },
  { key: "raccoon", kind: "animal", format: "glb", dir: "animals", file: "Raccoon.glb", targetHeight: 1.0 },
  { key: "chicken", kind: "animal", format: "glb", dir: "animals", file: "Chicken.glb", targetHeight: 1.0 },
  { key: "chick", kind: "animal", format: "glb", dir: "animals", file: "Chick.glb", targetHeight: 0.5 },
  { key: "cheetah", kind: "animal", format: "glb", dir: "animals", file: "Cheetah.glb", targetHeight: 1.1 },
  { key: "crocodile", kind: "animal", format: "glb", dir: "animals", file: "Crocodile.glb", targetHeight: 0.8 },
  { key: "rhino", kind: "animal", format: "glb", dir: "animals", file: "Rhinoceros.glb", targetHeight: 1.9 },
  { key: "owl", kind: "animal", format: "glb", dir: "animals", file: "Owl.glb", targetHeight: 0.7 },
  // Blockbench multi-animal pack (display / seed ambient ΓÇö not single-species isolate)
  {
    key: "mc_animals_pack",
    kind: "animal",
    format: "glb",
    dir: "animals",
    file: "minecraft_animals.glb",
    targetHeight: 1.6,
  },
  // onboarded wildlife (meshopt-compressed GLB via scripts/optimize_models.mjs)
  { key: "buffalo", kind: "animal", format: "glb", dir: "animals", file: "Buffalo.glb", targetHeight: 1.7 },
  { key: "axolotl", kind: "animal", format: "glb", dir: "animals", file: "Axolotl.glb", targetHeight: 0.6 },
  { key: "glow_squid", kind: "animal", format: "glb", dir: "animals", file: "GlowSquid.glb", targetHeight: 0.9 },
  { key: "saddled_pig", kind: "animal", format: "glb", dir: "animals", file: "SaddledPig.glb", targetHeight: 1.0 },
  // TVS voxel packs (Village/Knights/Farm/Palace/Cathedral/Wizards/Rangers),
  // baked offline by voxelcraft/scripts/bake_tvs_packs.mjs (FBX -> meshopt GLB,
  // per-model webp texture, rig-shared Human_* clips bound by name). Dims &
  // footprints derive from .local/tvs_bake_report.json (100 raw units ~ 1 block).
  { key: "war_horse", kind: "animal", format: "glb", dir: "tvs/animals", file: "war_horse.glb", targetHeight: 2.6 },
  { key: "cow", kind: "animal", format: "glb", dir: "tvs/animals", file: "cow.glb", targetHeight: 2.2 },
  { key: "bull", kind: "animal", format: "glb", dir: "tvs/animals", file: "bull.glb", targetHeight: 2.3 },
  { key: "goat", kind: "animal", format: "glb", dir: "tvs/animals", file: "goat.glb", targetHeight: 1.4 },
  { key: "duck", kind: "animal", format: "glb", dir: "tvs/animals", file: "duck.glb", targetHeight: 0.9 },
  { key: "mallard", kind: "animal", format: "glb", dir: "tvs/animals", file: "mallard.glb", targetHeight: 0.9 },
  { key: "rooster", kind: "animal", format: "glb", dir: "tvs/animals", file: "rooster.glb", targetHeight: 1 },
  { key: "corgi", kind: "animal", format: "glb", dir: "tvs/animals", file: "corgi.glb", targetHeight: 0.9 },
  { key: "wizard_owl", kind: "animal", format: "glb", dir: "tvs/animals", file: "wizard_owl.glb", targetHeight: 0.8 },
];

/* Animated "creature" GLBs (monsters, golems, dragons). Like ANIMALS they are
   self-contained skinned/animated meshes that ship their OWN clips (with
   non-standard names like "Idle 01", "dragon_idle", "animation.javion.idle"),
   so they self-animate through the same mixer/actions path ΓÇö the engine falls
   back to each model's first clip when a named clip isn't found. Placeable from
   the editor's NPC palette and documented in the Codex. They are intentionally
   NOT auto-spawned into the procedural world or wired into the foe/boss combat
   system (which uses the shared box_hero rig). */
export const CREATURES: ModelDef[] = [
  // Humanoid combatants ΓÇö targetHeight is meters; loadTemplate applies decade unit fix
  // so cm-scale exports (classic skeleton-warrior 100├ù bug) normalize to ~2.0ΓÇô2.4 m.
  { key: "skeleton_warrior", kind: "character", format: "glb", dir: "creatures", file: "skeleton-warrior.glb", targetHeight: 2.0 },
  { key: "skeleton_warrior_alt", kind: "character", format: "glb", dir: "creatures", file: "SkeletonWarrior.glb", targetHeight: 2.0 },
  { key: "end_enforcer", kind: "character", format: "glb", dir: "creatures", file: "EndEnforcer.glb", targetHeight: 3.6 },
  { key: "iron_golem", kind: "character", format: "glb", dir: "creatures", file: "IronGolem.glb", targetHeight: 3.2 },
  { key: "iron_golem_vox", kind: "character", format: "glb", dir: "creatures", file: "iron-golem.glb", targetHeight: 3.2 },
  { key: "tusker", kind: "character", format: "glb", dir: "creatures", file: "Tusker.glb", targetHeight: 2.6 },
  { key: "mini_dragon", kind: "character", format: "glb", dir: "creatures", file: "MiniDragon.glb", targetHeight: 1.4 },
  { key: "mini_dragon_vox", kind: "character", format: "glb", dir: "creatures", file: "mini-dragon.glb", targetHeight: 1.4 },
  { key: "ender_dragon", kind: "character", format: "glb", dir: "creatures", file: "EnderDragon.glb", targetHeight: 5.0 },
  { key: "ender_dragon_vox", kind: "character", format: "glb", dir: "creatures", file: "ender-dragon.glb", targetHeight: 5.0 },
  { key: "dragonkin", kind: "character", format: "glb", dir: "creatures", file: "Dragonkin.glb", targetHeight: 2.8 },
  // Minecraft mutant drowned (animated) ΓÇö seed/dungeon coastal foe
  {
    key: "mc_drowned",
    kind: "character",
    format: "glb",
    dir: "creatures",
    file: "minecraft_drowned.glb",
    targetHeight: 1.9,
  },
  // voxgrudge Blockbench pack (models/creatures/*.glb)
  { key: "cheetah", kind: "character", format: "glb", dir: "creatures", file: "cheetah.glb", targetHeight: 1.3 },
  { key: "owl", kind: "character", format: "glb", dir: "creatures", file: "owl.glb", targetHeight: 0.9 },
  { key: "crocodile", kind: "character", format: "glb", dir: "creatures", file: "crocodile.glb", targetHeight: 1.2 },
  { key: "rhinoceros", kind: "character", format: "glb", dir: "creatures", file: "rhinoceros.glb", targetHeight: 2.2 },
  { key: "werewolf", kind: "character", format: "glb", dir: "creatures", file: "werewolf.glb", targetHeight: 2.0 },
  { key: "drake", kind: "character", format: "glb", dir: "creatures", file: "drake.glb", targetHeight: 3.2 },
  { key: "karate_boss", kind: "character", format: "glb", dir: "creatures", file: "karate-boss.glb", targetHeight: 2.2 },
  { key: "voxel_lava", kind: "character", format: "glb", dir: "creatures", file: "voxel-lava.glb", targetHeight: 1.8 },
  // prop-class interactable also registered as creature path (cannon.glb)
  { key: "cannon_creature", kind: "character", format: "glb", dir: "creatures", file: "cannon.glb", targetHeight: 1.35 },
  // onboarded monsters + static villagers (meshopt-compressed GLB). Editor NPC
  // palette + Codex only; not auto-spawned (same contract as the rest of CREATURES).
  { key: "indominus_rex", kind: "character", format: "glb", dir: "creatures", file: "IndominusRex.glb", targetHeight: 4.0 },
  { key: "mutant_zombie", kind: "character", format: "glb", dir: "creatures", file: "MutantZombie.glb", targetHeight: 3.0 },
  { key: "mutant_drowned", kind: "character", format: "glb", dir: "creatures", file: "MutantDrowned.glb", targetHeight: 3.0 },
  { key: "better_enderman", kind: "character", format: "glb", dir: "creatures", file: "BetterEnderman.glb", targetHeight: 3.4 },
  { key: "upgraded_iron_golem", kind: "character", format: "glb", dir: "creatures", file: "UpgradedIronGolem.glb", targetHeight: 3.4 },
  { key: "javion_dragonkin", kind: "character", format: "glb", dir: "creatures", file: "JavionDragonkin.glb", targetHeight: 2.8 },
  { key: "villager_knight", kind: "character", format: "glb", dir: "creatures", file: "VillagerKnight.glb", targetHeight: 1.8 },
  { key: "villager_archer", kind: "character", format: "glb", dir: "creatures", file: "VillagerArcher.glb", targetHeight: 1.8 },
];

/* Authentic Minecraft-style "extruded pixel" tools (Axe/Pickaxe/Shovel/Sword ├ù
   Wood/Stone/Gold/Diamond). Each is a self-contained GLB baked OFFLINE by
   `.local/build_pixel_tools.mjs` from OUR OWN 16x16 pixel-art textures (no Mojang
   vanilla art): the 16x16 sprite silhouette is extruded one pixel deep and the
   single embedded NEAREST-filtered PNG colours every face. Loads through the
   normal GLTFLoader path. Used as inventory item icons, the held first-person
   view-model, and editor-placeable props. To tweak the art, edit the grids in
   the build script and re-run it. */
export const TOOLS: ModelDef[] = [
  { key: "axe_wood", kind: "tool", format: "glb", dir: "tools", file: "axe_wood.glb", targetHeight: 1.4 },
  { key: "axe_stone", kind: "tool", format: "glb", dir: "tools", file: "axe_stone.glb", targetHeight: 1.4 },
  { key: "axe_gold", kind: "tool", format: "glb", dir: "tools", file: "axe_gold.glb", targetHeight: 1.4 },
  { key: "axe_diamond", kind: "tool", format: "glb", dir: "tools", file: "axe_diamond.glb", targetHeight: 1.4 },
  { key: "pickaxe_wood", kind: "tool", format: "glb", dir: "tools", file: "pickaxe_wood.glb", targetHeight: 1.4 },
  { key: "pickaxe_stone", kind: "tool", format: "glb", dir: "tools", file: "pickaxe_stone.glb", targetHeight: 1.4 },
  { key: "pickaxe_gold", kind: "tool", format: "glb", dir: "tools", file: "pickaxe_gold.glb", targetHeight: 1.4 },
  { key: "pickaxe_diamond", kind: "tool", format: "glb", dir: "tools", file: "pickaxe_diamond.glb", targetHeight: 1.4 },
  { key: "shovel_wood", kind: "tool", format: "glb", dir: "tools", file: "shovel_wood.glb", targetHeight: 1.4 },
  { key: "shovel_stone", kind: "tool", format: "glb", dir: "tools", file: "shovel_stone.glb", targetHeight: 1.4 },
  { key: "shovel_gold", kind: "tool", format: "glb", dir: "tools", file: "shovel_gold.glb", targetHeight: 1.4 },
  { key: "shovel_diamond", kind: "tool", format: "glb", dir: "tools", file: "shovel_diamond.glb", targetHeight: 1.4 },
  { key: "sword_wood", kind: "tool", format: "glb", dir: "tools", file: "sword_wood.glb", targetHeight: 1.6 },
  { key: "sword_stone", kind: "tool", format: "glb", dir: "tools", file: "sword_stone.glb", targetHeight: 1.6 },
  { key: "sword_gold", kind: "tool", format: "glb", dir: "tools", file: "sword_gold.glb", targetHeight: 1.6 },
  { key: "sword_diamond", kind: "tool", format: "glb", dir: "tools", file: "sword_diamond.glb", targetHeight: 1.6 },
  // Glitch voxel weapons (OBJΓåÆGLB bake) ΓÇö copper/silver/gold/diamond tool set
  // Source: D:\Games\Models\_codex_prod\raw\glitch-weapons\weapons
  // Icons: item-icons/glitch/{tier}_{tool}.png (1024ΓåÆstaged PNG)
  { key: "copper_axe", kind: "tool", format: "glb", dir: "tools/glitch", file: "copper_axe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/copper_axe.glb" },
  { key: "copper_pickaxe", kind: "tool", format: "glb", dir: "tools/glitch", file: "copper_pickaxe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/copper_pickaxe.glb" },
  { key: "copper_shovel", kind: "tool", format: "glb", dir: "tools/glitch", file: "copper_shovel.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/copper_shovel.glb" },
  { key: "copper_sword", kind: "tool", format: "glb", dir: "tools/glitch", file: "copper_sword.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/copper_sword.glb" },
  { key: "copper_scythe", kind: "tool", format: "glb", dir: "tools/glitch", file: "copper_scythe.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/copper_scythe.glb" },
  { key: "silver_axe", kind: "tool", format: "glb", dir: "tools/glitch", file: "silver_axe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/silver_axe.glb" },
  { key: "silver_pickaxe", kind: "tool", format: "glb", dir: "tools/glitch", file: "silver_pickaxe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/silver_pickaxe.glb" },
  { key: "silver_shovel", kind: "tool", format: "glb", dir: "tools/glitch", file: "silver_shovel.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/silver_shovel.glb" },
  { key: "silver_sword", kind: "tool", format: "glb", dir: "tools/glitch", file: "silver_sword.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/silver_sword.glb" },
  { key: "silver_scythe", kind: "tool", format: "glb", dir: "tools/glitch", file: "silver_scythe.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/silver_scythe.glb" },
  { key: "glitch_gold_axe", kind: "tool", format: "glb", dir: "tools/glitch", file: "gold_axe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/gold_axe.glb" },
  { key: "glitch_gold_pickaxe", kind: "tool", format: "glb", dir: "tools/glitch", file: "gold_pickaxe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/gold_pickaxe.glb" },
  { key: "glitch_gold_shovel", kind: "tool", format: "glb", dir: "tools/glitch", file: "gold_shovel.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/gold_shovel.glb" },
  { key: "glitch_gold_sword", kind: "tool", format: "glb", dir: "tools/glitch", file: "gold_sword.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/gold_sword.glb" },
  { key: "glitch_gold_scythe", kind: "tool", format: "glb", dir: "tools/glitch", file: "gold_scythe.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/gold_scythe.glb" },
  { key: "glitch_diamond_axe", kind: "tool", format: "glb", dir: "tools/glitch", file: "diamond_axe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/diamond_axe.glb" },
  { key: "glitch_diamond_pickaxe", kind: "tool", format: "glb", dir: "tools/glitch", file: "diamond_pickaxe.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/diamond_pickaxe.glb" },
  { key: "glitch_diamond_shovel", kind: "tool", format: "glb", dir: "tools/glitch", file: "diamond_shovel.glb", targetHeight: 1.4, cdnKey: "models/free/glitch-weapons/diamond_shovel.glb" },
  { key: "glitch_diamond_sword", kind: "tool", format: "glb", dir: "tools/glitch", file: "diamond_sword.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/diamond_sword.glb" },
  { key: "glitch_diamond_scythe", kind: "tool", format: "glb", dir: "tools/glitch", file: "diamond_scythe.glb", targetHeight: 1.6, cdnKey: "models/free/glitch-weapons/diamond_scythe.glb" },
  // Elf_Free held weapons
  { key: "elf_sword", kind: "tool", format: "glb", dir: "weapons/elf_free", file: "elf_sword.glb", targetHeight: 1.2, cdnKey: "models/free/elf/weapons/elf_sword.glb" },
  { key: "elf_crystal_spear", kind: "tool", format: "glb", dir: "weapons/elf_free", file: "elf_crystal_spear.glb", targetHeight: 1.4, cdnKey: "models/free/elf/weapons/elf_crystal_spear.glb" },
  { key: "elf_magma_staff", kind: "tool", format: "glb", dir: "weapons/elf_free", file: "elf_magma_staff.glb", targetHeight: 1.4, cdnKey: "models/free/elf/weapons/elf_magma_staff.glb" },
  // Voxel Free Sample (OBJ+PNG ΓåÆ production GLB) ΓÇö Fantasy Weapon Source pack
  // Source: D:\Games\Models\_codex_ingest_2026-07-24\voxelweapons\Free Sample
  // Bake: grudge-convert obj2glb + glb2glb --height 1.2 (Y-up, textures embedded)
  { key: "vw_pickaxe", kind: "tool", format: "glb", dir: "weapons/voxel_free", file: "vw_pickaxe.glb", targetHeight: 1.2 },
  { key: "vw_axe", kind: "tool", format: "glb", dir: "weapons/voxel_free", file: "vw_axe.glb", targetHeight: 1.2 },
  { key: "vw_scythe", kind: "tool", format: "glb", dir: "weapons/voxel_free", file: "vw_scythe.glb", targetHeight: 1.2 },
  { key: "vw_sword", kind: "tool", format: "glb", dir: "weapons/voxel_free", file: "vw_sword.glb", targetHeight: 1.2 },
  // onboarded premium weapons (self-contained, meshopt-compressed GLB via
  // scripts/optimize_models.mjs). Editor-placeable + held-model / recipe-linkable.
  { key: "mc_sword", kind: "tool", format: "glb", dir: "weapons", file: "mc_sword.glb", targetHeight: 1.6 },
  { key: "mc_scythe", kind: "tool", format: "glb", dir: "weapons", file: "mc_scythe.glb", targetHeight: 1.8 },
  { key: "mc_spear", kind: "tool", format: "glb", dir: "weapons", file: "mc_spear.glb", targetHeight: 1.9 },
  { key: "mc_iron_spear", kind: "tool", format: "glb", dir: "weapons", file: "mc_iron_spear.glb", targetHeight: 1.9 },
  { key: "mc_mace", kind: "tool", format: "glb", dir: "weapons", file: "mc_mace.glb", targetHeight: 1.6 },
  { key: "sawed_shotgun", kind: "tool", format: "glb", dir: "weapons", file: "sawed_shotgun.glb", targetHeight: 0.9 },
  // TVS voxel packs (Village/Knights/Farm/Palace/Cathedral/Wizards/Rangers),
  // baked offline by voxelcraft/scripts/bake_tvs_packs.mjs (FBX -> meshopt GLB,
  // per-model webp texture, rig-shared Human_* clips bound by name). Dims &
  // footprints derive from .local/tvs_bake_report.json (100 raw units ~ 1 block).
  { key: "butcher_knife", kind: "tool", format: "glb", dir: "tvs/weapons", file: "butcher_knife.glb", targetHeight: 0.18 },
  { key: "knights_axe", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_axe.glb", targetHeight: 0.8 },
  { key: "knights_bow", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_bow.glb", targetHeight: 0.23 },
  { key: "captain_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "captain_sword.glb", targetHeight: 0.37 },
  { key: "champion_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "champion_sword.glb", targetHeight: 0.37 },
  { key: "commander_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "commander_sword.glb", targetHeight: 0.37 },
  { key: "knights_hammer", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_hammer.glb", targetHeight: 0.68 },
  { key: "knights_lance", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_lance.glb", targetHeight: 0.24 },
  { key: "knights_mace", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_mace.glb", targetHeight: 0.26 },
  { key: "knights_scimitar", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_scimitar.glb", targetHeight: 0.27 },
  { key: "knights_shield", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_shield.glb", targetHeight: 1.3 },
  { key: "knights_spear", kind: "tool", format: "glb", dir: "tvs/weapons", file: "knights_spear.glb", targetHeight: 0.14 },
  { key: "ranger_axe", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_axe.glb", targetHeight: 0.8 },
  { key: "ranger_bow", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_bow.glb", targetHeight: 0.23 },
  { key: "ranger_dagger", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_dagger.glb", targetHeight: 0.17 },
  { key: "ranger_hammer", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_hammer.glb", targetHeight: 0.68 },
  { key: "ranger_mace", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_mace.glb", targetHeight: 0.27 },
  { key: "ranger_scimitar", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_scimitar.glb", targetHeight: 0.27 },
  { key: "ranger_shield", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_shield.glb", targetHeight: 1.3 },
  { key: "ranger_spear", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_spear.glb", targetHeight: 0.14 },
  { key: "ranger_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "ranger_sword.glb", targetHeight: 0.16 },
  { key: "royal_sceptre", kind: "tool", format: "glb", dir: "tvs/weapons", file: "royal_sceptre.glb", targetHeight: 1.2 },
  { key: "palace_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "palace_sword.glb", targetHeight: 0.27 },
  { key: "crusader_shield", kind: "tool", format: "glb", dir: "tvs/weapons", file: "crusader_shield.glb", targetHeight: 1.3 },
  { key: "cathedral_spear", kind: "tool", format: "glb", dir: "tvs/weapons", file: "cathedral_spear.glb", targetHeight: 0.14 },
  { key: "cleric_staff", kind: "tool", format: "glb", dir: "tvs/weapons", file: "cleric_staff.glb", targetHeight: 1.9 },
  { key: "crusader_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "crusader_sword.glb", targetHeight: 0.27 },
  { key: "witch_broom", kind: "tool", format: "glb", dir: "tvs/weapons", file: "witch_broom.glb", targetHeight: 1.9 },
  { key: "wizard_staff", kind: "tool", format: "glb", dir: "tvs/weapons", file: "wizard_staff.glb", targetHeight: 1.9 },
  { key: "wizard_sword", kind: "tool", format: "glb", dir: "tvs/weapons", file: "wizard_sword.glb", targetHeight: 1.6 },
  { key: "wizard_wand", kind: "tool", format: "glb", dir: "tvs/weapons", file: "wizard_wand.glb", targetHeight: 0.9 },
  { key: "pitchfork", kind: "tool", format: "glb", dir: "tvs/weapons", file: "pitchfork.glb", targetHeight: 1.8 },
  { key: "farm_scythe", kind: "tool", format: "glb", dir: "tvs/weapons", file: "farm_scythe.glb", targetHeight: 1.8 },
  { key: "farm_spade", kind: "tool", format: "glb", dir: "tvs/weapons", file: "farm_spade.glb", targetHeight: 1.8 },
];

/* Premium RPG weapons (MagicaVoxel OBJ) forged at the blacksmith. All share ONE
   palette PNG (no per-weapon MTL shipped) so they load via `paletteOverride`.
   Each key matches the crafted item's `model` key (see recipes.ts "forged"). */
export const WEAPONS: ModelDef[] = [
  { key: "knight_sword", kind: "tool", format: "obj", dir: "rpg_weapons", file: "knight_sword.obj", targetHeight: 1.7, paletteOverride: "palette.png" },
  { key: "saber", kind: "tool", format: "obj", dir: "rpg_weapons", file: "saber.obj", targetHeight: 1.6, paletteOverride: "palette.png" },
  { key: "scimitar", kind: "tool", format: "obj", dir: "rpg_weapons", file: "scimitar.obj", targetHeight: 1.6, paletteOverride: "palette.png" },
  { key: "falchion", kind: "tool", format: "obj", dir: "rpg_weapons", file: "falchion.obj", targetHeight: 1.6, paletteOverride: "palette.png" },
  { key: "flail", kind: "tool", format: "obj", dir: "rpg_weapons", file: "flail.obj", targetHeight: 1.7, paletteOverride: "palette.png" },
  { key: "war_maul", kind: "tool", format: "obj", dir: "rpg_weapons", file: "war_maul.obj", targetHeight: 1.8, paletteOverride: "palette.png" },
  { key: "battle_axe", kind: "tool", format: "obj", dir: "rpg_weapons", file: "battle_axe.obj", targetHeight: 1.7, paletteOverride: "palette.png" },
  { key: "rondel_dagger", kind: "tool", format: "obj", dir: "rpg_weapons", file: "rondel_dagger.obj", targetHeight: 1.1, paletteOverride: "palette.png" },
  { key: "longbow", kind: "tool", format: "obj", dir: "rpg_weapons", file: "longbow.obj", targetHeight: 1.9, paletteOverride: "palette.png" },
  { key: "runed_staff", kind: "tool", format: "obj", dir: "rpg_weapons", file: "runed_staff.obj", targetHeight: 1.9, paletteOverride: "palette.png" },
];

/** Lookup a model def by key across every catalog. */
export function findModelDef(key: string): ModelDef | undefined {
  return (
    TOOLS.find((d) => d.key === key) ??
    WEAPONS.find((d) => d.key === key) ??
    PROPS.find((d) => d.key === key) ??
    CHARACTERS.find((d) => d.key === key) ??
    ANIMALS.find((d) => d.key === key) ??
    CREATURES.find((d) => d.key === key)
  );
}
