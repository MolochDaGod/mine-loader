/**
 * One-shot schema bootstrap for Mine-Loader Railway Postgres.
 * Usage: DATABASE_URL=postgres://... node scripts/migrate-railway.mjs
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "package.json"));

// pnpm nests packages under .pnpm; resolve from workspace root.
let pg;
try {
  pg = require("pg");
} catch {
  pg = require(
    path.join(
      root,
      "node_modules",
      ".pnpm",
      "pg@8.22.0",
      "node_modules",
      "pg",
    ),
  );
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL required");
  process.exit(1);
}

const sql = `
CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY,
  grudge_id text,
  username text,
  display_name text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shared_worlds (
  code text PRIMARY KEY,
  name text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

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

CREATE TABLE IF NOT EXISTS world_block_edits (
  world_id text NOT NULL,
  x integer NOT NULL,
  y integer NOT NULL,
  z integer NOT NULL,
  type text,
  updated_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, x, y, z)
);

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

CREATE TABLE IF NOT EXISTS world_members (
  world_id text NOT NULL,
  player_id text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, player_id)
);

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
`;

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query(sql);
  console.log("schema ok");
  const r = await client.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`,
  );
  console.log(
    "tables:",
    r.rows.map((x) => x.table_name).join(", "),
  );
} finally {
  await client.end();
}
