/*
 * TVS voxel-pack onboarding pipeline (run from the repo ROOT):
 *   node artifacts/voxelcraft/scripts/bake_tvs_packs.mjs [--report-only]
 *
 * Onboards the 7 "The Voxel Series" packs (Village, Knights, Farm, Palace,
 * Cathedral, Wizards, Rangers) from attached_assets/ zips into web-ready GLBs
 * under public/assets/tvs/:
 *   - characters: rigged FBXes share ONE 25-bone "Human" skeleton, and the
 *     packs' Human_*_Anim.fbx clips bind by bone name — each character is baked
 *     into a self-contained animated GLB with a role-curated clip set (root X/Z
 *     motion pinned so clips play in place; same contract as box_hero and the
 *     animal GLBs, so per-instance mixers come for free via modelLibrary).
 *   - animals: same bake with each species' clip set; clips are shared across
 *     species with identical skeletons (Horse/Cow/Bull 28-bone quadruped rig,
 *     Duck/Mallard, Chicken/Rooster) and filtered by a bind-compat check.
 *   - environment/props: static FBX -> GLB.
 * Every GLB then goes through the same gltf-transform pass as
 * optimize_models.mjs (dedup/prune/weld/resample/meshopt).
 *
 * Cross-pack duplicate FBX files (Bush/Tree/Chair/Table/Keg... ship in several
 * packs byte-identical) are hash-deduped: the first row wins, later rows are
 * skipped and reported as aliases.
 *
 * Idempotent: re-running overwrites outputs. Writes a per-model report
 * (.local/tvs_bake_report.json: bbox dims, clips, sizes) used to tune catalog
 * targetHeights and structure footprints.
 */
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import * as THREE from "three";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, resample, meshopt, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/* ---------- browser shims so FBXLoader/GLTFExporter run under Node ---------- */
globalThis.self = globalThis;
const fakeEl = () => ({
  style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {},
  appendChild() {}, getContext: () => null, set src(_v) {}, get src() { return ""; },
});
globalThis.document = { createElementNS: fakeEl, createElement: fakeEl };
globalThis.window = globalThis;
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((ab) => { this.result = ab; this.onloadend && this.onloadend(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((ab) => { this.result = "data:application/octet-stream;base64," + Buffer.from(ab).toString("base64"); this.onloadend && this.onloadend(); }); }
};

const REPORT_ONLY = process.argv.includes("--report-only");
const SRC_ZIPS = "attached_assets";
const WORK = "/tmp/tvs_packs";
const OUT_ROOT = "artifacts/voxelcraft/public/assets/tvs";

/* ---------- extraction (one copy of each pack; the zips ship duplicated) ---------- */
const PACKS = ["Voxel Village", "Voxel Knights", "Voxel Farm", "Voxel Palace", "Voxel Cathedral", "Voxel Wizards", "Voxel Rangers"];
fs.mkdirSync(WORK, { recursive: true });
for (const pack of PACKS) {
  if (fs.existsSync(path.join(WORK, pack))) continue;
  const stem = pack.replace(" ", "_");
  const zip = fs.readdirSync(SRC_ZIPS).find((f) => f.startsWith(stem + "_") && f.endsWith(".zip"));
  if (!zip) { console.error(`MISSING ZIP for ${pack}`); process.exit(1); }
  execFileSync("unzip", ["-oq", path.join(SRC_ZIPS, zip), "-d", WORK]);
  console.log(`extracted ${pack}`);
}

/* ---------- clip sources (one canonical file per clip name) ---------- */
const A = (pack, rel) => path.join(WORK, pack, "Animations", rel);
const HUMAN_CLIPS = {
  Idle:        A("Voxel Village", "Human_Idle_Anim.fbx"),
  Walk:        A("Voxel Village", "Human_Walk_Anim.fbx"),
  Jump:        A("Voxel Village", "Human_Jump_Anim.fbx"),
  Sit:         A("Voxel Village", "Human_Sitting_Anim.fbx"),
  Barter:      A("Voxel Village", "Human_Barter_Anim.fbx"),
  BarIdle:     A("Voxel Village", "Human_BarIdle_Anim.fbx"),
  Drunk:       A("Voxel Village", "Human_Drunk_Anim.fbx"),
  Dig:         A("Voxel Farm", "Human/Human_Dig_Anim.fbx"),
  Slash:       A("Voxel Knights", "Humans/Human_Slash_Anim.fbx"),
  Defend:      A("Voxel Knights", "Humans/Human_Defend_Anim.fbx"),
  Aim:         A("Voxel Knights", "Humans/Human_Aim_Anim.fbx"),
  Command:     A("Voxel Knights", "Humans/Human_Command_Anim.fbx"),
  Mounted:     A("Voxel Knights", "Humans/Human_Mounted_Anim.fbx"),
  BannerIdle:  A("Voxel Knights", "Humans/Human_BannerIdle_Anim.fbx"),
  Praying:     A("Voxel Cathedral", "Human_Praying_Anim.fbx"),
  Preach:      A("Voxel Cathedral", "Human_Preach_Anim.fbx"),
  StaffSpell:  A("Voxel Wizards", "Humans/Human_StaffSpell_Anim.fbx"),
  WandSpell:   A("Voxel Wizards", "Humans/Human_WandSpell_Anim.fbx"),
  MagicBlock:  A("Voxel Wizards", "Humans/Human_MagicBlock_Anim.fbx"),
  RidingBroom: A("Voxel Wizards", "Humans/Human_RidingBroom_Anim.fbx"),
};
/* Role clip sets — civilians get life clips, fighters get combat clips. */
const CIVILIAN = ["Idle", "Walk", "Jump", "Sit", "Barter"];
const PUB      = [...CIVILIAN, "BarIdle", "Drunk"];
const FARMER   = ["Idle", "Walk", "Jump", "Sit", "Dig"];
const SOLDIER  = ["Idle", "Walk", "Jump", "Sit", "Slash", "Defend", "Command", "Mounted"];
const ARCHER   = ["Idle", "Walk", "Jump", "Sit", "Aim", "Slash", "Defend"];
const ROYAL    = ["Idle", "Walk", "Jump", "Sit", "Command"];
const CLERGY   = ["Idle", "Walk", "Jump", "Sit", "Praying", "Preach"];
const CRUSADE  = ["Idle", "Walk", "Jump", "Sit", "Slash", "Defend", "Praying"];
const CASTER   = ["Idle", "Walk", "Jump", "Sit", "StaffSpell", "WandSpell", "MagicBlock", "RidingBroom"];

const ANIMAL_CLIPS = {
  Horse:   { Idle: A("Voxel Knights", "Animals/Horse_Idle_Anim.fbx"), Walk: A("Voxel Knights", "Animals/Horse_Walk_Anim.fbx"), Eat: A("Voxel Knights", "Animals/Horse_Eat_Anim.fbx"), Buck: A("Voxel Knights", "Animals/Horse_Buck_Anim.fbx") },
  Cow:     { Idle: A("Voxel Farm", "Animals/Cow_Idle_Anim.fbx"), Walk: A("Voxel Farm", "Animals/Cow_Walk_Anim.fbx") },
  Bull:    { Idle: A("Voxel Farm", "Animals/Bull_Idle_Anim.fbx"), Walk: A("Voxel Farm", "Animals/Cow_Walk_Anim.fbx") },
  Chicken: { Idle: A("Voxel Farm", "Animals/Chicken_Idle_Anim.fbx"), Walk: A("Voxel Farm", "Animals/Chicken_Walk_Anim.fbx"), Peck: A("Voxel Farm", "Animals/Chicken_Peck_Anim.fbx") },
  Duck:    { Idle: A("Voxel Farm", "Animals/Duck_Idle_Anim.fbx"), Walk: A("Voxel Farm", "Animals/Duck_Walk_Anim.fbx") },
  Sheep:   { Idle: A("Voxel Farm", "Animals/Sheep_Idle_Anim.fbx"), Walk: A("Voxel Farm", "Animals/Sheep_Walk_Anim.fbx") },
  Corgi:   { Idle: A("Voxel Palace", "Animals/Corgi_Idle_Anim.fbx"), Walk: A("Voxel Palace", "Animals/Corgi_Walk_Anim.fbx"), Sit: A("Voxel Palace", "Animals/Corgi_Sit_Anim.fbx") },
  Owl:     { Idle: A("Voxel Wizards", "Animals/Owl_Idle_Anim.fbx"), Fly: A("Voxel Wizards", "Animals/Owl_Fly_Anim.fbx") },
};

/* ---------- manifest ---------- */
// src builder: pack display name + FBX subfolder + bare model name
const F = (pack, sub, name) => path.join(WORK, pack, "FBX", sub, `TVS_${pack.replace(" ", "")}_${name}.fbx`);
const rows = [];
const char = (pack, name, key, clips) =>
  rows.push({ cat: "characters", src: F(pack, pack === "Voxel Rangers" ? "Character" : "Characters", name), key, clips: Object.fromEntries(clips.map((c) => [c, HUMAN_CLIPS[c]])) });
const animal = (pack, sub, name, key, clipSet) =>
  rows.push({ cat: "animals", src: F(pack, sub, name), key, clips: ANIMAL_CLIPS[clipSet] });
const env = (pack, name, key) => rows.push({ cat: "env", src: F(pack, "Environment", name), key });
const prop = (pack, name, key) => rows.push({ cat: "props", src: F(pack, "Props", name), key });
const weapon = (pack, name, key) => rows.push({ cat: "weapons", src: F(pack, "Props", name), key });

/* characters (38) */
char("Voxel Village", "Barmaid", "village_barmaid", PUB);
char("Voxel Village", "Butcher", "village_butcher", CIVILIAN);
char("Voxel Village", "Chef", "village_chef", CIVILIAN);
char("Voxel Village", "Jeweller", "village_jeweller", CIVILIAN);
char("Voxel Village", "MarketWoman", "village_market_woman", CIVILIAN);
char("Voxel Village", "OldMan", "village_old_man", CIVILIAN);
char("Voxel Village", "OldWoman", "village_old_woman", CIVILIAN);
char("Voxel Village", "PubLandlord", "village_pub_landlord", PUB);
char("Voxel Village", "YoungMan", "village_young_man", CIVILIAN);
char("Voxel Village", "YoungWoman", "village_young_woman", CIVILIAN);
char("Voxel Farm", "Farmer", "farm_farmer", FARMER);
char("Voxel Farm", "FarmersDaughter", "farm_daughter", FARMER);
char("Voxel Farm", "FarmHand", "farm_hand", FARMER);
char("Voxel Knights", "Archer", "knight_archer", ARCHER);
char("Voxel Knights", "Captain", "knight_captain", SOLDIER);
char("Voxel Knights", "Champion", "knight_champion", SOLDIER);
char("Voxel Knights", "Commander", "knight_commander", [...SOLDIER, "BannerIdle"]);
char("Voxel Knights", "Knight", "knight", SOLDIER);
char("Voxel Knights", "KnightHelmDown", "knight_helm_down", SOLDIER);
char("Voxel Palace", "Guard", "palace_guard", SOLDIER);
char("Voxel Palace", "King", "king", ROYAL);
char("Voxel Palace", "Prince", "prince", ROYAL);
char("Voxel Palace", "Princess", "princess", ROYAL);
char("Voxel Palace", "Queen", "queen", ROYAL);
char("Voxel Cathedral", "Crusader", "crusader", CRUSADE);
char("Voxel Cathedral", "Monk", "monk", CLERGY);
char("Voxel Cathedral", "Nun", "nun", CLERGY);
char("Voxel Cathedral", "Priest", "priest", CLERGY);
char("Voxel Wizards", "MasterWitch", "master_witch", CASTER);
char("Voxel Wizards", "MasterWizard", "master_wizard", CASTER);
char("Voxel Wizards", "Warlock", "warlock", CASTER);
char("Voxel Wizards", "Witch", "witch", CASTER);
char("Voxel Wizards", "Wizard", "wizard", CASTER);
char("Voxel Rangers", "Captain", "ranger_captain", ARCHER);
char("Voxel Rangers", "Hooded", "ranger_hooded", ARCHER);
char("Voxel Rangers", "HoodedWithStubble", "ranger_hooded_stubble", ARCHER);
char("Voxel Rangers", "LongHair", "ranger_longhair", ARCHER);
char("Voxel Rangers", "LongHairAndBeard", "ranger_longhair_beard", ARCHER);

/* animals — only species the game doesn't already have (existing: pig, sheep,
   horse, chicken, owl, ... stay); Goat tries the Sheep clips via bind filter. */
animal("Voxel Knights", "Animal", "Horse", "war_horse", "Horse");
animal("Voxel Farm", "Animals", "Cow", "cow", "Cow");
animal("Voxel Farm", "Animals", "Bull", "bull", "Bull");
animal("Voxel Farm", "Animals", "Goat", "goat", "Sheep");
animal("Voxel Farm", "Animals", "Duck", "duck", "Duck");
animal("Voxel Farm", "Animals", "Mallard", "mallard", "Duck");
animal("Voxel Farm", "Animals", "Rooster", "rooster", "Chicken");
animal("Voxel Palace", "Animals", "Corgi", "corgi", "Corgi");
animal("Voxel Wizards", "Animals", "Owl", "wizard_owl", "Owl");

/* environment — cross-pack duplicates hash-dedupe to the first row */
env("Voxel Village", "Barrel", "village_barrel");
env("Voxel Village", "Bush", "tvs_bush");
env("Voxel Village", "Chair", "tvs_chair");
env("Voxel Village", "Crate", "village_crate");
env("Voxel Village", "Fence", "tvs_fence");
env("Voxel Village", "FencePost", "tvs_fence_post");
env("Voxel Village", "House", "village_house");
env("Voxel Village", "Inn", "village_inn");
env("Voxel Village", "Lamppost", "village_lamppost");
env("Voxel Village", "MarketBox", "village_market_box");
env("Voxel Village", "Shop", "village_shop");
env("Voxel Village", "Stall", "village_stall");
env("Voxel Village", "Table", "tvs_table");
env("Voxel Village", "Tree", "tvs_tree");
env("Voxel Village", "TripleLamppost", "village_triple_lamppost");
env("Voxel Knights", "Banner", "knights_banner");
env("Voxel Knights", "Bridge", "knights_bridge");
env("Voxel Knights", "Bush", "dup_k_bush");
env("Voxel Knights", "Chair", "knights_chair");
env("Voxel Knights", "Chest", "knights_chest");
env("Voxel Knights", "Gate", "castle_gate");
env("Voxel Knights", "Keep", "castle_keep");
env("Voxel Knights", "Keg", "tvs_keg");
env("Voxel Knights", "Statue", "knights_statue");
env("Voxel Knights", "Stool", "tvs_stool");
env("Voxel Knights", "Table", "knights_table");
env("Voxel Knights", "Tower", "castle_tower");
env("Voxel Knights", "TowerWithDoor", "castle_tower_door");
env("Voxel Knights", "Tree", "dup_k_tree");
env("Voxel Knights", "Wall", "castle_wall");
env("Voxel Knights", "WallWithStairs", "castle_wall_stairs");
env("Voxel Farm", "AppleTree", "apple_tree");
env("Voxel Farm", "Barn", "farm_barn");
env("Voxel Farm", "BlackberryBush", "blackberry_bush");
env("Voxel Farm", "BlueberryBush", "blueberry_bush");
env("Voxel Farm", "EmptyTrough", "trough_empty");
env("Voxel Farm", "FarmHouse", "farm_house");
env("Voxel Farm", "Fence", "farm_fence");
env("Voxel Farm", "FencePost", "farm_fence_post");
env("Voxel Farm", "FoodTrough", "trough_food");
env("Voxel Farm", "HayBale", "hay_bale");
env("Voxel Farm", "LemonTree", "lemon_tree");
env("Voxel Farm", "MedPlant", "med_plant");
env("Voxel Farm", "OrangeTree", "orange_tree");
env("Voxel Farm", "Potato", "crop_potato");
env("Voxel Farm", "Pumpkin", "crop_pumpkin");
env("Voxel Farm", "Soil", "crop_soil");
env("Voxel Farm", "StrawberryBush", "strawberry_bush");
env("Voxel Farm", "Tomato", "crop_tomato");
env("Voxel Farm", "Tree", "tvs_tree2");
env("Voxel Farm", "WaterTrough", "trough_water");
env("Voxel Farm", "Wheat", "crop_wheat");
env("Voxel Farm", "Windmill", "farm_windmill");
env("Voxel Farm", "YoungPlant", "crop_young");
env("Voxel Palace", "Bush", "dup_p_bush");
env("Voxel Palace", "Carriage", "palace_carriage");
env("Voxel Palace", "Fence", "palace_fence");
env("Voxel Palace", "FencePost", "palace_fence_post");
env("Voxel Palace", "Fountain", "palace_fountain");
env("Voxel Palace", "Palace", "palace");
env("Voxel Palace", "PottedBush", "potted_bush");
env("Voxel Palace", "PottedTree", "potted_tree");
env("Voxel Palace", "Tree", "dup_p_tree");
env("Voxel Cathedral", "Bush", "tvs_bush2");
env("Voxel Cathedral", "Cathedral", "cathedral");
env("Voxel Cathedral", "CrossGrave", "grave_cross");
env("Voxel Cathedral", "Grave", "grave_stone");
env("Voxel Cathedral", "Statue", "cathedral_statue");
env("Voxel Cathedral", "Tree", "dup_c_tree");
env("Voxel Wizards", "Bush", "wizard_bush");
env("Voxel Wizards", "Stone", "magic_stone");
env("Voxel Wizards", "SwordInStone", "sword_in_stone");
env("Voxel Wizards", "Tower", "wizard_tower");
env("Voxel Wizards", "Tree", "wizard_tree");
env("Voxel Rangers", "Banner", "ranger_banner");
env("Voxel Rangers", "Bush", "dup_r_bush");
env("Voxel Rangers", "Campfire_Frame1", "ranger_campfire");
env("Voxel Rangers", "Campfire_Tree", "ranger_camp_tree");
env("Voxel Rangers", "Chair", "ranger_chair");
env("Voxel Rangers", "Table", "ranger_table");
env("Voxel Rangers", "Tent", "ranger_tent");
env("Voxel Rangers", "Tower", "ranger_tower");
env("Voxel Rangers", "TowerWithDoor", "ranger_tower_door");
env("Voxel Rangers", "Wall", "ranger_wall");
env("Voxel Rangers", "WallWithLadder", "castle_wall_ladder");

/* deco / food / valuable props */
for (const [name, key] of [
  ["Apple", "food_apple"], ["Beer", "food_beer"], ["BeerGlass", "food_beer_glass"],
  ["BlueGem", "gem_blue"], ["BreadBun", "food_bread_bun"], ["BreadLoaf", "food_bread_loaf"],
  ["ChickenLeg", "food_chicken_leg"], ["Coin", "loot_coin"], ["CoinPurse", "loot_coin_purse"],
  ["GoldBar", "loot_gold_bar"], ["Grapes", "food_grapes"], ["GreenGem", "gem_green"],
  ["Pie", "food_pie"], ["PorkChop", "food_pork_chop"], ["RedGem", "gem_red"],
  ["Sausage", "food_sausage"], ["SausageLinks", "food_sausage_links"], ["Tomatoes", "food_tomatoes"],
]) prop("Voxel Village", name, key);
prop("Voxel Wizards", "BluePotion", "potion_blue");
prop("Voxel Wizards", "GreenPotion", "potion_green");
prop("Voxel Wizards", "RedPotion", "potion_red");
prop("Voxel Wizards", "YellowPotion", "potion_yellow");
prop("Voxel Cathedral", "Grail", "grail");
prop("Voxel Cathedral", "Tome", "tome");
prop("Voxel Knights", "Arrow", "knights_arrow");
prop("Voxel Rangers", "Arrow", "ranger_arrow");

/* held weapons/tools */
weapon("Voxel Village", "ButcherKnife", "butcher_knife");
weapon("Voxel Knights", "Axe", "knights_axe");
weapon("Voxel Knights", "Bow", "knights_bow");
weapon("Voxel Knights", "CaptainSword", "captain_sword");
weapon("Voxel Knights", "ChampionSword", "champion_sword");
weapon("Voxel Knights", "CommanderSword", "commander_sword");
weapon("Voxel Knights", "Hammer", "knights_hammer");
weapon("Voxel Knights", "Lance", "knights_lance");
weapon("Voxel Knights", "Mace", "knights_mace");
weapon("Voxel Knights", "Scimitar", "knights_scimitar");
weapon("Voxel Knights", "Shield", "knights_shield");
weapon("Voxel Knights", "Spear", "knights_spear");
weapon("Voxel Rangers", "Axe", "ranger_axe");
weapon("Voxel Rangers", "Bow", "ranger_bow");
weapon("Voxel Rangers", "Dagger", "ranger_dagger");
weapon("Voxel Rangers", "Hammer", "ranger_hammer");
weapon("Voxel Rangers", "Mace", "ranger_mace");
weapon("Voxel Rangers", "Scimitar", "ranger_scimitar");
weapon("Voxel Rangers", "Shield", "ranger_shield");
weapon("Voxel Rangers", "Spear", "ranger_spear");
weapon("Voxel Rangers", "Sword", "ranger_sword");
weapon("Voxel Palace", "Sceptre", "royal_sceptre");
weapon("Voxel Palace", "Shield", "palace_shield");
weapon("Voxel Palace", "Spear", "dup_pa_spear");
weapon("Voxel Palace", "Sword", "palace_sword");
weapon("Voxel Cathedral", "Shield", "crusader_shield");
weapon("Voxel Cathedral", "Spear", "cathedral_spear");
weapon("Voxel Cathedral", "Staff", "cleric_staff");
weapon("Voxel Cathedral", "Sword", "crusader_sword");
weapon("Voxel Wizards", "Broom", "witch_broom");
weapon("Voxel Wizards", "Staff", "wizard_staff");
weapon("Voxel Wizards", "Sword", "wizard_sword");
weapon("Voxel Wizards", "Wand", "wizard_wand");
weapon("Voxel Farm", "PitchFork", "pitchfork");
weapon("Voxel Farm", "Scythe", "farm_scythe");
weapon("Voxel Farm", "Spade", "farm_spade");

/* ---------- helpers ---------- */
const loader = new FBXLoader();
const loadFbx = (f) => { const b = fs.readFileSync(f); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };
const md5 = (f) => createHash("md5").update(fs.readFileSync(f)).digest("hex");

/* Each model ships a per-model PNG under <pack>/Textures/**. Names mostly
 * match `TVS_<Pack>_<Model>_Texture.png` but not always (Jeweller ->
 * JewellerySalesman, Campfire_Frame1 -> Campfire), so match by prefix both ways. */
const texIndex = new Map(); // pack -> [{stem, file}]
function findTexture(src) {
  const packDir = src.split("/FBX/")[0];
  const model = path.basename(src, ".fbx"); // TVS_VoxelVillage_Barmaid
  if (!texIndex.has(packDir)) {
    const list = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/_Texture\.png$/i.test(e.name)) list.push({ stem: e.name.replace(/_Texture\.png$/i, ""), file: p }); } };
    const tdir = path.join(packDir, "Textures");
    if (fs.existsSync(tdir)) walk(tdir);
    texIndex.set(packDir, list);
  }
  const list = texIndex.get(packDir);
  const aliased = TEX_ALIASES[model];
  const want = (aliased ?? model).toLowerCase();
  const exact = list.find((t) => t.stem.toLowerCase() === want);
  if (exact) return exact.file;
  const fuzzy = list.find((t) => t.stem.toLowerCase().startsWith(want) || want.startsWith(t.stem.toLowerCase()));
  return fuzzy ? fuzzy.file : null;
}

