import { readFileSync, readdirSync, writeFileSync } from "fs";
import { join, relative } from "path";

const root = process.cwd();

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (["node_modules", "dist", ".git", ".local", "attached_assets"].includes(e.name))
      continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(ts|tsx|js|mjs)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

function load(p) {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

const files = [
  ...walk(join(root, "artifacts/voxelcraft/src")),
  ...walk(join(root, "artifacts/api-server/src")),
  ...walk(join(root, "lib")),
].filter((f) => !f.includes(`${join("lib", "asset-catalog", "dist")}`));

let allCode = "";
const fileTexts = new Map();
for (const f of files) {
  const t = load(f);
  fileTexts.set(f, t);
  allCode += t + "\n";
}

function identCount(corpus, name) {
  const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
  return (corpus.match(re) || []).length;
}

function strCount(corpus, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`['"\`]${escaped}['"\`]`, "g");
  return (corpus.match(re) || []).length;
}

const mt = load(join(root, "artifacts/voxelcraft/src/lib/mapTemplates.ts"));
const island = load(join(root, "artifacts/voxelcraft/src/lib/islandSeeds.ts"));
const cat = load(join(root, "lib/asset-catalog/src/modelCatalog.ts"));

// ── Map templates: extract from export arrays ────────────────────
function extractTemplateBlock(src, exportName) {
  const start = src.indexOf(`export const ${exportName}`);
  if (start < 0) return "";
  // naive bracket match from first [
  const from = src.indexOf("[", start);
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    if (src[i] === "[") depth++;
    else if (src[i] === "]") {
      depth--;
      if (depth === 0) return src.slice(from, i + 1);
    }
  }
  return src.slice(from, from + 8000);
}

function idsInBlock(block) {
  return [...block.matchAll(/id:\s*["']([^"']+)["']/g)].map((m) => m[1]);
}

const mapBlock = extractTemplateBlock(mt, "MAP_TEMPLATES");
const dungeonBlock = extractTemplateBlock(mt, "DUNGEON_TEMPLATES");
const islandSeedBlock = extractTemplateBlock(mt, "ISLAND_SEED_TEMPLATES");
const dragonBlock = extractTemplateBlock(mt, "DRAGON_ISLAND_TEMPLATES");

const MAP_IDS = idsInBlock(mapBlock);
const DUNGEON_IDS = idsInBlock(dungeonBlock);
// island seed templates get ids from prefabToMapTemplate
const prefabIds = [...island.matchAll(/id:\s*["'](prefab-[^"']+)["']/g)].map((m) => m[1]);

// Builders
const builders = [...mt.matchAll(/function (build\w+)\b/g)].map((m) => m[1]);
const deadBuilders = builders.filter((b) => {
  // count occurrences in mapTemplates only
  const n = identCount(mt, b);
  return n <= 1; // definition only
});
const liveBuilders = builders.filter((b) => identCount(mt, b) > 1);

// Hardcoded map id usage outside mapTemplates (Lobby uses array so 0 is OK for pickable)
const outsideMt = allCode.replace(mt, "");
const mapHardRefs = MAP_IDS.map((id) => ({
  id,
  hardcodedOutside: strCount(outsideMt, id),
  pickableViaMAP_TEMPLATES: true,
}));

