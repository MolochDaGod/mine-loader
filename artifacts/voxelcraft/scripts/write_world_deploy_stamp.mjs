/**
 * Build world_deploy_stamp.json from baked islands + manifest.
 * Completeness gate for production: home + 9 sectors + lobby + events + instances.
 *
 *   node scripts/write_world_deploy_stamp.mjs
 *   node scripts/write_world_deploy_stamp.mjs --strict   # exit 1 if incomplete
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "public", "assets", "islands");
const STRICT = process.argv.includes("--strict");
const R2_PREFIX = "models/islands/world-fleet";

const REQUIRED = {
  home: [
    "pirate_test_island.glb",
    "tropical_practice_island.glb",
    "home_raft.glb",
    "dock_boat.glb",
    "upgraded_raft.glb",
  ],
  sectors: Array.from({ length: 9 }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    const names = [
      "home_reef",
      "tropical",
      "lowpoly",
      "docks",
      "terrain",
      "beach",
      "village",
      "skycastle",
      "castle_town",
    ];
    return `sectors/sector_${n}_${names[i]}.glb`;
  }),
  lobby: ["lobby/lobby_hub_island.glb", "lobby/lobby_docks.glb"],
  events: [
    "events/event_beach_skirmish.glb",
    "events/event_sky_fort.glb",
    "events/reward_tropical_rich.glb",
    "events/sink_salvage_isle.glb",
  ],
  instances: [
    "instances/instance_dungeon_isle.glb",
    "instances/instance_raft_encounter.glb",
  ],
};

function exists(rel) {
  return fs.existsSync(path.join(OUT, rel)) && fs.statSync(path.join(OUT, rel)).size > 0;
}

function fileMeta(rel) {
  const full = path.join(OUT, rel);
  if (!fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
  return {
    id: path.basename(rel, ".glb"),
    rel: `islands/${rel.replace(/\\/g, "/")}`,
    r2Key: `${R2_PREFIX}/${rel.replace(/\\/g, "/")}`,
    bytes: buf.length,
    sha256_16: hash,
  };
}

const missing = [];
const shells = [];
const counts = { home: 0, sectors: 0, lobby: 0, events: 0, instances: 0 };

for (const [group, list] of Object.entries(REQUIRED)) {
  for (const rel of list) {
    if (!exists(rel)) {
      missing.push(rel);
      continue;
    }
    counts[group] += 1;
    const meta = fileMeta(rel);
    if (meta) shells.push(meta);
  }
}

const hash = crypto.createHash("sha256");
for (const s of shells.sort((a, b) => a.r2Key.localeCompare(b.r2Key))) {
  hash.update(s.r2Key);
  hash.update(s.sha256_16);
  hash.update(String(s.bytes));
}
const contentHash = hash.digest("hex").slice(0, 24);
const generatedAt = new Date().toISOString();
const version = `${generatedAt.slice(0, 10)}.${contentHash.slice(0, 10)}`;

const completeness = {
  ok: missing.length === 0,
  home: counts.home,
  homeRequired: REQUIRED.home.length,
  sectors: counts.sectors,
  sectorsRequired: REQUIRED.sectors.length,
  lobby: counts.lobby,
  lobbyRequired: REQUIRED.lobby.length,
  events: counts.events,
  eventsRequired: REQUIRED.events.length,
  instances: counts.instances,
  instancesRequired: REQUIRED.instances.length,
  missing,
};

const stamp = {
  version,
  contentHash,
  generatedAt,
  scale: {
    unit: "m",
    humanHeightM: 1.8,
    placement: "computePlacementScale",
    note: "Shell GLBs are SI metres at bake; runtime fits catalog targetHeight without unitFix decade clamp.",
  },
  completeness,
  cdnPrefix: R2_PREFIX,
  cdnBase: "https://assets.grudge-studio.com",
  shells,
};

fs.mkdirSync(OUT, { recursive: true });
const stampPath = path.join(OUT, "world_deploy_stamp.json");
fs.writeFileSync(stampPath, JSON.stringify(stamp, null, 2));

// Merge version into world_fleet_manifest when present
const manPath = path.join(OUT, "world_fleet_manifest.json");
if (fs.existsSync(manPath)) {
  try {
    const man = JSON.parse(fs.readFileSync(manPath, "utf8"));
    man.deployVersion = version;
    man.contentHash = contentHash;
    man.completeness = completeness;
    man.scale = stamp.scale;
    man.stampAt = generatedAt;
    fs.writeFileSync(manPath, JSON.stringify(man, null, 2));
  } catch (e) {
    console.warn("manifest merge failed:", e.message);
  }
}

console.log(
  JSON.stringify(
    {
      stamp: path.relative(ROOT, stampPath),
      version,
      contentHash,
      complete: completeness.ok,
      counts,
      missing,
    },
    null,
    2,
  ),
);

if (STRICT && !completeness.ok) {
  console.error("STRICT: world fleet incomplete — missing", missing.join(", "));
  process.exit(1);
}
