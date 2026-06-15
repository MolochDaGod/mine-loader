/**
 * CLI entry: seed / refresh the `blocks` table from the canonical generated
 * catalog (blockCatalog.generated.json). Idempotent — upserts by primary key so
 * re-running refreshes metadata without creating duplicates.
 * Run with: `pnpm --filter @workspace/db run seed:blocks`
 *
 * The actual upsert logic lives in ./blockCatalog so the api-server can reuse it
 * for the idempotent boot-time seed.
 */
import { pool } from "../index";
import { seedBlockCatalog } from "./blockCatalog";

async function main() {
  const { upserted, count } = await seedBlockCatalog();
  console.log(`seeded/updated ${upserted} blocks; table now has ${count} rows`);
  await pool.end();
}

main().catch((err) => {
  console.error("seed failed", err);
  process.exit(1);
});
