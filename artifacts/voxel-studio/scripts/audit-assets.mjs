// Full asset audit: verifies every ASSET_MANIFEST entry exists on disk, parses
// each GLB, and flags the failure modes that show up in-game as "broken"
// assets: missing files (magenta fallback boxes), black/near-black base
// colours (dark blobs in the envmap-less scene), metallic-without-texture
// materials, and extreme native sizes (mis-scale suspects).
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");

// Pull the manifest rows out of the TS file without a TS runtime: match the
// object literals (they are single-line entries).
const src = readFileSync(join(root, "src/assets/manifest.ts"), "utf8");
const manifestBlock = src.split("ASSET_MANIFEST")[1].split("];")[0];
const rows = [...manifestBlock.matchAll(/\{ id: "([^"]+)",.*?file: "([^"]+)".*?\}/g)].map((m) => ({
  id: m[1],
  file: m[2],
}));

function parseGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not GLB");
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
}

const problems = [];
let glbCount = 0;

for (const r of rows) {
  const p = join(pub, r.file);
  if (!existsSync(p)) {
    problems.push(`MISSING FILE  ${r.id}  →  ${r.file}`);
    continue;
  }
  if (!r.file.endsWith(".glb")) continue;
  glbCount++;
  let g;
  try {
    g = parseGlb(p);
  } catch (e) {
    problems.push(`UNPARSEABLE   ${r.id}  →  ${e.message}`);
    continue;
  }
  // Which materials are actually used by meshes?
  const used = new Set();
  for (const mesh of g.meshes ?? [])
    for (const prim of mesh.primitives ?? [])
      if (prim.material !== undefined) used.add(prim.material);

  const mats = g.materials ?? [];
  let dark = 0, metallic = 0, total = 0;
  for (const [i, m] of mats.entries()) {
    if (!used.has(i)) continue;
    total++;
    const pbr = m.pbrMetallicRoughness ?? {};
    const bc = pbr.baseColorFactor ?? [1, 1, 1, 1];
    const hasTex = pbr.baseColorTexture !== undefined;
    const lum = 0.2126 * bc[0] + 0.7152 * bc[1] + 0.0722 * bc[2];
    if (!hasTex && lum < 0.05) dark++;
    if ((pbr.metallicFactor ?? 1) >= 0.9 && !pbr.metallicRoughnessTexture && !hasTex && lum < 0.3)
      metallic++;
  }
  if (total > 0 && dark / total > 0.5)
    problems.push(`MOSTLY BLACK  ${r.id}  (${dark}/${total} used materials are near-black, no texture)`);
  else if (dark > 0)
    problems.push(`has-black     ${r.id}  (${dark}/${total} near-black untextured materials)`);
  if (metallic > 0)
    problems.push(`metal-dark    ${r.id}  (${metallic} untextured metallic dark materials)`);

  // Native size from POSITION accessors (raw min/max across all primitives).
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of g.meshes ?? [])
    for (const prim of mesh.primitives ?? []) {
      const acc = g.accessors?.[prim.attributes?.POSITION];
      if (!acc?.min || !acc?.max) continue;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], acc.min[k]);
        max[k] = Math.max(max[k], acc.max[k]);
      }
    }
  const h = max[1] - min[1];
  if (Number.isFinite(h) && (h < 0.01 || h > 10000))
    problems.push(`ODD SIZE      ${r.id}  native height=${h.toExponential(2)}`);
}

console.log(`Audited ${rows.length} manifest entries (${glbCount} GLBs) against ${pub}`);
console.log(problems.length ? `\n${problems.length} findings:` : "\nNo findings — all clean.");
for (const p of problems.sort()) console.log("  " + p);