/* Verified against the texture refs embedded in each FBX (strings <file>.fbx). */
const TEX_ALIASES = {
  TVS_VoxelRangers_Hooded: "TVS_VoxelRangers_Ranger1",
  TVS_VoxelRangers_HoodedWithStubble: "TVS_VoxelRangers_Ranger2",
  TVS_VoxelRangers_LongHair: "TVS_VoxelRangers_Ranger4",
  TVS_VoxelRangers_LongHairAndBeard: "TVS_VoxelRangers_Ranger3",
  TVS_VoxelVillage_BlueGem: "TVS_VoxelVillage_GemBlue",
  TVS_VoxelVillage_GreenGem: "TVS_VoxelVillage_GemGreen",
  TVS_VoxelVillage_RedGem: "TVS_VoxelVillage_GemRed",
  TVS_VoxelVillage_Lamppost: "TVS_VoxelVillage_SingleLamppost",
  // Pack ships no House texture (MTL points at a missing PNG); Inn palette is the
  // closest same-pack building palette. Flagged as approximate.
  TVS_VoxelVillage_House: "TVS_VoxelVillage_Inn",
};

/** GLTFExporter can't serialize FBX textures headlessly (no canvas), so drop
 *  them pre-export; the PNG is re-attached in the gltf-transform pass. */
