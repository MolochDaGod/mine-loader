/*
 * Asset onboarding + optimization pipeline (run from the repo ROOT):
 *   node artifacts/voxelcraft/scripts/optimize_models.mjs
 *
 * Takes raw GLBs from attached_assets/, runs gltf-transform best-practice
 * passes (dedup / prune / weld / animation resample / texture downscale->webp /
 * meshopt geometry compression) and writes clean, web-sized GLBs into
 * artifacts/voxelcraft/public/assets/<dir>/<file>.
 *
 * meshopt geometry needs the matching decoder at runtime — modelLibrary.ts wires
 * MeshoptDecoder into its GLTFLoader, so these compressed GLBs load transparently.
 *
 * To onboard more assets, add rows to MANIFEST and re-run. Idempotent: it just
 * overwrites the outputs.
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  prune,
  weld,
  resample,
  textureCompress,
  meshopt,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";

const SRC = "attached_assets";
const OUT = "artifacts/voxelcraft/public/assets";

// src = file in attached_assets/ ; out = path under public/assets/ ; tex = max texture edge px
const MANIFEST = [
  // ---- WEAPONS (held models; self-contained GLB) ----
  { src: "minecraft_3d_sword_1781565836122.glb", out: "weapons/mc_sword.glb", tex: 256 },
  { src: "minecraft_3d_scythe_1781565836127.glb", out: "weapons/mc_scythe.glb", tex: 256 },
  { src: "minecraft_3d_spear_1781565836128.glb", out: "weapons/mc_spear.glb", tex: 256 },
  { src: "minecraft_iron_spear_1781565923791.glb", out: "weapons/mc_iron_spear.glb", tex: 256 },
  { src: "minecraft_mace__sapixcraft_1781565923792.glb", out: "weapons/mc_mace.glb", tex: 256 },
  { src: "voxel_sawed_off_shotgun_1781096040571.glb", out: "weapons/sawed_shotgun.glb", tex: 256 },

  // ---- CRAFTING STATIONS / FUNCTIONAL PROPS ----
  { src: "minecraft__medieval_blast_furnace_1781565836126.glb", out: "stations/blast_furnace.glb", tex: 512 },
  { src: "minecraft__antique_loom_-_low_poly_1781565836125.glb", out: "stations/antique_loom.glb", tex: 512 },
  { src: "minecraft__dwarven_steampunk_minecart_1781565836126.glb", out: "stations/dwarven_minecart.glb", tex: 512 },
  { src: "minecraft_animated_texture_frame_camp_fire_1781565923787.glb", out: "stations/campfire.glb", tex: 256 },
  { src: "minecraft_torch_1781566004431.glb", out: "stations/torch.glb", tex: 256 },

  // ---- ANIMALS (wildlife + editor palette) ----
  { src: "buffalo_minecraft_1781565645125.glb", out: "animals/Buffalo.glb", tex: 256 },
  { src: "minecraft_axolotl_1781565836123.glb", out: "animals/Axolotl.glb", tex: 256 },
  { src: "minecraft-glow_squid_1781565836124.glb", out: "animals/GlowSquid.glb", tex: 256 },
  { src: "minecraft_saddled_pig_1781565923793.glb", out: "animals/SaddledPig.glb", tex: 256 },

  // ---- CREATURES (editor NPC palette; monsters + static villagers) ----
  { src: "minecraft_indominus_rex_1781565923790.glb", out: "creatures/IndominusRex.glb", tex: 512 },
  { src: "minecraft_animated_mutant_zombie_1781565923786.glb", out: "creatures/MutantZombie.glb", tex: 512 },
  { src: "minecraft_animated_mutant_drowned_1781565923786.glb", out: "creatures/MutantDrowned.glb", tex: 512 },
  { src: "minecraft_better_enderman_1781565836123.glb", out: "creatures/BetterEnderman.glb", tex: 256 },
  { src: "upgraded_iron_golem_1781096040569.glb", out: "creatures/UpgradedIronGolem.glb", tex: 256 },
  { src: "javion_kyor-gous_dragonkindraconid_free_1781095237848.glb", out: "creatures/JavionDragonkin.glb", tex: 512 },
  { src: "minecraft_-_villager_knight_1781565836127.glb", out: "creatures/VillagerKnight.glb", tex: 256 },
  { src: "minecraft_-_villager_archer_2.0_1781565836126.glb", out: "creatures/VillagerArcher.glb", tex: 256 },

  // ---- HERO STRUCTURES (editor-placeable landmark "maps"; heavy -> hard squeeze) ----
  { src: "minecraft_forest_villa_1781565585838.glb", out: "structures/forest_villa.glb", tex: 1024 },
  { src: "minecraft_wood_shop__mill_1781565836124.glb", out: "structures/wood_shop.glb", tex: 1024 },
  { src: "minecraft_pyramid_revamp_1781565923792.glb", out: "structures/pyramid.glb", tex: 1024 },
  { src: "minecraft_suvrival_house_1781565923785.glb", out: "structures/survival_house.glb", tex: 1024 },
  { src: "minecraft_taiga_house_1781565923786.glb", out: "structures/taiga_house.glb", tex: 1024 },
  { src: "minecraft_houses_1781565923790.glb", out: "structures/houses.glb", tex: 1024 },
  { src: "minecraft_australia_edition_models_1781565923788.glb", out: "structures/australia_pack.glb", tex: 512 },
  { src: "minecraft_water_taiga_village_1781566004432.glb", out: "structures/water_taiga_village.glb", tex: 1024 },
  { src: "minecraft_block_assets_1781566126012.glb", out: "structures/block_assets.glb", tex: 512 },

  // ---- 2nd-VERSION STATION + DECOR PROPS ----
  // animated-texture blast furnace = a second "version" of the medieval blast furnace
  { src: "minecraft_animated_texture_frame_blast_furnace_1781565923787.glb", out: "stations/blast_furnace_animated.glb", tex: 256 },
  // merged 42-spear sketchfab export -> decorative weapon-rack display (not a held weapon)
  { src: "minecraft_spear-pack_1781565923784.glb", out: "props/spear_rack.glb", tex: 256 },
  // small dungeon potion -> decorative prop
  { src: "minecraftdungeonspotion_1781566004431.glb", out: "props/dungeon_potion.glb", tex: 256 },

  // ---- COSMETIC DECOR (no wearable system yet -> editor-placeable decorative props) ----
  { src: "minecraft_pirate_hat_1781565923792.glb", out: "cosmetics/pirate_hat.glb", tex: 256 },
  { src: "minecraft_cape_1781565923788.glb", out: "cosmetics/cape.glb", tex: 256 },
  { src: "minecraft_hats_mini-pack_4_1781565923789.glb", out: "cosmetics/hats_pack_4.glb", tex: 256 },
  { src: "minecraft_hats_mini-pack_5_1781565923790.glb", out: "cosmetics/hats_pack_5.glb", tex: 256 },

  // ---- FUNCTIONAL + DECOR (chest replaces the in-world chest visual; TNT is the
  // bomb's held/thrown model; rail + merged block packs are editor decor) ----
  { src: "minecraft_chest_1783875332711.glb", out: "props/mc_chest.glb", tex: 256 },
  { src: "tnt_1783875344400.glb", out: "props/tnt.glb", tex: 256 },
  { src: "rail_minecraft_1783875335513.glb", out: "props/rail.glb", tex: 256 },
  { src: "minecraft_blocks_pack__low_poly_1783875329348.glb", out: "props/blocks_pack_ores.glb", tex: 512 },
  { src: "minecraft_blocks_collection_1783875338281.glb", out: "props/blocks_collection.glb", tex: 256 },
  { src: "minecraft-style_game-ready_blocks_pack_(1)_1783875349369.glb", out: "props/blocks_pack_2.glb", tex: 512 },
];

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.encoder": MeshoptEncoder,
    "meshopt.decoder": MeshoptDecoder,
  });

await MeshoptEncoder.ready;

const mb = (n) => (n / 1048576).toFixed(2);
let totalIn = 0;
let totalOut = 0;
const results = [];

for (const row of MANIFEST) {
  const srcPath = join(SRC, row.src);
  const outPath = join(OUT, row.out);
  if (!existsSync(srcPath)) {
    results.push(`MISSING  ${row.src}`);
    continue;
  }
  const inBytes = readFileSync(srcPath).length;
  try {
    const doc = await io.read(srcPath);
    await doc.transform(
      dedup(),
      prune(),
      weld({ tolerance: 0 }),
      resample(),
      textureCompress({
        encoder: sharp,
        targetFormat: "webp",
        resize: [row.tex, row.tex],
        quality: 90,
      }),
      meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    const glb = await io.writeBinary(doc);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, glb);
    totalIn += inBytes;
    totalOut += glb.length;
    const pct = ((1 - glb.length / inBytes) * 100).toFixed(0);
    results.push(
      `${mb(inBytes).padStart(7)}MB -> ${mb(glb.length).padStart(7)}MB  (-${pct}%)  ${row.out}`,
    );
  } catch (e) {
    results.push(`FAILED   ${row.out}: ${e?.message || e}`);
  }
}

console.log(results.join("\n"));
console.log(
  `\nTOTAL  ${mb(totalIn)}MB -> ${mb(totalOut)}MB  (-${((1 - totalOut / totalIn) * 100).toFixed(0)}%) across ${MANIFEST.length} models`,
);
