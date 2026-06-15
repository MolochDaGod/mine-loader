// Offline pipeline (fast, no image work): read the generated base catalog
// (src/lib/blockCatalogData.ts — id/name/category, produced by build_block_icons.mjs)
// and DETERMINISTICALLY derive a production-valid metadata record for every block:
// a stable uuid, a real "job"/function, stats, resources, rpg, mission, editor,
// multiplayer, ui, and a customCode hook. Re-running is idempotent.
//
// Generation strategy: each of the 10 sheet categories has a base PROFILE; every
// block name is then CLASSIFIED by keyword into a functional FAMILY (shield,
// reactor, ore, beacon, storage, hazard, light, processing, structural, …) that
// overrides the role/hook/drops/light so the entry's job is genuine, not generic.
// Numeric variation is seeded from the block uuid so values are stable per block.
//
// Outputs:
//   src/lib/blockCatalogMeta.ts          — typed BLOCK_META (frontend + engine)
//   ../../lib/db/src/seed/blockCatalog.generated.json — canonical records (DB seed)
//
// Usage (from repo root): node artifacts/voxelcraft/scripts/build_block_metadata.mjs
import fs from "node:fs";
import crypto from "node:crypto";

const ROOT = process.cwd();
const DATA_TS = `${ROOT}/artifacts/voxelcraft/src/lib/blockCatalogData.ts`;
const META_TS = `${ROOT}/artifacts/voxelcraft/src/lib/blockCatalogMeta.ts`;
const SEED_DIR = `${ROOT}/lib/db/src/seed`;
const SEED_JSON = `${SEED_DIR}/blockCatalog.generated.json`;

// Fixed namespace so block uuids are stable forever (uuid v5 = sha1(ns + id)).
const NAMESPACE = "7d9a1f60-3c2e-5b84-9a11-voxelblocks0".padEnd(36, "0").slice(0, 36);

