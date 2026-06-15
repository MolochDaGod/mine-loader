import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadEpicFight } from "./epicFightLoader";

/* =====================================================
   MODEL LIBRARY
   Loads Synty-style FBX/OBJ assets and glTF (GLB) animals,
   normalises them to the voxel block scale (1 voxel = 1 world
   unit), caches the templates, and instantiates animated/static
   clones. GLB animals carry skeletal animation clips (Walk/Idle/
   Run/...), so their instances expose an AnimationMixer.
===================================================== */

/* Single seam for where the 3D asset library ("voxel mine") is served from.
   Defaults to the locally-bundled `${BASE_URL}assets/`. Set VITE_ASSET_BASE_URL
   (a full URL pointing at the assets root, e.g. an R2/CDN public bucket URL) to
   load every model/texture from there at runtime — no code change needed, the
   curated library just has to be uploaded preserving the same folder layout. */
function resolveAssetBase(): string {
  const override = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined)?.trim();
  if (override) return override.endsWith("/") ? override : `${override}/`;
  return `${import.meta.env.BASE_URL}assets/`;
}

export const ASSET_BASE = resolveAssetBase();

export type ModelKind = "character" | "prop" | "animal" | "tool";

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
}

interface Template {
  raw: THREE.Object3D;
  scale: number;
  offset: THREE.Vector3;
  /** skeletal animation clips (GLB animals); empty for static models */
  animations: THREE.AnimationClip[];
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
  { key: "building", kind: "prop", format: "fbx", dir: "props", file: "Building_1.fbx", targetHeight: 7 },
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
  { key: "forest_villa", kind: "prop", format: "glb", dir: "structures", file: "forest_villa.glb", targetHeight: 12 },
  { key: "wood_shop", kind: "prop", format: "glb", dir: "structures", file: "wood_shop.glb", targetHeight: 10 },
  { key: "pyramid", kind: "prop", format: "glb", dir: "structures", file: "pyramid.glb", targetHeight: 14 },
  { key: "survival_house", kind: "prop", format: "glb", dir: "structures", file: "survival_house.glb", targetHeight: 9 },
  { key: "taiga_house", kind: "prop", format: "glb", dir: "structures", file: "taiga_house.glb", targetHeight: 10 },
  { key: "houses", kind: "prop", format: "glb", dir: "structures", file: "houses.glb", targetHeight: 8 },
  { key: "australia_pack", kind: "prop", format: "glb", dir: "structures", file: "australia_pack.glb", targetHeight: 6 },
  { key: "water_taiga_village", kind: "prop", format: "glb", dir: "structures", file: "water_taiga_village.glb", targetHeight: 12 },
  { key: "block_assets", kind: "prop", format: "glb", dir: "structures", file: "block_assets.glb", targetHeight: 4 },
  // decorative weapon-rack display (merged spear pack, not a held weapon)
  { key: "spear_rack", kind: "prop", format: "glb", dir: "props", file: "spear_rack.glb", targetHeight: 2.2 },
  { key: "dungeon_potion", kind: "prop", format: "glb", dir: "props", file: "dungeon_potion.glb", targetHeight: 0.6 },
  // cosmetic decor — no wearable system yet, so these are editor-placeable decor
  { key: "pirate_hat", kind: "prop", format: "glb", dir: "cosmetics", file: "pirate_hat.glb", targetHeight: 0.6 },
  { key: "cape", kind: "prop", format: "glb", dir: "cosmetics", file: "cape.glb", targetHeight: 1.6 },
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

const templateCache = new Map<string, Promise<Template | null>>();
const textureCache = new Map<string, THREE.Texture>();

function loadPaletteTexture(dir: string, file: string): THREE.Texture {
  const url = `${ASSET_BASE}${dir}/${file}`;
  let tex = textureCache.get(url);
  if (!tex) {
    tex = new THREE.TextureLoader().load(url);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(url, tex);
  }
  return tex;
}

function pixelateTextures(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
      if (mat && mat.map) {
        mat.map.magFilter = THREE.NearestFilter;
        mat.map.minFilter = THREE.NearestFilter;
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
    }
  });
}

