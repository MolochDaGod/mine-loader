/**
 * Seed the `blocks` table from the canonical generated catalog
 * (blockCatalog.generated.json, produced by build_block_metadata.mjs).
 * Idempotent: upserts by primary key (uuid) so re-running refreshes metadata
 * without creating duplicates. Run with: `pnpm --filter @workspace/db run seed:blocks`
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { sql } from "drizzle-orm";
import { db, pool, blocksTable, type InsertBlock } from "../index";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(here, "blockCatalog.generated.json"), "utf8");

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

const records = JSON.parse(raw) as GeneratedBlock[];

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

async function main() {
  const rows = records.map(toRow);
  let upserted = 0;
  for (const row of rows) {
    await db
      .insert(blocksTable)
      .values(row)
      .onConflictDoUpdate({
        target: blocksTable.id,
        set: { ...row, updatedAt: new Date() },
      });
    upserted++;
  }
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(blocksTable);
  console.log(`seeded/updated ${upserted} blocks; table now has ${count} rows`);
  await pool.end();
}

main().catch((err) => {
  console.error("seed failed", err);
  process.exit(1);
});
