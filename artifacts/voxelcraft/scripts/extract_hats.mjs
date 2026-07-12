/**
 * Offline hat extractor — splits individual wearable hats out of the two
 * Sketchfab "minecraft hats mini-pack" GLBs (already onboarded as
 * public/assets/cosmetics/hats_pack_4.glb / hats_pack_5.glb) into standalone
 * meshopt GLBs so each can be a cosmetic item on the avatar rig.
 *
 * The packs lay every hat out in a display grid under named group nodes
 * (e.g. "Crown_42", "miner_36"). For each wanted hat we load the pack,
 * remove every other subtree under GLTF_SceneRootNode, prune the now-unused
 * meshes/materials/textures, and re-compress. The engine's instantiate()
 * bbox-normalizes each model, so the grid placement baked into the group
 * transform is irrelevant.
 *
 * Deterministic + idempotent: re-running overwrites the same outputs.
 *   node artifacts/voxelcraft/scripts/extract_hats.mjs
 * After running: node lib/asset-catalog/scripts/build_asset_sizes.mjs
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, meshopt } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const COSMETICS = join(HERE, "..", "public", "assets", "cosmetics");

/** pack file -> [group-name prefix, output file] */
const EXTRACT = [
  { pack: "hats_pack_4.glb", group: "Crown_", out: "crown.glb" },
  { pack: "hats_pack_4.glb", group: "XMasHat_", out: "santa_hat.glb" },
  { pack: "hats_pack_4.glb", group: "StrawHat_", out: "straw_hat.glb" },
  { pack: "hats_pack_4.glb", group: "CheefHat_", out: "chef_hat.glb" },
  { pack: "hats_pack_5.glb", group: "miner_", out: "miner_helmet.glb" },
  { pack: "hats_pack_5.glb", group: "cone_", out: "traffic_cone.glb" },
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
  "meshopt.decoder": MeshoptDecoder,
});
await MeshoptEncoder.ready;

const kb = (n) => (n / 1024).toFixed(0);

for (const row of EXTRACT) {
  const doc = await io.read(join(COSMETICS, row.pack));
  const root = doc.getRoot();
  // Find the wanted group and drop every sibling subtree under the same
  // parent (GLTF_SceneRootNode) so prune() can strip everything else.
  let target = null;
  for (const n of root.listNodes()) {
    if (n.getName().startsWith(row.group)) {
      target = n;
      break;
    }
  }
  if (!target) {
    console.error(`MISSING  group ${row.group} in ${row.pack}`);
    continue;
  }
  const parent = target.getParentNode();
  if (!parent) {
    console.error(`SKIP     ${row.group}: no parent node`);
    continue;
  }
  for (const sib of parent.listChildren()) {
    if (sib !== target) sib.dispose();
  }
  await doc.transform(
    prune(),
    dedup(),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  const glb = await io.writeBinary(doc);
  writeFileSync(join(COSMETICS, row.out), glb);
  console.log(`${kb(glb.length).padStart(6)}KB  ${row.out}  (from ${row.pack} ${target.getName()})`);
}