async function loadRaw(
  def: ModelDef,
): Promise<{ obj: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const dirUrl = `${ASSET_BASE}${def.dir}/`;
  if (def.format === "efjson") {
    const tex = def.paletteOverride ? loadPaletteTexture(def.dir, def.paletteOverride) : null;
    const { object, animations } = await loadEpicFight(`${dirUrl}${def.file}`, {
      clipName: def.key,
      texture: tex,
      animationUrls: (def.animationFiles ?? []).map((a) => ({
        name: a.name,
        url: `${dirUrl}${a.file}`,
      })),
    });
    return { obj: object, animations };
  }
  if (def.format === "glb" || def.format === "gltf") {
    const loader = new GLTFLoader();
    // Onboarded GLBs are meshopt-compressed (scripts/optimize_models.mjs); the
    // pure-JS MeshoptDecoder lets them load transparently. Uncompressed GLBs are
    // unaffected.
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.setPath(dirUrl);
    const gltf = await loader.loadAsync(def.file);
    return { obj: gltf.scene, animations: gltf.animations ?? [] };
  }
  if (def.format === "fbx") {
    const loader = new FBXLoader();
    loader.setPath(dirUrl);
    loader.setResourcePath(dirUrl);
    const obj = await loader.loadAsync(def.file);
    return { obj, animations: [] };
  }
  // OBJ + sibling MTL
  const mtlName = def.file.replace(/\.obj$/i, ".mtl");
  const mtlLoader = new MTLLoader();
  mtlLoader.setPath(dirUrl);
  let materials: MTLLoader.MaterialCreator | null = null;
  try {
    materials = await mtlLoader.loadAsync(mtlName);
    materials.preload();
  } catch {
    materials = null;
  }
  const objLoader = new OBJLoader();
  objLoader.setPath(dirUrl);
  if (materials) objLoader.setMaterials(materials);
  const obj = await objLoader.loadAsync(def.file);
  return { obj, animations: [] };
}

async function loadTemplate(def: ModelDef): Promise<Template | null> {
  try {
    const { obj, animations } = await loadRaw(def);

    if (def.paletteOverride) {
      const tex = loadPaletteTexture(def.dir, def.paletteOverride);
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mesh.material = mats.map((m) => {
          const nm = (m as THREE.MeshPhongMaterial)?.clone?.() ?? new THREE.MeshLambertMaterial();
          (nm as THREE.MeshPhongMaterial).map = tex;
          (nm as THREE.MeshPhongMaterial).color = new THREE.Color(0xffffff);
          nm.needsUpdate = true;
          return nm;
        });
      });
    }

    pixelateTextures(obj);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const h = size.y || 1;
    const scale = def.targetHeight / h;
    const center = new THREE.Vector3();
    box.getCenter(center);
    // offset (in scaled world units) that puts the base at y=0 and centres x/z
    const offset = new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale);

    return { raw: obj, scale, offset, animations };
  } catch {
    return null;
  }
}

export function getTemplate(def: ModelDef): Promise<Template | null> {
  if (!templateCache.has(def.key)) templateCache.set(def.key, loadTemplate(def));
  return templateCache.get(def.key)!;
}

/* ---------- INSTANTIATION ----------
   NOTE: the bundled FBX character meshes are static (no skeleton) and their
   bundled animation clips are skeleton-only (no mesh), so the two cannot be
   retargeted onto each other — those characters are placed as static posed
   meshes and any motion is driven by transforming the holder.
   GLB animals, by contrast, ARE skinned and ship their own clips, so their
   instances expose an AnimationMixer + named actions for real animation. */
export interface Instance {
  holder: THREE.Group;
  /** present only for animated (GLB) models */
  mixer?: THREE.AnimationMixer;
  /** clip name -> action (e.g. "Walk", "Idle", "Run") */
  actions?: Record<string, THREE.AnimationAction>;
}

export function instantiate(def: ModelDef, template: Template): Instance {
  const holder = new THREE.Group();
  // SkeletonUtils.clone safely deep-clones both skinned and plain meshes
  const model = cloneSkeleton(template.raw) as THREE.Object3D;
  model.scale.setScalar(template.scale);
  model.position.copy(template.offset);
  if (def.yaw) holder.rotation.y = def.yaw;
  holder.add(model);

  if (template.animations.length) {
    // Skinned meshes' bind-pose bounds make THREE's frustum cull wrongly hide
    // animated animals; we do our own distance culling, so disable it here.
    model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    });
    const mixer = new THREE.AnimationMixer(model);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of template.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    return { holder, mixer, actions };
  }
  return { holder };
}
