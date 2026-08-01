/**
 * Audit maps, dungeons, NPCs/vendors, catalog assets, and seed helpers
 * that exist but have zero / dead references in Mine-Loader sources.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "fs";
import { join, relative } from "path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
// Windows path fix for file://
const root = process.cwd();

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (
      e.name === "node_modules" ||
      e.name === "dist" ||
      e.name === ".git" ||
      e.name === ".local" ||
      e.name === "attached_assets"
    )
      continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(ts|tsx|js|mjs|json|md)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

function load(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

const srcFiles = [
  ...walk(join(root, "artifacts/voxelcraft/src")),
  ...walk(join(root, "artifacts/api-server/src")),
  ...walk(join(root, "lib")),
  ...walk(join(root, "shared")),
  ...walk(join(root, "docs")),
].filter((f) => !f.includes(`${join("lib", "asset-catalog", "dist")}`));

// Corpus excludes pure definition files when checking "used outside def"
const defExcludes = [
  "modelCatalog.ts",
  "propOrganization.ts",
  "assetSizes.generated.json",
  "creatureRegistry.ts",
  "mapTemplates.ts",
  "islandSeeds.ts",
  "dungeon-spec",
  "npcs.ts",
  "villagers.ts",
  "audit-unused-content.mjs",
];

function corpusExcluding(extra = []) {
  const skip = new Set([...defExcludes, ...extra]);
  let c = "";
  for (const f of srcFiles) {
    const base = f.replace(/\\/g, "/");
    if ([...skip].some((s) => base.includes(s))) continue;
    c += load(f) + "\n";
  }
  return c;
}

function countLiteral(corpus, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`['"\`]${escaped}['"\`]`, "g");
  return (corpus.match(re) || []).length;
}

function used(corpus, key) {
  return countLiteral(corpus, key) > 0;
}

// ─── 1. Map templates ────────────────────────────────────────────
const mapTplSrc = load(join(root, "artifacts/voxelcraft/src/lib/mapTemplates.ts"));
const mapIds = [...mapTplSrc.matchAll(/\bid:\s*["']([^"']+)["']/g)].map((m) => m[1]);
// Filter noise from nested objects — keep unique in order
const mapIdUnique = [...new Set(mapIds)];
// MAP_TEMPLATES + DUNGEON_TEMPLATES + ISLAND_SEED are all exported as maps in lobby
// "Used" = referenced outside mapTemplates (Lobby, Game, tests, storage, etc.)
const mapCorpus = corpusExcluding(["mapTemplates.ts"]);
const mapUsage = mapIdUnique.map((id) => ({
  id,
  refsOutsideMapTemplates: countLiteral(mapCorpus, id),
  inMapTemplatesOnly: !used(mapCorpus, id),
}));

// Builders that exist
const builders = [
  ...mapTplSrc.matchAll(/function (build\w+|survivalTemplate|sectorTemplate|prefabToMapTemplate)\b/g),
].map((m) => m[1]);
const builderUnique = [...new Set(builders)];

// ─── 2. Island prefabs / biome kits / seed helpers ───────────────
const islandSrc = load(join(root, "artifacts/voxelcraft/src/lib/islandSeeds.ts"));
const prefabIds = [...islandSrc.matchAll(/id:\s*["']([^"']+)["']/g)].map((m) => m[1]);
const prefabUnique = [...new Set(prefabIds)];
const islandCorpus = corpusExcluding(["islandSeeds.ts", "mapTemplates.ts"]);
// prefab ids become map template ids as prefab-${id} or similar — check islandSeeds + mapTemplates
const islandAndMaps = mapTplSrc + "\n" + islandSrc;
const prefabUsage = prefabUnique.map((id) => {
  const asPrefab = countLiteral(islandAndMaps + "\n" + islandCorpus, id);
  const asMapTpl = countLiteral(mapTplSrc + "\n" + mapCorpus, `prefab-${id}`) +
    countLiteral(mapTplSrc + "\n" + mapCorpus, id);
  return {
    id,
    refs: asPrefab,
    likelyWiredViaMapTemplates: mapTplSrc.includes("ISLAND_PREFABS") && mapTplSrc.includes("prefabToMapTemplate"),
  };
});

const islandExports = [
  ...islandSrc.matchAll(/export (?:const|function) (\w+)/g),
].map((m) => m[1]);
const islandExportUsage = islandExports.map((name) => ({
  name,
  refsOutside: countLiteral(
    corpusExcluding(["islandSeeds.ts"]),
    name,
  ),
  // also match import { name }
  importHits: countLiteral(corpusExcluding(["islandSeeds.ts"]), name),
}));

// ─── 3. Dungeon specs (server levels) ────────────────────────────
const dungeonSpecDir = join(root, "lib");
// Find dungeon-spec package
let dungeonFiles = srcFiles.filter((f) => /dungeon/i.test(f) && /spec|MOLTEN|CRYPT|SUNKEN|STONE/i.test(load(f).slice(0, 500) + f));
const dungeonNames = new Set();
for (const f of srcFiles) {
  if (!/dungeon/i.test(f) && !f.includes("dungeon-spec")) continue;
  const t = load(f);
  for (const m of t.matchAll(/export const ([A-Z][A-Z0-9_]+)\s*[:=]/g)) {
    if (/DUNGEON|CRYPT|MOLTEN|SUNKEN|STONE|KEEP|SPEC|ROOM/.test(m[1])) dungeonNames.add(m[1]);
  }
  for (const m of t.matchAll(/id:\s*["'](dungeon-[^"']+|crypt[^"']*|molten[^"']*|sunken[^"']*|keep[^"']*)["']/gi)) {
    dungeonNames.add(m[1]);
  }
}
// From mapTemplates DUNGEON_TEMPLATES
const dungeonTplIds = [...mapTplSrc.matchAll(/id:\s*["'](dungeon-[^"']+)["']/g)].map((m) => m[1]);
const dungeonCorpus = corpusExcluding(["mapTemplates.ts", "dungeon-spec", "dungeonBuilder"]);
const dungeonUsage = [...new Set([...dungeonTplIds, ...dungeonNames])].map((id) => ({
  id,
  refsOutsideDefs: countLiteral(dungeonCorpus, id) + countLiteral(mapCorpus, id),
}));

// ─── 4. NPCs / vendors ───────────────────────────────────────────
const npcSources = [
  join(root, "artifacts/voxelcraft/src/lib/npcs.ts"),
  join(root, "artifacts/voxelcraft/src/lib/villagers.ts"),
  join(root, "artifacts/api-server/src/data/gameDefs.ts"),
];
let npcIds = new Set();
let vendorIds = new Set();
for (const f of npcSources) {
  const t = load(f);
  for (const m of t.matchAll(/(?:id|npcId):\s*["']([a-z][a-z0-9_]+)["']/g)) {
    npcIds.add(m[1]);
  }
  for (const m of t.matchAll(/["'](blacksmith|trader|butcher|jeweller|barkeep|explorer|shell_warden|disc_tyrant|innkeeper|vendor_[a-z0-9_]+)["']/g)) {
    vendorIds.add(m[1]);
  }
}
// From mapTemplates npcId: and islandSeeds
for (const m of (mapTplSrc + islandSrc).matchAll(/npcId:\s*["']([^"']+)["']/g)) {
  npcIds.add(m[1]);
  vendorIds.add(m[1]);
}
const npcCorpus = corpusExcluding(["npcs.ts", "villagers.ts", "mapTemplates.ts", "islandSeeds.ts"]);
const npcUsage = [...npcIds].sort().map((id) => ({
  id,
  refsOutsideNpcDefs: countLiteral(npcCorpus, id) + countLiteral(mapTplSrc + islandSrc, id),
  onlyInDefs: countLiteral(npcCorpus, id) === 0 && countLiteral(mapTplSrc + islandSrc, id) === 0,
}));

// Parse all keys then classify by array membership
const catSrc = load(join(root, "lib/asset-catalog/src/modelCatalog.ts"));
function sectionKeys(name) {
  const start = catSrc.indexOf(`export const ${name}`);
  if (start < 0) return [];
  const rest = catSrc.slice(start);
  const endMatch = rest.slice(20).search(/\nexport const /);
  const block = endMatch > 0 ? rest.slice(0, endMatch + 20) : rest;
  return [...block.matchAll(/key:\s*["']([^"']+)["']/g)].map((m) => m[1]);
}
const CHARACTERS = sectionKeys("CHARACTERS");
const PROPS = sectionKeys("PROPS");
const ANIMALS = sectionKeys("ANIMALS");
const CREATURES = sectionKeys("CREATURES");
const TOOLS = sectionKeys("TOOLS");
const WEAPONS = sectionKeys("WEAPONS");
const ALL_CAT = [...new Set([...CHARACTERS, ...PROPS, ...ANIMALS, ...CREATURES, ...TOOLS, ...WEAPONS])];

const catCorpus = corpusExcluding([
  "modelCatalog.ts",
  "propOrganization.ts",
  "creatureRegistry.ts",
  "assetSizes.generated.json",
  "distribution.ts",
]);
// Also count mapTemplates + islandSeeds as "used" (placed content)
const placementCorpus = mapTplSrc + "\n" + islandSrc + "\n" + catCorpus;

function catalogUsage(keys, kind) {
  return keys
    .map((k) => ({
      key: k,
      kind,
      refs: countLiteral(placementCorpus, k),
    }))
    .filter((x) => x.refs === 0);
}

// ─── 5. Seed / world helper exports ──────────────────────────────
const seedFiles = srcFiles.filter(
  (f) =>
    /seed|Seed|worldShare|worldContent|dragonIslands|fallenKing|storage\.ts|mapTemplates|islandSeeds/i.test(
      f,
    ),
);
const seedExportUsage = [];
for (const f of seedFiles) {
  const t = load(f);
  const rel = relative(root, f).replace(/\\/g, "/");
  const exports = [...t.matchAll(/export (?:async )?function (\w+)/g)].map((m) => m[1]);
  const consts = [...t.matchAll(/export const (\w+)/g)].map((m) => m[1]);
  const names = [...new Set([...exports, ...consts])];
  const outside = corpusExcluding([rel.split("/").pop()]);
  for (const name of names) {
    // skip types-ish
    if (/^[A-Z][a-z].*Config$|^[A-Z_]+$/.test(name) && name.length < 4) continue;
    const refs = countLiteral(outside, name);
    seedExportUsage.push({ file: rel, name, refsOutsideFile: refs });
  }
}

// ─── Report ──────────────────────────────────────────────────────
const report = {
  generatedAt: new Date().toISOString(),
  summary: {},
  maps: {
    note: "Map template ids from mapTemplates.ts. inMapTemplatesOnly = never string-referenced outside mapTemplates (Lobby iterates MAP_TEMPLATES array so all MAP_TEMPLATES entries are playable even if id never hardcoded).",
    allIds: mapIdUnique,
    neverHardcodedOutside: mapUsage.filter((m) => m.inMapTemplatesOnly).map((m) => m.id),
    builders: builderUnique,
  },
  dungeons: {
    templateIds: dungeonTplIds,
    exportedConsts: [...dungeonNames],
    usage: dungeonUsage,
  },
  islandPrefabs: {
    note: "ISLAND_PREFABS → ISLAND_SEED_TEMPLATES via prefabToMapTemplate — all prefabs are wired into MAP_TEMPLATES if spread.",
    prefabIds: prefabUnique,
    exports: islandExportUsage.filter((e) => e.importHits === 0),
  },
  npcsAndVendors: {
    npcIdsSeen: [...npcIds].sort(),
    vendorish: [...vendorIds].sort(),
    unusedOutsideDefs: npcUsage.filter((n) => n.onlyInDefs).map((n) => n.id),
  },
  catalogUnused: {
    note: "Keys with zero string refs in placement maps, island seeds, engine, UI (outside catalog defs). May still load via generic findModelDef loops.",
    characters: catalogUsage(CHARACTERS, "character"),
    props: catalogUsage(PROPS, "prop"),
    animals: catalogUsage(ANIMALS, "animal"),
    creatures: catalogUsage(CREATURES, "creature"),
    tools: catalogUsage(TOOLS, "tool"),
    weapons: catalogUsage(WEAPONS, "weapon"),
  },
  seedHelpersUnused: seedExportUsage
    .filter((s) => s.refsOutsideFile === 0)
    .sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name)),
};

// Totals
const cu = report.catalogUnused;
report.summary = {
  mapTemplateIds: mapIdUnique.length,
  mapIdsNeverHardcodedOutside: report.maps.neverHardcodedOutside.length,
  dungeonTemplateIds: dungeonTplIds.length,
  islandPrefabIds: prefabUnique.length,
  islandExportsUnused: report.islandPrefabs.exports.length,
  npcIdsTracked: npcIds.size,
  npcIdsUnusedOutsideDefs: report.npcsAndVendors.unusedOutsideDefs.length,
  catalogTotal: ALL_CAT.length,
  catalogUnused:
    cu.characters.length +
    cu.props.length +
    cu.animals.length +
    cu.creatures.length +
    cu.tools.length +
    cu.weapons.length,
  seedHelpersUnused: report.seedHelpersUnused.length,
};

const outPath = join(root, "scripts/audit-unused-content.report.json");
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
console.log("\nWrote", outPath);

// Human-readable sections
function printList(title, items, max = 200) {
  console.log(`\n## ${title} (${items.length})`);
  for (const it of items.slice(0, max)) {
    console.log(typeof it === "string" ? `  - ${it}` : `  - ${JSON.stringify(it)}`);
  }
  if (items.length > max) console.log(`  … +${items.length - max} more`);
}

printList("Map IDs never hardcoded outside mapTemplates", report.maps.neverHardcodedOutside);
printList("Dungeon template IDs", dungeonTplIds);
printList("Island prefab IDs", prefabUnique);
printList("Island/seed exports with 0 external refs", report.islandPrefabs.exports.map((e) => `${e.name}`));
printList("NPC/vendor ids only in defs (never placed or imported by string)", report.npcsAndVendors.unusedOutsideDefs);
printList("UNUSED characters", cu.characters.map((x) => x.key));
printList("UNUSED props", cu.props.map((x) => x.key));
printList("UNUSED animals", cu.animals.map((x) => x.key));
printList("UNUSED creatures", cu.creatures.map((x) => x.key));
printList("UNUSED tools", cu.tools.map((x) => x.key));
printList("UNUSED weapons", cu.weapons.map((x) => x.key));
printList(
  "Seed/helper exports with 0 refs outside defining file",
  report.seedHelpersUnused.map((s) => `${s.file} :: ${s.name}`),
);