function stripTextures(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const k of ["map", "normalMap", "specularMap", "emissiveMap", "bumpMap", "aoMap"]) if (m[k]) m[k] = null;
      if (m.color) m.color.setRGB(1, 1, 1);
      m.needsUpdate = true;
    }
  });
}

const clipCache = new Map();
function loadClip(file) {
  if (!clipCache.has(file)) {
    const g = loadFbx(file);
    clipCache.set(file, (g.animations || [])[0] ?? null);
  }
  return clipCache.get(file);
}

function boneSet(root) {
  const s = new Set();
  root.traverse((o) => { if (o.isBone) s.add(o.name); });
  return s;
}

/** Bind a source clip onto a target skeleton: strip tracks whose bone doesn't
 *  exist on the target; reject the clip entirely if <50% of tracks bind.
 *  Pins root-bone X/Z position so clips play in place. */
function bindClip(clip, bones, rootBone, name) {
  const kept = clip.tracks.filter((t) => bones.has(t.name.split(".")[0]));
  if (kept.length < clip.tracks.length * 0.5) return null;
  const out = new THREE.AnimationClip(name, clip.duration, kept.map((t) => t.clone()));
  if (rootBone) {
    const t = out.tracks.find((tr) => tr.name === rootBone + ".position");
    if (t) { const x0 = t.values[0], z0 = t.values[2]; for (let i = 0; i < t.values.length; i += 3) { t.values[i] = x0; t.values[i + 2] = z0; } }
  }
  return out;
}

