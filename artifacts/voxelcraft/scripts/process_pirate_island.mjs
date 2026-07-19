/**
 * Strip pack trees + camp + pack rocks from the low-poly pirates village demo GLB.
 * Keeps Island / Water / Landscape / buildings / village props.
 * Beach trees + rock-chunk harvestables are authored in mapTemplates (palm, rock4).
 *
 * Usage:
 *   node scripts/process_pirate_island.mjs [source.glb]
 * Default source: Documents free_demo_of_low_poly_pirates_village_life_pack.glb
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup } from "@gltf-transform/functions";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const DEFAULT_SRC = path.join(
  process.env.USERPROFILE || process.env.HOME || "",
  "Documents",
  "free_demo_of_low_poly_pirates_village_life_pack.glb",
);

/** Top-level groups / nodes to remove entirely (pack nature + camp ground). */
const REMOVE_ROOTS = new Set([
  "Trees",
  "Palms",
  "Trees_2",
  "Mangroves",
  "CookingPlace",
  "Fire",
  "Trunk",
  // Rocks become rock_chunk harvestables (rock4) in the map template
  "Rocks",
  "Big_Rocks",
]);

const src = process.argv[2] || DEFAULT_SRC;
const outDir = path.join(ROOT, "public", "assets", "islands");
const out = path.join(outDir, "pirate_test_island.glb");

if (!fs.existsSync(src)) {
  console.error("Source GLB not found:", src);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

function collectSubtree(n, outList = []) {
  outList.push(n);
  for (const c of n.listChildren()) collectSubtree(c, outList);
  return outList;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
const scene = root.listScenes()[0];

let removed = 0;
for (const n of [...root.listNodes()]) {
  const name = n.getName() || "";
  if (!REMOVE_ROOTS.has(name)) continue;
  const parent = n.getParentNode();
  if (parent) parent.removeChild(n);
  else if (scene) scene.removeChild(n);
  for (const node of collectSubtree(n)) {
    if (node.getMesh()) node.setMesh(null);
    node.dispose();
    removed++;
  }
}

await doc.transform(prune(), dedup());
await io.write(out, doc);

const st = fs.statSync(out);
console.log(
  JSON.stringify(
    {
      source: src,
      out,
      bytes: st.size,
      removedNodes: removed,
      remainingNodes: root.listNodes().length,
      stripped: [...REMOVE_ROOTS],
    },
    null,
    2,
  ),
);
