---
name: Voxel block catalog metadata pipeline
description: How the 250-block codex metadata flows generator → TS → DB → API → engine, and what must stay in lockstep.
---

# Block catalog metadata pipeline

The 250 catalog blocks (`cat:<id>`) have rich codex metadata (uuid/job/stats/resources/rpg/mission/editor/multiplayer/ui/customCode) produced by ONE offline generator. That generator is the single source of truth for THREE downstream artifacts that must stay in lockstep:

1. `artifacts/voxelcraft/src/lib/blockCatalogMeta.ts` (`BLOCK_META` + `blockMeta(id)` which strips the `cat:` prefix) — consumed by the engine.
2. `lib/db/src/seed/*.generated.json` — the canonical DB seed (250 rows in the `blocks` table).
3. The metadata is exposed contract-first via `/api/blocks` (+ `/blocks/{slug}`), output-validated with the generated Zod schemas.

**Why:** drops + mining hardness are driven from `blockMeta` at runtime (`rollBlockDrops` handles `cat:` self-drop + flavour materials; `blockMineHits` = clamp(round(hardness/2),1,4)). The API/Codex reads the DB. If you regenerate the metadata, the TS file changes immediately but the **DB will serve stale rows until you re-run the seed** (`pnpm --filter @workspace/db run seed:blocks`, after `push` if the schema changed).

**How to apply:** after editing the generator and regenerating, ALWAYS re-seed the dev DB, then the Publish flow diffs dev→prod. Block icons are real sliced PNGs served from Cloudflare R2 (`assets.grudge-studio.com/block-icons/<slug>.png`); the API builds `imageUrl` from `OBJECT_STORAGE_PUBLIC_URL`, and the Codex `<img>` falls back to the bundled local icon on error. Uploads to R2 were done via the Cloudflare REST API (no `@aws-sdk/client-s3` dependency — do not re-add it).
