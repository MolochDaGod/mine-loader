/**
 * Full world-fleet bake for Mine-Loader / Warlords test maps:
 *   - home island (pirate shell strip)
 *   - watercraft (raft/boat/upgraded)
 *   - tropical practice
 *   - 9 ocean sectors (modular shells)
 *   - lobby hub shell
 *   - event / instance / reward shells
 *
 * Usage:
 *   node scripts/process_world_fleet.mjs
 *   pnpm process-world-fleet
 *
 * Sources live under Documents/*.glb (override with FLEET_SRC_DIR).
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  prune,
  dedup,
  quantize,
  weld,
  // simplify needs meshopt — optional
} from "@gltf-transform/functions";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DOCS =
  process.env.FLEET_SRC_DIR ||
  path.join(process.env.USERPROFILE || process.env.HOME || "", "Documents");
const OUT = path.join(ROOT, "public", "assets", "islands");
const SECTOR_OUT = path.join(OUT, "sectors");
const LOBBY_OUT = path.join(OUT, "lobby");
const EVENT_OUT = path.join(OUT, "events");
const INSTANCE_OUT = path.join(OUT, "instances");

for (const d of [OUT, SECTOR_OUT, LOBBY_OUT, EVENT_OUT, INSTANCE_OUT]) {
  fs.mkdirSync(d, { recursive: true });
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function exists(p) {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function mb(n) {
  return (n / (1024 * 1024)).toFixed(2) + " MB";
}

/**
 * Soft optimize: prune + dedup + quantize. Cap skip if source missing.
 * Large files (>48MB) are still processed but may stay large without texture tools.
 */
async function bakeCopy(src, dest, label, opts = {}) {
  if (!exists(src)) {
    console.warn(`[skip] ${label}: missing ${src}`);
    return { ok: false, label, reason: "missing" };
  }
  const maxIn = opts.maxInputBytes ?? 80 * 1024 * 1024;
  const stIn = fs.statSync(src);
  if (stIn.size > maxIn) {
    console.warn(
      `[skip] ${label}: source ${mb(stIn.size)} > cap ${mb(maxIn)} — place manually or raise maxInputBytes`,
    );
    return { ok: false, label, reason: "too_large", bytes: stIn.size };
  }
  try {
    const doc = await io.read(src);
    const steps = [weld(), prune(), dedup()];
    try {
      steps.push(quantize());
    } catch {
      /* optional */
    }
    await doc.transform(...steps);
    await doc.transform(prune(), dedup());
    await io.write(dest, doc);
    const bytes = fs.statSync(dest).size;
    console.log(`[ok] ${label} → ${path.relative(ROOT, dest)} (${mb(bytes)})`);
    return { ok: true, label, dest, bytes };
  } catch (e) {
    console.warn(`[fail] ${label}: ${e.message}`);
    // fallback: raw copy
    try {
      fs.copyFileSync(src, dest);
      const bytes = fs.statSync(dest).size;
      console.log(`[copy] ${label} → ${path.relative(ROOT, dest)} (${mb(bytes)})`);
      return { ok: true, label, dest, bytes, raw: true };
    } catch (e2) {
      console.warn(`[fail-copy] ${label}: ${e2.message}`);
      return { ok: false, label, reason: e.message };
    }
  }
}

function runNode(scriptRel) {
  const script = path.join(ROOT, scriptRel);
  if (!exists(script)) {
    console.warn(`[skip-script] ${scriptRel}`);
    return false;
  }
  console.log(`\n=== run ${scriptRel} ===`);
  const r = spawnSync(process.execPath, [script], {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
  });
  return r.status === 0;
}

// --- 1) Core home + watercraft (existing scripts) ---
runNode("scripts/process_pirate_island.mjs");
runNode("scripts/process_island_fleet.mjs");

// Re-try upgraded raft with lower fidelity if still huge (>12MB)
const upgradedDest = path.join(OUT, "upgraded_raft.glb");
if (exists(upgradedDest) && fs.statSync(upgradedDest).size > 12 * 1024 * 1024) {
  console.log("\n=== re-optimize oversized upgraded_raft ===");
  await bakeCopy(
    path.join(DOCS, "upgradedraft.glb"),
    upgradedDest,
    "upgraded_raft_reopt",
    { maxInputBytes: 60 * 1024 * 1024 },
  );
}