// Dungeon package exports
const dungeonPkgFiles = files.filter((f) => f.includes("dungeon-spec") || f.includes("dungeonSpec"));
let dungeonExports = [];
for (const f of dungeonPkgFiles) {
  const t = fileTexts.get(f) || "";
  dungeonExports.push(
    ...[...t.matchAll(/export const ([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]),
  );
}
dungeonExports = [...new Set(dungeonExports)];
const dungeonExportUsage = dungeonExports.map((name) => ({
  name,
  refs: identCount(allCode, name),
  onlyDefined: identCount(allCode, name) <= 1,
}));

// Island helper exports (identifier usage outside islandSeeds)
const islandExports = [
  ...island.matchAll(/export (?:const|function) (\w+)/g),
].map((m) => m[1]);
const outsideIsland = allCode.replace(island, "");
const islandExportUsage = islandExports.map((name) => ({
  name,
  refsOutside: identCount(outsideIsland, name),
  dead: identCount(outsideIsland, name) === 0,
}));

// NPC chat personalities
const npcsFile = load(join(root, "artifacts/voxelcraft/src/lib/npcs.ts"));
const villagerFile = load(join(root, "artifacts/voxelcraft/src/lib/villagers.ts"));
const npcChatIds = [
  ...npcsFile.matchAll(/id:\s*["']([^"']+)["']/g),
  ...villagerFile.matchAll(/id:\s*["']([^"']+)["']/g),
].map((m) => m[1]);
const npcChatUnique = [...new Set(npcChatIds)];
// placed via npcId in maps/islands
const placement = mt + "\n" + island;
const npcChatUsage = npcChatUnique.map((id) => ({
  id,
  placedAsNpcId: strCount(placement, id),
  engineRefs: strCount(outsideMt.replace(island, ""), id) + identCount(outsideMt, id),
  unused:
    strCount(placement, id) === 0 &&
    strCount(outsideMt.replace(island, ""), id) === 0,
}));

// Catalog sections
function sectionKeys(name) {
  const start = cat.indexOf(`export const ${name}`);
  if (start < 0) return [];
  const rest = cat.slice(start);
  const endMatch = rest.slice(20).search(/\nexport const /);
  const block = endMatch > 0 ? rest.slice(0, endMatch + 20) : rest;
  return [...block.matchAll(/key:\s*["']([^"']+)["']/g)].map((m) => m[1]);
}
const sections = {
  CHARACTERS: sectionKeys("CHARACTERS"),
  PROPS: sectionKeys("PROPS"),
  ANIMALS: sectionKeys("ANIMALS"),
  CREATURES: sectionKeys("CREATURES"),
  TOOLS: sectionKeys("TOOLS"),
  WEAPONS: sectionKeys("WEAPONS"),
};
// Placement + engine corpus (string keys)
const placeCorpus = mt + "\n" + island + "\n" + outsideMt.replace(cat, "");
function unusedKeys(keys) {
  return keys.filter((k) => strCount(placeCorpus, k) === 0);
}

// Server lobby routes / world seeds
const lobbySrc = load(join(root, "artifacts/api-server/src/routes/lobby.ts"));
const persistSrc = load(join(root, "artifacts/api-server/src/world/persistence.ts"));
const serverExports = [
  ...lobbySrc.matchAll(/router\.(get|post|put|delete)\(["']([^"']+)["']/g),
].map((m) => `${m[1].toUpperCase()} ${m[2]}`);

// Seed functions truly dead (0 ident refs outside defining file)
const seedFiles = [
  "artifacts/voxelcraft/src/lib/islandSeeds.ts",
  "artifacts/voxelcraft/src/lib/mapTemplates.ts",
  "artifacts/voxelcraft/src/lib/dragonIslands.ts",
  "artifacts/voxelcraft/src/lib/fallenKingsHorn.ts",
  "artifacts/voxelcraft/src/lib/worldContent.ts",
  "artifacts/voxelcraft/src/lib/worldShare.ts",
  "artifacts/voxelcraft/src/lib/storage.ts",
  "lib/db/src/seed/blockCatalog.ts",
];
const deadSeedFns = [];
for (const rel of seedFiles) {
  const abs = join(root, rel);
  const t = load(abs);
  if (!t) continue;
  const names = [
    ...t.matchAll(/export (?:async )?function (\w+)/g),
    ...t.matchAll(/export const (\w+)\s*=/g),
  ].map((m) => m[1]);
  const outside = allCode.replace(t, "");
  for (const name of names) {
    if (identCount(outside, name) === 0) {
      deadSeedFns.push({ file: rel, name });
    }
  }
}

// false-positive filter: storage/worldShare heavily used via re-exports — keep as is

const report = {
  summary: {
    mapTemplatesInLobby: MAP_IDS.length,
    dungeonTemplates: DUNGEON_IDS.length,
    islandPrefabs: prefabIds.length,
    deadBuildersInMapTemplates: deadBuilders,
    liveBuilders: liveBuilders,
    unusedCharacters: unusedKeys(sections.CHARACTERS).length,
    unusedProps: unusedKeys(sections.PROPS).length,
    unusedAnimals: unusedKeys(sections.ANIMALS).length,
    unusedCreatures: unusedKeys(sections.CREATURES).length,
    unusedTools: unusedKeys(sections.TOOLS).length,
    unusedWeapons: unusedKeys(sections.WEAPONS).length,
    npcChatPersonalities: npcChatUnique.length,
    npcChatNeverPlaced: npcChatUsage.filter((n) => n.unused).length,
    islandHelpersNeverImported: islandExportUsage.filter((e) => e.dead).map((e) => e.name),
    deadSeedExports: deadSeedFns.length,
    dungeonConstsDead: dungeonExportUsage.filter((d) => d.onlyDefined).map((d) => d.name),
  },
  maps: {
    lobbyPickable: MAP_IDS,
    dungeonPickable: DUNGEON_IDS,
    islandPrefabs: prefabIds,
    neverHardcodedByIdOutsideMapTemplates: mapHardRefs
      .filter((m) => m.hardcodedOutside === 0)
      .map((m) => m.id),
    note: "Lobby lists MAP_TEMPLATES / DUNGEON_TEMPLATES — maps with 0 hardcoded refs are still playable from the picker.",
  },
  builders: { live: liveBuilders, dead: deadBuilders },
  islandHelpers: islandExportUsage,
  npcChat: npcChatUsage,
  catalogUnused: {
    characters: unusedKeys(sections.CHARACTERS),
    props: unusedKeys(sections.PROPS),
    animals: unusedKeys(sections.ANIMALS),
    creatures: unusedKeys(sections.CREATURES),
    tools: unusedKeys(sections.TOOLS),
    weapons: unusedKeys(sections.WEAPONS),
  },
  dungeonPackage: dungeonExportUsage,
  seedExportsUnused: deadSeedFns,
  serverLobbyRoutes: serverExports,
};

writeFileSync(
  join(root, "scripts/audit-unused-content.report.json"),
  JSON.stringify(report, null, 2),
);

console.log("=== SUMMARY ===");
console.log(JSON.stringify(report.summary, null, 2));
console.log("\n=== MAPS (lobby pickable) ===");
for (const id of MAP_IDS) console.log("  " + id);
console.log("\n=== DUNGEONS (lobby pickable) ===");
for (const id of DUNGEON_IDS) console.log("  " + id);
console.log("\n=== DEAD BUILDERS (defined, never called) ===");
for (const b of deadBuilders) console.log("  " + b);
console.log("\n=== ISLAND HELPERS never imported outside islandSeeds ===");
for (const e of islandExportUsage.filter((x) => x.dead)) console.log("  " + e.name);
console.log("\n=== NPC CHAT ids never placed / referenced ===");
for (const n of npcChatUsage.filter((x) => x.unused)) console.log("  " + n.id);
console.log("\n=== UNUSED CATALOG (string-key never appears) ===");
for (const [k, arr] of Object.entries(report.catalogUnused)) {
  console.log(`\n[${k}] ${arr.length}`);
  for (const x of arr) console.log("  " + x);
}
console.log("\n=== SEED/HELPER exports with 0 identifier refs outside file ===");
for (const s of deadSeedFns) console.log(`  ${s.file} :: ${s.name}`);
console.log("\n=== DUNGEON PACKAGE consts only defined once ===");
for (const d of dungeonExportUsage.filter((x) => x.onlyDefined)) console.log("  " + d.name);