function uuidv5(name, ns) {
  const nsHex = ns.replace(/[^0-9a-f]/gi, "").padEnd(32, "0").slice(0, 32);
  const h = crypto.createHash("sha1");
  h.update(Buffer.from(nsHex, "hex"));
  h.update(Buffer.from(name, "utf8"));
  const d = h.digest();
  d[6] = (d[6] & 0x0f) | 0x50;
  d[8] = (d[8] & 0x3f) | 0x80;
  const x = d.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

function hashInt(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- parse the generated base catalog (stable format) ----
const src = fs.readFileSync(DATA_TS, "utf8");
const re = /\{\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*category:\s*"([^"]+)"\s*\}/g;
const base = [];
let m;
while ((m = re.exec(src))) base.push({ id: m[1], name: m[2], category: m[3] });
if (base.length === 0) {
  throw new Error(`No blocks parsed from ${DATA_TS}`);
}

// ---- category base profiles ----
const CATEGORY_PROFILE = {
  "Utility Cores": { tint: "#38bdf8", hardness: 3.2, tier: "iron", value: 90, rarity: "uncommon", role: "utility" },
  "Reactor Cores": { tint: "#f97316", hardness: 4.0, tier: "iron", value: 160, rarity: "rare", role: "power" },
  "Containment Labs": { tint: "#a855f7", hardness: 3.6, tier: "iron", value: 130, rarity: "rare", role: "utility" },
  "Mining Rigs": { tint: "#facc15", hardness: 3.4, tier: "stone", value: 110, rarity: "uncommon", role: "processing" },
  Industrial: { tint: "#94a3b8", hardness: 3.8, tier: "iron", value: 100, rarity: "uncommon", role: "processing" },
  "Heavy Machinery": { tint: "#64748b", hardness: 4.6, tier: "iron", value: 150, rarity: "rare", role: "processing" },
  "Structural Tech": { tint: "#cbd5e1", hardness: 4.2, tier: "stone", value: 70, rarity: "common", role: "build" },
  "Ruins & Relics": { tint: "#a16207", hardness: 2.6, tier: "wood", value: 80, rarity: "uncommon", role: "decor" },
  "Stone & Crystal": { tint: "#e2e8f0", hardness: 2.4, tier: "wood", value: 60, rarity: "common", role: "build" },
  "Ores & Minerals": { tint: "#22d3ee", hardness: 3.0, tier: "stone", value: 140, rarity: "rare", role: "resource" },
};
const DEFAULT_PROFILE = { tint: "#9ca3af", hardness: 3.0, tier: "stone", value: 80, rarity: "common", role: "build" };

// ---- keyword -> functional family classifier ----
// Each family supplies the genuine job: role, customCode hook, summary verb,
// luminance, drop bonus material, and mission objective bias.
const FAMILIES = [
  { key: "boss", re: /boss|arena/i, role: "boss", hook: "onStep", objective: "defeat",
    job: "Marks a boss arena cell — entering its volume arms the encounter and gates the exit until the boss falls.",
    luminance: 4, drop: "relic-core", value: 260, rarity: "legendary", hardness: 7 },
  { key: "objective", re: /victory|trophy|monument|podium|flag|treasure|vault core/i, role: "objective", hook: "onUse", objective: "deliver",
    job: "A quest objective marker: register it as a capture/return point or victory condition for a mission.",
    luminance: 6, drop: "trophy-token", value: 200, rarity: "epic", hardness: 3 },
  { key: "light", re: /light|lantern|glow|lamp|floodlight|beacon post|luminous/i, role: "light", hook: "passive",
    objective: "build", job: "Emits steady illumination — lights caves, bases, and paths; raises the local light level.",
    luminance: 14, drop: null, value: 70, rarity: "common", hardness: 1.6 },
  { key: "beacon", re: /beacon|sensor|scanner|radar|sonar|telemetry|survey|navigation|monitor|detector|array/i,
    role: "utility", hook: "onUse", objective: "activate",
    job: "Scans the surrounding chunks and pings nearby ore, hazards, or players within range when activated.",
    luminance: 8, drop: "sensor-chip", value: 120, rarity: "rare", hardness: 3 },
  { key: "shield", re: /shield|barrier|armor|plating|reinforced|blast door|bulwark|bunker|hardened/i,
    role: "defense", hook: "passive", objective: "defend",
    job: "High blast resistance — absorbs damage and shelters structures; key block for fortifying a base.",
    luminance: 1, drop: null, value: 120, rarity: "rare", hardness: 6 },
  { key: "reactor", re: /reactor|fusion|fission|core|generator|capacitor|energy|power|fuel|battery|\bcell\b|plasma core|zero-point|anti-matter|neutron|graviton/i,
    role: "power", hook: "passive", objective: "activate",
    job: "Generates and stores energy — wire it into powered machines; overloads if its output is left unused.",
    luminance: 7, drop: "power-cell", value: 180, rarity: "rare", hardness: 5 },
  { key: "weapon", re: /cannon|turret|launcher|emitter|charge|explosive|warhead|missile/i,
    role: "hazard", hook: "onUse", objective: "defeat",
    job: "An offensive emplacement — fires at hostiles in range (or detonates) when triggered.",
    luminance: 5, drop: "munition", value: 170, rarity: "epic", hardness: 4 },
  { key: "hazard", re: /hazard|warning|radiation|toxic|lava|magma|thermal vent|spike|trap|danger/i,
    role: "hazard", hook: "onStep", objective: "discover",
    job: "Dangerous block — deals damage or applies a status effect to entities that touch or stand on it.",
    luminance: 6, drop: null, value: 90, rarity: "uncommon", hardness: 3 },
  { key: "drill", re: /drill|excavat|cutter|crusher|claw|mining laser|bore|grinder/i,
    role: "mining", hook: "onUse", objective: "collect",
    job: "Mining apparatus — boosts dig speed in its radius and can auto-harvest the block in front of it.",
    luminance: 4, drop: "drill-bit", value: 150, rarity: "rare", hardness: 5 },
  { key: "processing", re: /furnace|smelter|crucible|forge|refiner|refinery|processor|processing|compressor|assembler|recycler|sorter|injector|press|distributor|converter|capacit|terminal|hub/i,
    role: "processing", hook: "onUse", objective: "build",
    job: "A crafting/processing station — open it to smelt, refine, or compress resources into higher tiers.",
    luminance: 5, drop: "machine-part", value: 140, rarity: "rare", hardness: 4.5 },
  { key: "storage", re: /vault|storage|silo|depot|cargo|crate|chest|containment|tank|reservoir|capsule|locker|archive|databank|data core|data hub/i,
    role: "storage", hook: "onUse", objective: "deliver",
    job: "Holds items — open it to access shared storage slots; contents persist with the world.",
    luminance: 2, drop: null, value: 110, rarity: "uncommon", hardness: 3.5 },
  { key: "transport", re: /teleport|gate|pad|rail|cart|lift|conveyor|thruster|propuls|hatch|escape pod|dock/i,
    role: "transport", hook: "onUse", objective: "discover",
    job: "Moves players or cargo — step on / interact to travel, link, or transfer between two points.",
    luminance: 5, drop: "rail-segment", value: 120, rarity: "uncommon", hardness: 3 },
  { key: "support", re: /repair|decontamination|oxygen|coolant|medical|stabiliz|anchor|clamp|dampener|filter|recycler|life support|regulator/i,
    role: "support", hook: "passive", objective: "activate",
    job: "Support utility — passively maintains an effect nearby (repair, oxygen, cooling, or stabilization).",
    luminance: 4, drop: "service-kit", value: 110, rarity: "uncommon", hardness: 3 },
  { key: "ore", re: /ore|vein|chunk|seam|deposit|nugget|crystal|cluster|mineral|mithril|diamond|gold|iron|copper|coal|uranium|titanium|platinum|silver|quartz|obsidian|glowstone|relic/i,
    role: "resource", hook: "onMine", objective: "collect",
    job: "A minable resource node — yields ore/minerals when broken with a suitable tool; feeds the economy.",
    luminance: 3, drop: "ore", value: 160, rarity: "rare", hardness: 3.5 },
  { key: "structural", re: /stone|rock|brick|slab|tile|wall|pillar|beam|frame|plate|concrete|steel|alloy|sandstone|limestone|marble|granite|basalt|slate|bedrock|deepslate|soil|dirt|mud|ice|frozen|fungus|runestone|pipe|conduit|grating|cylinder|panel|door|silo|support|girder/i,
    role: "build", hook: "none", objective: "build",
    job: "A structural building block — solid, stackable, and used to construct walls, floors, and frames.",
    luminance: 0, drop: null, value: 60, rarity: "common", hardness: 2.6 },
];

function classify(name) {
  for (const f of FAMILIES) if (f.re.test(name)) return f;
  return FAMILIES[FAMILIES.length - 1]; // structural fallback
}

const RARITY_VALUE = { common: 1, uncommon: 1.4, rare: 2.0, epic: 3.0, legendary: 4.5 };
const TIER_HARD = { none: 0, wood: 1, stone: 2, iron: 3, diamond: 4 };

function round(n, d = 0) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function buildMeta(b) {
  const prof = CATEGORY_PROFILE[b.category] || DEFAULT_PROFILE;
  const fam = classify(b.name);
  const uuid = uuidv5(b.id, NAMESPACE);
  const rng = mulberry32(hashInt(uuid));
  const jit = (base, spread) => round(base + (rng() - 0.5) * 2 * spread, 1);

  const rarity = fam.rarity || prof.rarity;
  const hardness = Math.max(0.5, jit((fam.hardness ?? prof.hardness), 0.6));
  const blastResistance = round(hardness * (3 + rng() * 3), 1);
  const luminance = fam.luminance ?? 0;
  // tool tier scales with hardness/role
  let tier = prof.tier;
  if (fam.key === "ore" || fam.key === "shield" || fam.key === "boss") tier = hardness > 5 ? "diamond" : "iron";
  if (fam.key === "structural" && hardness < 2) tier = "wood";
  const stackSize = fam.role === "build" || fam.role === "resource" ? 64 : fam.role === "storage" || fam.role === "processing" ? 16 : 32;
  const mass = round(hardness * (40 + rng() * 80));
  const flammable = /wood|fungus|fuel|oil|crate|support|lantern/i.test(b.name) && fam.key !== "shield";

  const value = Math.round((fam.value ?? prof.value) * RARITY_VALUE[rarity] * (0.8 + rng() * 0.5));
  const xp = Math.max(1, Math.round(hardness * (rarity === "legendary" ? 6 : rarity === "epic" ? 4 : 2)));

  // resources: every block drops itself (place-back loop); ore/special add a refined material.
  const drops = [{ item: `cat:${b.id}`, min: 1, max: 1, chance: 1 }];
  if (fam.drop) {
    const min = fam.key === "ore" ? 1 : 1;
    const max = fam.key === "ore" ? 3 : 2;
    drops.push({ item: fam.drop, min, max, chance: round(0.5 + rng() * 0.45, 2) });
  }
  const smeltsTo = fam.key === "ore" ? "refined-ingot" : null;
  const usedFor = {
    resource: ["crafting", "smelting", "trade"],
    build: ["construction", "fortification"],
    power: ["powering machines", "energy storage"],
    defense: ["base defense", "fortification"],
    utility: ["scanning", "automation"],
    hazard: ["traps", "area denial"],
    storage: ["inventory expansion", "logistics"],
    processing: ["crafting station", "refining"],
    light: ["lighting", "decoration"],
    objective: ["quests", "events"],
    transport: ["travel", "logistics"],
    support: ["base upkeep", "buffs"],
    mining: ["automation", "harvesting"],
    boss: ["boss events"],
    decor: ["decoration", "landmarks"],
  }[fam.role] || ["construction"];

  const objective = fam.objective;
  const target = objective === "collect" ? 8 + Math.floor(rng() * 24) : objective === "build" ? 16 + Math.floor(rng() * 48) : 1 + Math.floor(rng() * 3);
  const questHook = {
    collect: `Mine ${target}× ${b.name} for the foreman.`,
    build: `Place ${target}× ${b.name} to complete the structure.`,
    defend: `Hold the line behind ${b.name} until the wave ends.`,
    activate: `Power on the ${b.name} to advance the sequence.`,
    discover: `Locate a ${b.name} hidden in the depths.`,
    defeat: `Clear the threat guarded by the ${b.name}.`,
    deliver: `Return the cargo to the ${b.name}.`,
  }[objective];

  const summary = `${b.name} — ${b.category} ${fam.role} block.`;
  const handler = `block.${fam.key}.${fam.hook}`;

  return {
    uuid,
    id: b.id,
    name: b.name,
    category: b.category,
    summary,
    job: fam.job,
    stats: { hardness, blastResistance, luminance, toolTier: tier, stackSize, mass, flammable },
    resources: { drops, smeltsTo, usedFor },
    rpg: { rarity, value, role: fam.role, xp },
    mission: { objective, questHook, target },
    editor: { placeable: true, solid: fam.role !== "hazard" || true, collision: true, group: b.category, rotatable: fam.role !== "resource" },
    multiplayer: { synced: true, authority: "server", interactable: fam.hook === "onUse" || fam.hook === "onStep", shared: fam.role === "storage" || fam.role === "objective" },
    ui: { icon: `block-icons/${b.id}.png`, tint: prof.tint, category: b.category },
    customCode: {
      hook: fam.hook,
      handler,
      note:
        fam.hook === "none"
          ? "Passive structural block — no runtime handler; available for custom code hooks."
          : `Runtime hook \`${handler}\` fires on ${fam.hook}; implement in the block behavior registry.`,
    },
    tags: [b.category, fam.role, rarity, ...(luminance > 8 ? ["light-source"] : []), ...(fam.key === "ore" ? ["mineable"] : [])],
  };
}

const records = base.map(buildMeta);

// ---- emit TS meta module ----
const tsHeader =
  `// AUTO-GENERATED by artifacts/voxelcraft/scripts/build_block_metadata.mjs — do not edit.\n` +
  `// Run \`node artifacts/voxelcraft/scripts/build_block_metadata.mjs\` to regenerate.\n` +
  `// Rich, production-valid metadata for every catalog block (id/name/category come\n` +
  `// from blockCatalogData.ts; this adds uuid/job/stats/resources/rpg/mission/editor/\n` +
  `// multiplayer/ui/customCode). Consumed by the engine (drops/hardness) and codex.\n\n`;

const tsTypes = `export type BlockToolTier = "none" | "wood" | "stone" | "iron" | "diamond";
export type BlockRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type BlockHook = "passive" | "onUse" | "onStep" | "onMine" | "none";

export interface BlockDrop {
  item: string;
  min: number;
  max: number;
  chance: number;
}
export interface BlockStats {
  hardness: number;
  blastResistance: number;
  luminance: number;
  toolTier: BlockToolTier;
  stackSize: number;
  mass: number;
  flammable: boolean;
}
export interface BlockResources {
  drops: BlockDrop[];
  smeltsTo: string | null;
  usedFor: string[];
}
export interface BlockRpg {
  rarity: BlockRarity;
  value: number;
  role: string;
  xp: number;
}
export interface BlockMission {
  objective: string;
  questHook: string;
  target: number;
}
export interface BlockEditor {
  placeable: boolean;
  solid: boolean;
  collision: boolean;
  group: string;
  rotatable: boolean;
}
export interface BlockMultiplayer {
  synced: boolean;
  authority: "server" | "client";
  interactable: boolean;
  shared: boolean;
}
export interface BlockUi {
  icon: string;
  tint: string;
  category: string;
}
export interface BlockCustomCode {
  hook: BlockHook;
  handler: string;
  note: string;
}
export interface BlockMeta {
  uuid: string;
  id: string;
  name: string;
  category: string;
  summary: string;
  job: string;
  stats: BlockStats;
  resources: BlockResources;
  rpg: BlockRpg;
  mission: BlockMission;
  editor: BlockEditor;
  multiplayer: BlockMultiplayer;
  ui: BlockUi;
  customCode: BlockCustomCode;
  tags: string[];
}

`;

const tsBody =
  `export const BLOCK_META: Record<string, BlockMeta> = ${JSON.stringify(
    Object.fromEntries(records.map((r) => [r.id, r])),
    null,
    2,
  )};\n\n` +
  `export const BLOCK_META_LIST: BlockMeta[] = Object.values(BLOCK_META);\n\n` +
  `/** Look up rich metadata for a catalog block id (or the \`cat:<id>\` form). */\n` +
  `export function blockMeta(id: string): BlockMeta | undefined {\n` +
  `  return BLOCK_META[id.startsWith("cat:") ? id.slice(4) : id];\n` +
  `}\n`;

fs.writeFileSync(META_TS, tsHeader + tsTypes + tsBody);

// ---- emit canonical JSON for the DB seed ----
fs.mkdirSync(SEED_DIR, { recursive: true });
fs.writeFileSync(SEED_JSON, JSON.stringify(records, null, 2) + "\n");

// quick QA summary
const byRole = {};
for (const r of records) byRole[r.rpg.role] = (byRole[r.rpg.role] || 0) + 1;
console.log(`generated metadata for ${records.length} blocks`);
console.log(`roles:`, byRole);
console.log(`wrote ${META_TS}`);
console.log(`wrote ${SEED_JSON}`);