// --- 2) Nine ocean sectors (modular shells for world map / sail graph) ---
/** @type {{ id: string; file: string; role: string; outDir: string; outName: string }[]} */
const SECTORS = [
  {
    id: "s1_home_reef",
    file: "small_island.glb",
    role: "home_adjacent",
    outDir: SECTOR_OUT,
    outName: "sector_01_home_reef.glb",
  },
  {
    id: "s2_tropical",
    file: "low_poly_tropical_island_pack__free_download.glb",
    role: "tropical",
    outDir: SECTOR_OUT,
    outName: "sector_02_tropical.glb",
  },
  {
    id: "s3_lowpoly",
    file: "lowpoly_island.glb",
    role: "exploration",
    outDir: SECTOR_OUT,
    outName: "sector_03_lowpoly.glb",
  },
  {
    id: "s4_docks",
    file: "free_lowpoly_wooden_docks_vol.3_asset_pack.glb",
    role: "trade_dock",
    outDir: SECTOR_OUT,
    outName: "sector_04_docks.glb",
  },
  {
    id: "s5_terrain",
    file: "free_pack_-_modular_terrain.glb",
    role: "modular_terrain",
    outDir: SECTOR_OUT,
    outName: "sector_05_terrain.glb",
  },
  {
    id: "s6_beach",
    file: "ssb3_beach_map.glb",
    role: "beach",
    outDir: SECTOR_OUT,
    outName: "sector_06_beach.glb",
  },
  {
    id: "s7_village",
    file: "small_time_town__village_asset_pack.glb",
    role: "settlement",
    outDir: SECTOR_OUT,
    outName: "sector_07_village.glb",
  },
  {
    id: "s8_skycastle",
    file: "skycastle.glb",
    role: "fortress",
    outDir: SECTOR_OUT,
    outName: "sector_08_skycastle.glb",
  },
  {
    id: "s9_castle_town",
    file: "castle_town.glb",
    role: "capital_edge",
    outDir: SECTOR_OUT,
    outName: "sector_09_castle_town.glb",
  },
];

console.log("\n=== 9 sectors ===");
const sectorResults = [];
for (const s of SECTORS) {
  const r = await bakeCopy(
    path.join(DOCS, s.file),
    path.join(s.outDir, s.outName),
    s.id,
    { maxInputBytes: 48 * 1024 * 1024 },
  );
  sectorResults.push({ ...s, ...r });
}

