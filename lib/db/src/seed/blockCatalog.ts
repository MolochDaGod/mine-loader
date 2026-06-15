/**
 * Canonical block-catalog seeding, shared by the CLI seed script and the
 * api-server boot path. The 250 generated records (blockCatalog.generated.json,
 * produced by build_block_metadata.mjs) are imported directly so the data is
 * inlined into the api-server bundle (esbuild) and is available at runtime
 * without a filesystem read — robust after bundling to dist/index.mjs.
 *
 * Regenerating the metadata ⇒ re-run the seed (the JSON and the live table do
 * not sync themselves). See .agents/memory/voxel-block-catalog.md.
 */
import { sql } from "drizzle-orm";
import { db } from "../index";
import { blocksTable, type InsertBlock } from "../schema";
import catalog from "./blockCatalog.generated.json" with { type: "json" };

interface GeneratedBlock {
  uuid: string;
  id: string;
  name: string;
  category: string;
  summary: string;
  job: string;
  stats: InsertBlock["stats"];
  resources: InsertBlock["resources"];
  rpg: { rarity: string; value: number; role: string; xp: number };
  mission: InsertBlock["mission"];
  editor: InsertBlock["editor"];
  multiplayer: InsertBlock["multiplayer"];
  ui: { icon: string; tint: string; category: string };
  customCode: InsertBlock["customCode"];
  tags: string[];
}

const records = catalog as unknown as GeneratedBlock[];

/** Number of blocks in the canonical catalog (used to gate the boot seed). */
export const BLOCK_SEED_COUNT = records.length;

function toRow(b: GeneratedBlock): InsertBlock {
  return {
    id: b.uuid,
    slug: b.id,
    name: b.name,
    category: b.category,
    summary: b.summary,
    job: b.job,
    role: b.rpg.role,
    rarity: b.rpg.rarity,
    value: b.rpg.value,
    hardness: b.stats.hardness,
    luminance: b.stats.luminance,
    imageKey: b.ui.icon,
    tint: b.ui.tint,
    stats: b.stats,
    resources: b.resources,
    rpg: b.rpg,
    mission: b.mission,
    editor: b.editor,
    multiplayer: b.multiplayer,
    ui: b.ui,
    customCode: b.customCode,
    tags: b.tags,
  };
}

async function tableCount(): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(blocksTable);
  return row?.count ?? 0;
}

/**
 * Upsert every catalog block (idempotent: a primary-key conflict refreshes the
 * row). Returns how many rows were upserted and the resulting table count.
 * Does NOT manage the connection pool — callers own the pool lifecycle.
 */
export async function seedBlockCatalog(): Promise<{
  upserted: number;
  count: number;
}> {
  const rows = records.map(toRow);
  for (const row of rows) {
    await db
      .insert(blocksTable)
      .values(row)
      .onConflictDoUpdate({
        target: blocksTable.id,
        set: { ...row, updatedAt: new Date() },
      });
  }
  return { upserted: rows.length, count: await tableCount() };
}

/**
 * Boot-safe, count-gated seed: if the table already holds the expected number
 * of blocks, do nothing (one cheap COUNT); otherwise seed the full catalog.
 * Self-healing for fresh or partial production databases — no manual step.
 */
export async function ensureBlockCatalog(): Promise<{
  seeded: boolean;
  count: number;
}> {
  const existing = await tableCount();
  if (existing >= BLOCK_SEED_COUNT) {
    return { seeded: false, count: existing };
  }
  const { count } = await seedBlockCatalog();
  return { seeded: true, count };
}
