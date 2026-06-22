---
name: Public asset distribution API
description: The read-only /api/assets endpoints + the shared asset-catalog lib that backs them.
---

# Public asset distribution API

Outside-developer-facing, **read-only, no-auth** API to discover/fetch the game's
distributable assets (block icons, models, tools/weapons) + metadata. Lives as
public routes on the existing api-server under `/api/assets` (list/filter, single,
manifest, category zip pack, license), isolated from game/internal routes,
OpenAPI-first + output-validated with generated Zod. Access is rate-limited, not
key-gated. Asset use is governed by a **placeholder** Grudge asset license.

## Source-of-truth split
- The six model/tool/weapon catalogs (CHARACTERS/PROPS/ANIMALS/CREATURES/TOOLS/
  WEAPONS) + ModelDef/findModelDef now live in the shared `@workspace/asset-catalog`
  lib. The voxelcraft engine's `modelLibrary.ts` **re-exports** them (keeps all
  engine/UI imports working) and keeps only the THREE-dependent loaders/ASSET_BASE.
- Blocks are NOT in that lib — they come from the `blocks` Postgres table.
- The API merges both streams. CREATURES map to category "creature" even though
  their ModelDef.kind is "character".

## Gotchas (non-obvious, can re-bite)
- **assetSizes.generated.json** (`lib/asset-catalog/`) is the only sizeBytes
  source — the api-server can't reliably stat the frontend's bundled assets in
  prod. Regenerate via `node lib/asset-catalog/scripts/build_asset_sizes.mjs`
  whenever files under `artifacts/voxelcraft/public/assets/` change, or new assets
  report `sizeBytes: null`.
- **Rate-limiter buckets must be namespaced by limiter, not just window.** When two
  limiters share the same window length (here JSON=120/min and pack=6/min both at
  60s), keying only on `window:ip` makes them collide — JSON traffic silently
  exhausts the pack budget (every pack call 429s). Key on a per-limiter bucket name.
- **downloadUrl** is CDN-backed: blocks via `OBJECT_STORAGE_PUBLIC_URL`, models via
  `ASSET_CDN_BASE_URL`/`VITE_ASSET_BASE_URL`; unset → falls back to the request
  origin's `/assets/...` (served by voxelcraft through the shared proxy / composite
  deploy). The zip pack reads bytes from local FS first, HTTP downloadUrl fallback.
- License placeholder lives in `lib/asset-catalog/src/license.ts` (machine copy) +
  `LICENSE-ASSETS.md` (human copy); both must be replaced with final legal terms
  before any public launch. Docs: `artifacts/api-server/PUBLIC_ASSETS.md`.