// --- 3) Lobby hub (prefer a DISTINCT source from sector_01 to avoid MD5 twins) ---
console.log("\n=== lobby ===");
const lobbyResults = [];
const lobbyHubSrc = [
  "lobby_island.glb",
  "islands_pack.glb",
  "lowpoly_island.glb",
  "small_island.glb",
].map((f) => path.join(DOCS, f)).find((p) => exists(p));
lobbyResults.push(
  await bakeCopy(
    lobbyHubSrc || path.join(DOCS, "small_island.glb"),
    path.join(LOBBY_OUT, "lobby_hub_island.glb"),
    "lobby_hub",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
lobbyResults.push(
  await bakeCopy(
    path.join(DOCS, "free_lowpoly_wooden_docks_vol.3_asset_pack.glb"),
    path.join(LOBBY_OUT, "lobby_docks.glb"),
    "lobby_docks",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);

// --- 4) Events + instances + reward shells ---
console.log("\n=== events / instances ===");
const eventResults = [];
eventResults.push(
  await bakeCopy(
    path.join(DOCS, "ssb3_beach_map.glb"),
    path.join(EVENT_OUT, "event_beach_skirmish.glb"),
    "event_beach",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
eventResults.push(
  await bakeCopy(
    path.join(DOCS, "skycastle.glb"),
    path.join(EVENT_OUT, "event_sky_fort.glb"),
    "event_sky_fort",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
eventResults.push(
  await bakeCopy(
    path.join(DOCS, "lowpoly_island.glb"),
    path.join(INSTANCE_OUT, "instance_dungeon_isle.glb"),
    "instance_dungeon_isle",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
eventResults.push(
  await bakeCopy(
    path.join(DOCS, "the_raft.glb"),
    path.join(INSTANCE_OUT, "instance_raft_encounter.glb"),
    "instance_raft",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
// Reward / sink — use distinct sources when available (avoid sector MD5 twins)
const rewardSrc = [
  "reward_island.glb",
  "low_poly_tropical_island_pack__free_download.glb",
].map((f) => path.join(DOCS, f)).find((p) => exists(p));
eventResults.push(
  await bakeCopy(
    rewardSrc || path.join(DOCS, "low_poly_tropical_island_pack__free_download.glb"),
    path.join(EVENT_OUT, "reward_tropical_rich.glb"),
    "reward_tropical",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);
const sinkSrc = [
  "salvage_isle.glb",
  "the_raft.glb",
  "castle_town.glb",
].map((f) => path.join(DOCS, f)).find((p) => exists(p));
eventResults.push(
  await bakeCopy(
    sinkSrc || path.join(DOCS, "castle_town.glb"),
    path.join(EVENT_OUT, "sink_salvage_isle.glb"),
    "sink_salvage",
    { maxInputBytes: 48 * 1024 * 1024 },
  ),
);

// --- 5) Manifest JSON for runtime / map templates ---
const manifest = {
  generatedAt: new Date().toISOString(),
  outRoot: "assets/islands",
  home: {
    pirate_test_island: "islands/pirate_test_island.glb",
    home_raft: "islands/home_raft.glb",
    dock_boat: "islands/dock_boat.glb",
    upgraded_raft: "islands/upgraded_raft.glb",
    tropical_practice_island: "islands/tropical_practice_island.glb",
  },
  sectors: SECTORS.map((s, i) => ({
    index: i + 1,
    id: s.id,
    role: s.role,
    path: `islands/sectors/${s.outName}`,
    baked: sectorResults[i]?.ok === true,
    bytes: sectorResults[i]?.bytes ?? 0,
  })),
  lobby: [
    { id: "lobby_hub", path: "islands/lobby/lobby_hub_island.glb" },
    { id: "lobby_docks", path: "islands/lobby/lobby_docks.glb" },
  ],
  events: [
    { id: "event_beach_skirmish", path: "islands/events/event_beach_skirmish.glb" },
    { id: "event_sky_fort", path: "islands/events/event_sky_fort.glb" },
    { id: "reward_tropical_rich", path: "islands/events/reward_tropical_rich.glb" },
    { id: "sink_salvage_isle", path: "islands/events/sink_salvage_isle.glb" },
  ],
  instances: [
    {
      id: "instance_dungeon_isle",
      path: "islands/instances/instance_dungeon_isle.glb",
    },
    {
      id: "instance_raft_encounter",
      path: "islands/instances/instance_raft_encounter.glb",
    },
  ],
};

const manifestPath = path.join(OUT, "world_fleet_manifest.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log("\n=== manifest ===");
console.log(manifestPath);

const okSectors = sectorResults.filter((r) => r.ok).length;
const okEvents = eventResults.filter((r) => r.ok).length;
console.log(
  JSON.stringify(
    {
      sectorsOk: `${okSectors}/${SECTORS.length}`,
      lobbyOk: lobbyResults.filter((r) => r.ok).length,
      eventsInstancesOk: okEvents,
      manifest: path.relative(ROOT, manifestPath),
    },
    null,
    2,
  ),
);

// Completeness + SI scale deploy stamp (used by cache bust + production gate)
const stampScript = path.join(__dirname, "write_world_deploy_stamp.mjs");
const stampRun = spawnSync(process.execPath, [stampScript], {
  cwd: ROOT,
  stdio: "inherit",
});
if (stampRun.status !== 0) {
  console.warn("write_world_deploy_stamp exited", stampRun.status);
}

// MD5 uniqueness gate for island shells.
// Default: hard-fail (exit 1) so CI / process-world-fleet never ships twins.
// Soft mode: MD5_SOFT=1 or --soft-md5 keeps warn-only for local iteration.
function md5file(p) {
  try {
    return crypto.createHash("md5").update(fs.readFileSync(p)).digest("hex");
  } catch {
    return null;
  }
}
const allGlbs = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (name.endsWith(".glb")) allGlbs.push(p);
  }
}
walk(OUT);
const byHash = new Map();
for (const p of allGlbs) {
  const h = md5file(p);
  if (!h) continue;
  if (!byHash.has(h)) byHash.set(h, []);
  byHash.get(h).push(path.relative(OUT, p));
}
const dups = [...byHash.entries()].filter(([, list]) => list.length > 1);
const softMd5 =
  process.env.MD5_SOFT === "1" || process.argv.includes("--soft-md5");
if (dups.length) {
  const log = softMd5 ? console.warn : console.error;
  log("\n[fail] DUPLICATE shell MD5s (maps will look identical):");
  for (const [h, list] of dups) {
    log(" ", h.slice(0, 8), "→", list.join(" | "));
  }
  log(
    "Fix: give each role a unique Documents/*.glb source and re-run process-world-fleet.",
  );
  log("Soft override: MD5_SOFT=1 or --soft-md5");
  if (!softMd5) {
    process.exitCode = 1;
  }
} else {
  console.log("\n[ok] all island shells have unique content hashes");
}

console.log("\nworld fleet bake complete.");
if (process.exitCode === 1) {
  console.error("world fleet bake FAILED uniqueness gate.");
  process.exit(1);
}