function exportGlb(root, clips) {
  return new Promise((resolve, reject) => {
    new GLTFExporter().parse(root, (r) => resolve(Buffer.from(r)), reject, { binary: true, animations: clips });
  });
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
await MeshoptEncoder.ready;
async function compress(buf, animated, texPath) {
  const doc = await io.readBinary(new Uint8Array(buf));
  if (texPath) {
    const tex = doc.createTexture(path.basename(texPath))
      .setImage(fs.readFileSync(texPath))
      .setMimeType("image/png");
    for (const mat of doc.getRoot().listMaterials()) {
      mat.setBaseColorTexture(tex);
      mat.setBaseColorFactor([1, 1, 1, 1]);
      const info = mat.getBaseColorTextureInfo();
      if (info) { info.setMagFilter(9728); info.setMinFilter(9728); } // NEAREST: crisp voxel texels
    }
  }
  const passes = [dedup(), prune()];
  if (!animated) passes.push(weld());
  if (animated) passes.push(resample());
  passes.push(textureCompress({ encoder: sharp, targetFormat: "webp", resize: [512, 512] }));
  passes.push(meshopt({ encoder: MeshoptEncoder }));
  await doc.transform(...passes);
  return Buffer.from(await io.writeBinary(doc));
}

/* ---------- bake ---------- */
const report = [];
const seenHash = new Map(); // fbx md5 -> canonical key
let done = 0;
for (const row of rows) {
  if (!fs.existsSync(row.src)) { console.error(`MISSING SRC ${row.src}`); continue; }
  const hash = md5(row.src);
  if (seenHash.has(hash)) {
    report.push({ key: row.key, alias_of: seenHash.get(hash) });
    continue;
  }
  seenHash.set(hash, row.key);

  const root = loadFbx(row.src);
  const bones = boneSet(root);
  let rootBone = null;
  root.traverse((o) => { if (o.isBone && (!o.parent || !o.parent.isBone) && !rootBone) rootBone = o.name; });

  const clips = [];
  for (const [name, file] of Object.entries(row.clips ?? {})) {
    const srcClip = loadClip(file);
    if (!srcClip) { console.error(`  NO CLIP in ${file}`); continue; }
    const bound = bindClip(srcClip, bones, rootBone, name);
    if (bound) clips.push(bound);
    else console.error(`  SKIP clip ${name} for ${row.key} (rig mismatch)`);
  }

  const bbox = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(); bbox.getSize(size);

  const texPath = findTexture(row.src);
  if (!texPath) console.error(`  NO TEXTURE for ${row.key} (${path.basename(row.src)})`);
  const outPath = path.join(OUT_ROOT, row.cat, `${row.key}.glb`);
  let outBytes = 0;
  if (!REPORT_ONLY) {
    stripTextures(root);
    const raw = await exportGlb(root, clips);
    const optimized = await compress(raw, clips.length > 0, texPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, optimized);
    outBytes = optimized.length;
  }
  report.push({
    key: row.key, cat: row.cat, out: `tvs/${row.cat}/${row.key}.glb`,
    dims: { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) },
    clips: clips.map((c) => c.name), tex: texPath ? path.basename(texPath) : null, bytes: outBytes,
  });
  done++;
  if (done % 20 === 0) console.log(`  ...${done} baked`);
}

fs.mkdirSync(".local", { recursive: true });
fs.writeFileSync(".local/tvs_bake_report.json", JSON.stringify(report, null, 2));
const aliases = report.filter((r) => r.alias_of);
console.log(`\nBaked ${done} models, ${aliases.length} cross-pack duplicates deduped:`);
for (const a of aliases) console.log(`  ${a.key} -> ${a.alias_of}`);
console.log(`report: .local/tvs_bake_report.json`);
