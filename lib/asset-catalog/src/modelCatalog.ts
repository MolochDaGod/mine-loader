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

/** Placement metadata for large "structure" props (houses, shops, villas…).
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
   *  visually verified in-engine — flip the side if a door ends up buried. */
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
  /** force this texture (in the same dir) onto every material — used for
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
}

/* ---------- CATALOG ---------- */
export const CHARACTERS: ModelDef[] = [
  { key: "hero", kind: "character", format: "fbx", dir: "characters", file: "Character_Hero.fbx", targetHeight: 2.6 },
  { key: "zombie", kind: "character", format: "fbx", dir: "characters", file: "Character_Zombie.fbx", targetHeight: 2.6 },
  { key: "villager0", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager1", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character01.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager2", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character02.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager3", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character03.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager4", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character04.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  { key: "villager5", kind: "character", format: "fbx", dir: "characters", file: "TPose_Character05.fbx", targetHeight: 2.4, paletteOverride: "DungeonCrawler_Character.png" },
  // Rigged, skeletally-animated humanoid: the "box" Mixamo character baked with
  // a curated mixamorig clip set (Idle/Walk/Run/Punch/Kick/Hit/Death + sword/
  // magic/rifle/bow attacks). Unlike the static FBX above, this IS skinned and
  // carries clips, so its instances expose an AnimationMixer + named actions
  // (see .local/bake_character.mjs for the bake). Used for villagers + foes.
  { key: "box_hero", kind: "character", format: "glb", dir: "characters", file: "box_hero.glb", targetHeight: 2.4 },
];

export const PROPS: ModelDef[] = [
  // beach / tropical / village
  { key: "palm", kind: "prop", format: "fbx", dir: "props", file: "PalmTree.fbx", targetHeight: 9 },
  { key: "rock4", kind: "prop", format: "fbx", dir: "props", file: "Rock_4.fbx", targetHeight: 3 },
  { key: "building", kind: "prop", format: "fbx", dir: "props", file: "Building_1.fbx", targetHeight: 7, structure: { footprint: { w: 7, d: 7 }, door: { side: "-z", offset: 0 } } },
  { key: "bridge", kind: "prop", format: "fbx", dir: "props", file: "Bridge_2.fbx", targetHeight: 3 },
  { key: "chest", kind: "prop", format: "fbx", dir: "props", file: "Chest.fbx", targetHeight: 1.4 },
  { key: "lantern", kind: "prop", format: "fbx", dir: "props", file: "Lantern_1.fbx", targetHeight: 2.2 },
  { key: "boat", kind: "prop", format: "fbx", dir: "props", file: "Boat.fbx", targetHeight: 4 },
  { key: "rowboat", kind: "prop", format: "fbx", dir: "props", file: "Rowboat.fbx", targetHeight: 1.6 },
  // converted from a Blockbench .bbmodel via .local/convert_bbmodel.mjs (textures
  // baked into the GLB); deployed above the player in Play mode (P to glide).
  { key: "parachute", kind: "prop", format: "glb", dir: "props", file: "parachute.glb", targetHeight: 4.2 },
  // mountain / barren
  { key: "rock3", kind: "prop", format: "fbx", dir: "props", file: "Rock_3.fbx", targetHeight: 4 },
  { key: "rock10", kind: "prop", format: "fbx", dir: "props", file: "Rock_10.fbx", targetHeight: 5 },
  { key: "rock11", kind: "prop", format: "fbx", dir: "props", file: "Rock_11.fbx", targetHeight: 6 },
  { key: "rock12", kind: "prop", format: "fbx", dir: "props", file: "Rock_12.fbx", targetHeight: 4 },
  // dungeon (MagicaVoxel OBJ)
  { key: "knight_statue", kind: "prop", format: "obj", dir: "dungeon", file: "knight_statue.obj", targetHeight: 4 },
  { key: "pillar", kind: "prop", format: "obj", dir: "dungeon", file: "pillar.obj", targetHeight: 5 },
  { key: "dungeon_chest", kind: "prop", format: "obj", dir: "dungeon", file: "chest.obj", targetHeight: 1.4 },
  { key: "door_frame", kind: "prop", format: "obj", dir: "dungeon", file: "door_frame.obj", targetHeight: 4 },
  // blacksmith station (MagicaVoxel OBJ + per-prop textures) — placed in villages
  { key: "forge", kind: "prop", format: "obj", dir: "blacksmith", file: "forge.obj", targetHeight: 2.4 },
  { key: "anvil", kind: "prop", format: "obj", dir: "blacksmith", file: "anvil.obj", targetHeight: 1.1 },
  { key: "grindstone", kind: "prop", format: "obj", dir: "blacksmith", file: "grindstone.obj", targetHeight: 1.3 },
  { key: "bellow", kind: "prop", format: "obj", dir: "blacksmith", file: "bellow.obj", targetHeight: 1.1 },
  { key: "blacksmith_stand", kind: "prop", format: "obj", dir: "blacksmith", file: "blacksmith_stand.obj", targetHeight: 1.6 },
  { key: "weapon_rack", kind: "prop", format: "obj", dir: "blacksmith", file: "weapon_rack.obj", targetHeight: 2.2 },
  { key: "barrel_water", kind: "prop", format: "obj", dir: "blacksmith", file: "barrel_water.obj", targetHeight: 1.2 },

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
  { key: "torch", kind: "prop", format: "glb", dir: "stations", file: "torch.glb", targetHeight: 1.2 },
  // onboarded hero structures — editor-placeable landmark builds
  // footprints below were measured offline from each GLB's bounds (scaled by
  // targetHeight / bboxHeight) and rounded up to whole voxels; door sides are
  // reasoned from the models' front elevations (see StructureMeta note).
  { key: "forest_villa", kind: "prop", format: "glb", dir: "structures", file: "forest_villa.glb", targetHeight: 12, structure: { footprint: { w: 21, d: 12 }, door: { side: "-z", offset: 0 } } },
  { key: "wood_shop", kind: "prop", format: "glb", dir: "structures", file: "wood_shop.glb", targetHeight: 10, structure: { footprint: { w: 20, d: 23 }, door: { side: "-z", offset: 0 } } },
  { key: "pyramid", kind: "prop", format: "glb", dir: "structures", file: "pyramid.glb", targetHeight: 14, structure: { footprint: { w: 58, d: 39 }, door: { side: "-z", offset: 0 } } },
  { key: "survival_house", kind: "prop", format: "glb", dir: "structures", file: "survival_house.glb", targetHeight: 9, structure: { footprint: { w: 5, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "taiga_house", kind: "prop", format: "glb", dir: "structures", file: "taiga_house.glb", targetHeight: 10, structure: { footprint: { w: 21, d: 21 }, door: { side: "-z", offset: 0 } } },
  { key: "houses", kind: "prop", format: "glb", dir: "structures", file: "houses.glb", targetHeight: 8, structure: { footprint: { w: 10, d: 17 }, door: { side: "-z", offset: 0 } } },
  { key: "australia_pack", kind: "prop", format: "glb", dir: "structures", file: "australia_pack.glb", targetHeight: 6, structure: { footprint: { w: 6, d: 6 }, door: { side: "-z", offset: 0 } } },
  { key: "water_taiga_village", kind: "prop", format: "glb", dir: "structures", file: "water_taiga_village.glb", targetHeight: 12, structure: { footprint: { w: 52, d: 41 }, door: { side: "-z", offset: 0 } } },
  // block_assets is a whole display sheet (~94×118 blocks) — deliberately no
  // structure meta so the site-prep system never tries to flatten that much land.
  { key: "block_assets", kind: "prop", format: "glb", dir: "structures", file: "block_assets.glb", targetHeight: 4 },
  // modular building kit — grid-snapping construction pieces baked at world
  // scale by voxelcraft/scripts/build_kit_pieces.mjs. targetHeight equals each
  // piece's real bbox height so normalisation resolves to scale 1, letting the
  // pieces tile perfectly on the editor's 3-block snap grid.
  { key: "kit_floor", kind: "prop", format: "glb", dir: "kit", file: "kit_floor.glb", targetHeight: 0.3 },
  { key: "kit_wall", kind: "prop", format: "glb", dir: "kit", file: "kit_wall.glb", targetHeight: 3 },
  { key: "kit_wall_corner", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_corner.glb", targetHeight: 3 },
  { key: "kit_wall_door", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_door.glb", targetHeight: 3 },
  { key: "kit_wall_window", kind: "prop", format: "glb", dir: "kit", file: "kit_wall_window.glb", targetHeight: 3 },
  { key: "kit_roof", kind: "prop", format: "glb", dir: "kit", file: "kit_roof.glb", targetHeight: 1.78 },
  // decorative weapon-rack display (merged spear pack, not a held weapon)
  { key: "spear_rack", kind: "prop", format: "glb", dir: "props", file: "spear_rack.glb", targetHeight: 2.2 },
  { key: "dungeon_potion", kind: "prop", format: "glb", dir: "props", file: "dungeon_potion.glb", targetHeight: 0.6 },
  // cosmetic wearables — rendered on the avatar rig when equipped (also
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
  { key: "hats_pack_4", kind: "prop", format: "glb", dir: "cosmetics", file: "hats_pack_4.glb", targetHeight: 2 },
  { key: "hats_pack_5", kind: "prop", format: "glb", dir: "cosmetics", file: "hats_pack_5.glb", targetHeight: 2 },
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
  // onboarded wildlife (meshopt-compressed GLB via scripts/optimize_models.mjs)
  { key: "buffalo", kind: "animal", format: "glb", dir: "animals", file: "Buffalo.glb", targetHeight: 1.7 },
  { key: "axolotl", kind: "animal", format: "glb", dir: "animals", file: "Axolotl.glb", targetHeight: 0.6 },
  { key: "glow_squid", kind: "animal", format: "glb", dir: "animals", file: "GlowSquid.glb", targetHeight: 0.9 },
  { key: "saddled_pig", kind: "animal", format: "glb", dir: "animals", file: "SaddledPig.glb", targetHeight: 1.0 },
];

/* Animated "creature" GLBs (monsters, golems, dragons). Like ANIMALS they are
   self-contained skinned/animated meshes that ship their OWN clips (with
   non-standard names like "Idle 01", "dragon_idle", "animation.javion.idle"),
   so they self-animate through the same mixer/actions path — the engine falls
   back to each model's first clip when a named clip isn't found. Placeable from
   the editor's NPC palette and documented in the Codex. They are intentionally
   NOT auto-spawned into the procedural world or wired into the foe/boss combat
   system (which uses the shared box_hero rig). */
export const CREATURES: ModelDef[] = [
  { key: "skeleton_warrior", kind: "character", format: "glb", dir: "creatures", file: "SkeletonWarrior.glb", targetHeight: 2.4 },
  { key: "end_enforcer", kind: "character", format: "glb", dir: "creatures", file: "EndEnforcer.glb", targetHeight: 3.6 },
  { key: "iron_golem", kind: "character", format: "glb", dir: "creatures", file: "IronGolem.glb", targetHeight: 3.2 },
  { key: "tusker", kind: "character", format: "glb", dir: "creatures", file: "Tusker.glb", targetHeight: 2.6 },
  { key: "mini_dragon", kind: "character", format: "glb", dir: "creatures", file: "MiniDragon.glb", targetHeight: 1.4 },
  { key: "ender_dragon", kind: "character", format: "glb", dir: "creatures", file: "EnderDragon.glb", targetHeight: 5.0 },
  { key: "dragonkin", kind: "character", format: "glb", dir: "creatures", file: "Dragonkin.glb", targetHeight: 2.8 },
  // onboarded monsters + static villagers (meshopt-compressed GLB). Editor NPC
  // palette + Codex only; not auto-spawned (same contract as the rest of CREATURES).
  { key: "indominus_rex", kind: "character", format: "glb", dir: "creatures", file: "IndominusRex.glb", targetHeight: 4.0 },
  { key: "mutant_zombie", kind: "character", format: "glb", dir: "creatures", file: "MutantZombie.glb", targetHeight: 3.0 },
  { key: "mutant_drowned", kind: "character", format: "glb", dir: "creatures", file: "MutantDrowned.glb", targetHeight: 3.0 },
  { key: "better_enderman", kind: "character", format: "glb", dir: "creatures", file: "BetterEnderman.glb", targetHeight: 3.4 },
  { key: "upgraded_iron_golem", kind: "character", format: "glb", dir: "creatures", file: "UpgradedIronGolem.glb", targetHeight: 3.4 },
  { key: "javion_dragonkin", kind: "character", format: "glb", dir: "creatures", file: "JavionDragonkin.glb", targetHeight: 2.8 },
  { key: "villager_knight", kind: "character", format: "glb", dir: "creatures", file: "VillagerKnight.glb", targetHeight: 2.4 },
  { key: "villager_archer", kind: "character", format: "glb", dir: "creatures", file: "VillagerArcher.glb", targetHeight: 2.4 },
];

/* Authentic Minecraft-style "extruded pixel" tools (Axe/Pickaxe/Shovel/Sword ×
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
  // onboarded premium weapons (self-contained, meshopt-compressed GLB via
  // scripts/optimize_models.mjs). Editor-placeable + held-model / recipe-linkable.
  { key: "mc_sword", kind: "tool", format: "glb", dir: "weapons", file: "mc_sword.glb", targetHeight: 1.6 },
  { key: "mc_scythe", kind: "tool", format: "glb", dir: "weapons", file: "mc_scythe.glb", targetHeight: 1.8 },
  { key: "mc_spear", kind: "tool", format: "glb", dir: "weapons", file: "mc_spear.glb", targetHeight: 1.9 },
  { key: "mc_iron_spear", kind: "tool", format: "glb", dir: "weapons", file: "mc_iron_spear.glb", targetHeight: 1.9 },
  { key: "mc_mace", kind: "tool", format: "glb", dir: "weapons", file: "mc_mace.glb", targetHeight: 1.6 },
  { key: "sawed_shotgun", kind: "tool", format: "glb", dir: "weapons", file: "sawed_shotgun.glb", targetHeight: 0.9 },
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
