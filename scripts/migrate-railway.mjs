/**
 * One-shot schema bootstrap for Mine-Loader Railway Postgres (production).
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/migrate-railway.mjs
 *   railway run node scripts/migrate-railway.mjs   # linked project
 *
 * Identity / characters stay on Builder Postgres (grudge-api-production).
 * This DB owns: blocks, players cache, shared/persistent worlds, edits, progress.
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "package.json"));

let pg;
try {
  pg = require("pg");
} catch {
  pg = require(
    path.join(root, "node_modules", ".pnpm", "pg@8.22.0", "node_modules", "pg"),
  );
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL required");
  process.exit(1);
}

const sql = `
-- ═══ Core identity cache (Grudge user id = PK; NOT character SSOT) ═══
CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY,
  grudge_id text,
  username text,
  display_name text NOT NULL,
  active_character_id text,
  last_seen_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

ALTER TABLE players ADD COLUMN IF NOT EXISTS active_character_id text;
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen_at timestamp;

CREATE INDEX IF NOT EXISTS players_grudge_id_idx ON players (grudge_id);
CREATE INDEX IF NOT EXISTS players_last_seen_idx ON players (last_seen_at);

-- ═══ Share-code snapshots ═══
CREATE TABLE IF NOT EXISTS shared_worlds (
  code text PRIMARY KEY,
  name text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

-- ═══ Live persistent worlds (lobby / WS authority) ═══
CREATE TABLE IF NOT EXISTS persistent_worlds (
  id text PRIMARY KEY,
  name text NOT NULL,
  seed integer NOT NULL,
  chunk_idx integer NOT NULL,
  tod double precision NOT NULL,
  scene jsonb NOT NULL,
  owner_id text,
  is_public boolean NOT NULL DEFAULT false,
  invite_code text UNIQUE,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS persistent_worlds_owner_idx ON persistent_worlds (owner_id);
CREATE INDEX IF NOT EXISTS persistent_worlds_public_idx ON persistent_worlds (is_public);

CREATE TABLE IF NOT EXISTS world_block_edits (
  world_id text NOT NULL,
  x integer NOT NULL,
  y integer NOT NULL,
  z integer NOT NULL,
  type text,
  updated_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, x, y, z)
);

CREATE INDEX IF NOT EXISTS world_block_edits_world_idx ON world_block_edits (world_id);

CREATE TABLE IF NOT EXISTS player_world_progress (
  player_id text NOT NULL,
  world_id text NOT NULL,
  data jsonb NOT NULL,
  pos_x double precision,
  pos_y double precision,
  pos_z double precision,
  yaw double precision,
  pitch double precision,
  updated_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, world_id)
);

CREATE INDEX IF NOT EXISTS player_world_progress_world_idx ON player_world_progress (world_id);

CREATE TABLE IF NOT EXISTS world_members (
  world_id text NOT NULL,
  player_id text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, player_id)
);

CREATE INDEX IF NOT EXISTS world_members_player_idx ON world_members (player_id);

-- ═══ Codex block catalog ═══
CREATE TABLE IF NOT EXISTS blocks (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  summary text NOT NULL,
  job text NOT NULL,
  role text NOT NULL,
  rarity text NOT NULL,
  value integer NOT NULL,
  hardness double precision NOT NULL,
  luminance integer NOT NULL,
  image_key text NOT NULL,
  tint text NOT NULL,
  stats jsonb NOT NULL,
  resources jsonb NOT NULL,
  rpg jsonb NOT NULL,
  mission jsonb NOT NULL,
  editor jsonb NOT NULL,
  multiplayer jsonb NOT NULL,
  ui jsonb NOT NULL,
  custom_code jsonb NOT NULL,
  tags jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS blocks_category_idx ON blocks (category);
CREATE INDEX IF NOT EXISTS blocks_role_idx ON blocks (role);
CREATE INDEX IF NOT EXISTS blocks_rarity_idx ON blocks (rarity);

-- ═══ Public default world (server-owned lobby room) ═══
INSERT INTO persistent_worlds (id, name, seed, chunk_idx, tod, scene, owner_id, is_public, invite_code)
VALUES (
  'main',
  'Public Realms',
  42,
  5,
  0.35,
  '{"version":1,"props":[],"npcs":[],"spawn":{"x":0,"y":80,"z":0}}'::jsonb,
  NULL,
  true,
  NULL
)
ON CONFLICT (id) DO NOTHING;
`;

const client = new pg.Client({
  connectionString: url,
  ssl: process.env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query(sql);
  console.log("schema ok (production migrate)");

  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`,
  );
  console.log(
    "tables:",
    tables.rows.map((x) => x.table_name).join(", "),
  );

  const cols = await client.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema='public' AND table_name='players' ORDER BY ordinal_position`,
  );
  console.log(
    "players columns:",
    cols.rows.map((x) => x.column_name).join(", "),
  );

  const blocks = await client.query(`SELECT count(*)::int AS n FROM blocks`);
  const worlds = await client.query(`SELECT count(*)::int AS n FROM persistent_worlds`);
  const players = await client.query(`SELECT count(*)::int AS n FROM players`);
  console.log(
    `counts: blocks=${blocks.rows[0].n} persistent_worlds=${worlds.rows[0].n} players=${players.rows[0].n}`,
  );
} finally {
  await client.end();
}
