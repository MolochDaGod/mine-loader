/**
 * Island fleet asset bake:
 *  1) Extract standalone home_raft.glb + dock_boat.glb from pirates village pack
 *  2) Optimize upgradedraft.glb → public/assets/islands/upgraded_raft.glb
 *  3) Copy/prune tropical island pack → tropical_practice_island.glb
 *  4) (optional) re-run pirate shell strip if process_pirate_island.mjs present
 *
 * Usage: node scripts/process_island_fleet.mjs
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, quantize } from "@gltf-transform/functions";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DOCS = path.join(
  process.env.USERPROFILE || process.env.HOME || "",
  "Documents",
);
const OUT = path.join(ROOT, "public", "assets", "islands");
fs.mkdirSync(OUT, { recursive: true });

const PIRATE = path.join(DOCS, "free_demo_of_low_poly_pirates_village_life_pack.glb");
const UPGRADED = path.join(DOCS, "upgradedraft.glb");
const TROPICAL = path.join(
  DOCS,
  "low_poly_tropical_island_pack__free_download.glb",
);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function collectSubtree(n, out = []) {
  out.push(n);
  for (const c of n.listChildren()) collectSubtree(c, out);
  return out;
}

function ancestors(n) {
  const list = [];
  let p = n.getParentNode();
  while (p) {
    list.push(p);
    p = p.getParentNode();
  }
  return list;
}

/**
 * Isolate a named node (+ subtree) into a new GLB, baking world transform
 * onto the root so it sits near origin.
 */
async function isolateNamed(srcPath, nodeName, outPath) {
  const doc = await io.read(srcPath);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const target = root.listNodes().find((n) => n.getName() === nodeName);
  if (!target) throw new Error(`Node not found: ${nodeName} in ${srcPath}`);

  // Bake world matrix into local TRS on target
  const wm = target.getWorldMatrix();
  // Decompose roughly: set parent to null under scene, keep matrix
  const parent = target.getParentNode();
  if (parent) parent.removeChild(target);
  if (scene) {
    // ensure target is scene root child
    try {
      scene.addChild(target);
    } catch {
      /* already attached */
    }
  }
  // Apply world matrix as local matrix (glTF-transform setMatrix)
  target.setMatrix(wm);

  const keep = new Set(collectSubtree(target));
  // keep scene graph scaffolding only as needed
  for (const n of [...root.listNodes()]) {
    if (keep.has(n)) continue;
    const p = n.getParentNode();
    if (p) p.removeChild(n);
    else if (scene && n !== target) {
      try {
        scene.removeChild(n);
      } catch {
        /* */
      }
    }
    if (n.getMesh()) n.setMesh(null);
    try {
      n.dispose();
    } catch {
      /* */
    }
  }

  await doc.transform(prune(), dedup());
  await io.write(outPath, doc);
  const st = fs.statSync(outPath);
  console.log(`extract ${nodeName} → ${outPath} (${st.size} bytes)`);
}

async function copyOptimize(src, dest, label) {
  if (!fs.existsSync(src)) {
    console.warn(`skip ${label}: missing ${src}`);
    return;
  }
  const doc = await io.read(src);
  try {
    await doc.transform(prune(), dedup(), quantize());
  } catch (e) {
    console.warn(`optimize soft-fail ${label}:`, e.message);
    await doc.transform(prune(), dedup());
  }
  await io.write(dest, doc);
  const st = fs.statSync(dest);
  console.log(`${label} → ${dest} (${st.size} bytes)`);
}

async function copyTropical(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn("skip tropical: missing", src);
    return;
  }
  // Keep full pack as practice island visual (no strip — trees stay for sail target
  // silhouette; harvestables are authored separately on the voxel meadow).
  const doc = await io.read(src);
  await doc.transform(prune(), dedup());
  await io.write(dest, doc);
  console.log(`tropical → ${dest} (${fs.statSync(dest).size} bytes)`);
}

// --- run ---
if (fs.existsSync(PIRATE)) {
  await isolateNamed(PIRATE, "Raft", path.join(OUT, "home_raft.glb"));
  await isolateNamed(PIRATE, "Boat", path.join(OUT, "dock_boat.glb"));
} else {
  console.warn("pirate pack missing:", PIRATE);
}

await copyOptimize(UPGRADED, path.join(OUT, "upgraded_raft.glb"), "upgraded_raft");
await copyTropical(TROPICAL, path.join(OUT, "tropical_practice_island.glb"));

// Ensure pirate shell exists (trees already stripped by process_pirate_island)
const pirateShell = path.join(OUT, "pirate_test_island.glb");
if (!fs.existsSync(pirateShell) && fs.existsSync(PIRATE)) {
  console.log("pirate shell missing — run process_pirate_island.mjs first");
}

console.log("island fleet bake done →", OUT);
