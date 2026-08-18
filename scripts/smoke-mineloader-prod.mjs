/**
 * Production smoke: mineloader.grudge-studio.com
 * APIs, codex definitions, assets/icons, health, lobby auth gate.
 *
 *   node scripts/smoke-mineloader-prod.mjs
 */
const BASE =
  process.env.MINELOADER_URL?.replace(/\/+$/, "") ||
  "https://mineloader.grudge-studio.com";

const checks = [];

async function check(name, fn) {
  try {
    const detail = await fn();
    checks.push({ name, ok: true, detail });
    console.log(`OK   ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (e) {
    checks.push({ name, ok: false, detail: e.message || String(e) });
    console.log(`FAIL ${name} — ${e.message || e}`);
  }
}

async function getJson(path, opts = {}) {
  const r = await fetch(`${BASE}${path}`, {
    headers: { Accept: "application/json", ...(opts.headers || {}) },
    redirect: "follow",
  });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: r.status, json, text, headers: r.headers };
}

console.log(`\nMine-Loader prod smoke → ${BASE}\n`);

await check("SPA root", async () => {
  const r = await fetch(`${BASE}/`);
  if (!r.ok) throw new Error(`status ${r.status}`);
  const edge = r.headers.get("x-grudge-edge") || "";
  return `edge=${edge || "(none)"}`;
});

const CDN = "https://assets.grudge-studio.com";
const R2_SEED_KEYS = [
  "models/voxel/minecraft/blocks/grass_block.glb",
  "models/voxel/minecraft/blocks/oak_log.glb",
  "models/voxel/minecraft/blocks/iron_ore.glb",
  "models/islands/world-fleet/home_raft.glb",
  "models/islands/world-fleet/pirate_test_island.glb",
  "models/islands/world-fleet/glowstone_mountain.glb",
  "models/islands/world-fleet/sectors/sector_02_tropical.glb",
  "models/islands/world-fleet/sectors/sector_08_skycastle.glb",
  "models/world/kenney/nature-kit/tree_oak.glb",
  "models/mineloader/characters/bandits/bandit_thug.glb",
];

await check("R2 seed/prefab keys", async () => {
  const missing = [];
  for (const key of R2_SEED_KEYS) {
    const r = await fetch(`${CDN}/${key}`, { method: "HEAD" });
    if (!r.ok) missing.push(`${r.status}:${key}`);
  }
  if (missing.length) throw new Error(missing.join(" | "));
  return `${R2_SEED_KEYS.length} HEAD 200`;
});

await check("seed-deployments.json MC prefabs", async () => {
  const { status, json } = await getJson("/seed-deployments.json");
  if (status !== 200) throw new Error(`status ${status}`);
  const ids = (json?.deployments ?? []).map((d) => d.id);
  for (const id of ["mc-survival-plains", "mc-mine-rail", "mc-coastal-drowned"]) {
    if (!ids.includes(id)) throw new Error(`missing ${id}`);
  }
  return `${ids.length} deployments`;
});

await check("era roster gates", async () => {
  const eras = ["voxel", "warlords", "nexus", "armada"];
  const codes = [];
  for (const era of eras) {
    const { status } = await getJson(`/api/characters?era=${era}`);
    if (status !== 401 && status !== 403) throw new Error(`${era} ${status}`);
    codes.push(`${era}:${status}`);
  }
  return codes.join(" ");
});

await check("uuid generate gated", async () => {
  const r = await fetch("https://grudge-api-production-0d46.up.railway.app/api/uuid/generate", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ slot: "MainHand", itemId: 1 }),
  });
  if (r.status !== 401 && r.status !== 403) {
    throw new Error(`uuid/generate expected 401/403, got ${r.status}`);
  }
  return String(r.status);
});

await check("api/ssot recipe endpoints", async () => {
  const { status, json } = await getJson("/api/ssot");
  if (status !== 200) throw new Error(`status ${status}`);
  const rest = json?.rest || json?.api || json;
  const book = rest?.playRecipeBook || json?.rest?.playRecipeBook;
  const checkUrl = rest?.playCraftCheck || json?.rest?.playCraftCheck;
  const acct = rest?.accountRecipes || json?.rest?.accountRecipes;
  if (!book || !checkUrl || !acct) {
    throw new Error("ssot missing playRecipeBook / playCraftCheck / accountRecipes");
  }
  return "book+check+account";
});

await check("api/account/recipes (auth gate)", async () => {
  const { status } = await getJson("/api/account/recipes");
  if (status !== 401 && status !== 403) {
    throw new Error(`expected 401/403, got ${status}`);
  }
  return String(status);
});

await check("api/play/craft-check (auth gate)", async () => {
  const r = await fetch(`${BASE}/api/play/craft-check`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ recipeId: "sticks" }),
  });
  if (r.status !== 401 && r.status !== 403) {
    throw new Error(`expected 401/403, got ${r.status}`);
  }
  return String(r.status);
});

await check("api/healthz", async () => {
  const { status, json } = await getJson("/api/healthz");
  if (status !== 200) throw new Error(`status ${status}`);
  if (json?.status !== "ok") throw new Error(JSON.stringify(json));
  return "ok";
});

await check("api/blocks (codex blocks + custom icons)", async () => {
  const { status, json } = await getJson("/api/blocks?limit=20");
  if (status !== 200) throw new Error(`status ${status}`);
  if (!Array.isArray(json?.blocks) || !json.blocks.length) {
    throw new Error("no blocks returned");
  }
  const cats = json.categories?.length ?? 0;
  return `${json.blocks.length} blocks, ${cats} categories`;
});

await check("api/definitions (codex categories)", async () => {
  const { status, json } = await getJson("/api/definitions");
  if (status !== 200) throw new Error(`status ${status}`);
  const cats = json?.categories;
  if (!Array.isArray(cats) || cats.length < 3) {
    throw new Error("definitions incomplete");
  }
  const names = cats.slice(0, 5).map((c) => c.name || c.id).join(", ");
  return `${cats.length} categories (${names}…)`;
});

await check("api/assets (icons downloadUrl)", async () => {
  const { status, json } = await getJson("/api/assets?limit=8");
  if (status !== 200) throw new Error(`status ${status}`);
  const assets = json?.assets;
  if (!Array.isArray(assets) || !assets.length) throw new Error("no assets");
  const withUrl = assets.filter((a) => a.downloadUrl || a.relPath);
  if (!withUrl.length) throw new Error("assets missing downloadUrl/relPath");
  // probe first icon
  const url = withUrl[0].downloadUrl;
  if (url) {
    const ir = await fetch(url, { method: "HEAD" });
    if (!ir.ok && ir.status !== 403) {
      // R2 may 403 HEAD; try GET range
      const g = await fetch(url);
      if (!g.ok) throw new Error(`icon fetch ${g.status} ${url}`);
    }
  }
  return `${assets.length} assets, sample ${withUrl[0].name || withUrl[0].id}`;
});

await check("api/lobby/worlds (auth gate)", async () => {
  const { status, json } = await getJson("/api/lobby/worlds");
  if (status !== 401) throw new Error(`expected 401 got ${status}`);
  return "401 without token (expected)";
});

await check("api/characters (fleet rewrite gate)", async () => {
  const { status } = await getJson("/api/characters");
  if (status !== 401 && status !== 403) {
    throw new Error(`expected 401/403 got ${status}`);
  }
  return `${status} without token (rewrite live)`;
});

await check("api/me (auth gate)", async () => {
  const { status } = await getJson("/api/me");
  if (status !== 401) throw new Error(`expected 401 got ${status}`);
  return "401 without token";
});

await check("hash routes SPA fallback", async () => {
  for (const h of ["/#/lobby", "/#/play", "/#/defs", "/#/setup"]) {
    const r = await fetch(`${BASE}${h}`);
    if (!r.ok) throw new Error(`${h} → ${r.status}`);
  }
  return "lobby play defs setup";
});

await check("rascals seed API (map generate)", async () => {
  const { status, json, text } = await getJson(
    "/api/worlds/rascals/catalog",
  );
  if (status === 404) {
    throw new Error(
      "NOT DEPLOYED on Railway yet — local code has rascals expand; redeploy api-server",
    );
  }
  if (status !== 200) throw new Error(`status ${status} ${text.slice(0, 80)}`);
  return `catalog ok islands=${json?.islands?.length ?? "?"}`;
});

const failed = checks.filter((c) => !c.ok);
console.log(
  `\n——— summary: ${checks.length - failed.length}/${checks.length} passed ———\n`,
);
if (failed.length) {
  console.log("Failures:");
  for (const f of failed) console.log(`  • ${f.name}: ${f.detail}`);
  process.exitCode = 1;
} else {
  console.log("All production checks passed.");
}
