# Nexus-era Voxel SSOT — Mine-Loader

**Era:** Nexus  
**Domain:** All Grudge **voxel** games (Mine-Loader / Voxel Realms, VoxGrudge, Open voxel zones, future voxel titles).

Mine-Loader is the **source of truth** for:

| Concern | Owner | Host |
|---------|--------|------|
| **Codex block catalog** (250 placeable blocks) | Mine-Loader Postgres `blocks` | Railway API |
| **3D / icon asset distribution API** | `@workspace/asset-catalog` + `/api/assets` | Railway API |
| **Seed + MC-chunk world protocol** | `chunkWorld/*`, `docs/SEED_WORLD_CHUNKS.md` | SPA + API |
| **Persistent Realms lobby / world WS** | Railway in-memory + Postgres flush | **1 replica only** |
| Characters / account bag / wallet | **Builder** Postgres | `grudge-api-production` |
| Identity JWT | **Grudge ID** | `id.grudge-studio.com` |
| Binary CDN (optional icons) | R2 | `assets.grudge-studio.com` |

Do **not** fork the block catalog into VoxGrudge or Open. Consume REST or same-origin rewrites.

---

## Runtime stack (pinned)

| Layer | Version / package |
|-------|-------------------|
| Node | **24.x** (`engines.node`, Docker `node:24-bookworm-slim`) |
| Package manager | **pnpm 10.26.1** (`packageManager` field) |
| Three.js | **0.185.x** (pnpm catalog → `@workspace/voxelcraft`) |
| React | **19.1** (catalog) |
| Vite | **7.x** (catalog) |
| Express | **5.x** (`@workspace/api-server`) |
| Postgres | **16** + Drizzle ORM |
| Zod | **3.25** (catalog) |

---

## Public REST (Codex + fleet)

Discovery document (always current on a healthy API):

```http
GET https://mine-loader-api-production.up.railway.app/api/ssot
GET https://mine-loader.vercel.app/api/ssot   # via Vercel rewrite
```

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/api/healthz` | no | Liveness |
| GET | `/api/readyz` | no | DB readiness |
| GET | `/api/ssot` | no | This contract |
| GET | `/api/blocks` | no | Full Codex catalog |
| GET | `/api/blocks/{slug}` | no | One block |
| GET | `/api/catalog` | no | Alias → `/api/blocks` |
| GET | `/api/definitions` | no | Codex sections |
| GET | `/api/assets` | no | 3D + icon asset index |
| GET | `/api/assets/manifest` | no | Manifest |
| GET | `/api/assets/license` | no | Grudge asset license |
| POST | `/api/worlds` | no* | Share world blob (rate limited) |
| GET | `/api/worlds/{code}` | no | Fetch shared world |
| GET | `/api/lobby/worlds` | Bearer | List lobby worlds |
| POST | `/api/lobby/worlds` | Bearer | Create private world |
| GET | `/api/me` | Bearer | Upsert player profile |
| WS | `/api/ws` | session | Persistent world channel |

\*Share codes are public by design; lobby membership is authenticated.

### Placeable block id (all Nexus voxel games)

```
cat:<slug>     e.g. cat:plasma-core-block
```

Engine maps `cat:*` → Codex atlas tile. Terrain primitives stay bare ids (`stone`, `dirt`, …).

### Minecraft clone patterns (fleet)

Upstream tutorial clone: https://github.com/dgreenheck/minecraft-threejs-clone  

| Concern | Module |
|---------|--------|
| Block / biome / FPS / flow map | `artifacts/voxelcraft/src/lib/mcClonePatterns.ts` |
| Doc | `docs/FLEET_MINECRAFT_PATTERNS.md` |
| FPS view-model + FOV | `VoxelEngine` + `MC_FP_VIEW` |
| Craft (clone TODO) | `gridCraft.ts` + `recipes.ts` + `CraftingBench` |

Production does **not** fork the clone SPA — patterns land in voxelcraft + Codex.

### Seed / chunk contract

| Constant | Value |
|----------|--------|
| `MC_CHUNK_SIZE` | 16 |
| `NOISE_REF` | 1024 |
| Default `chunkIdx` | **5** → **256²** blocks = **16×16** MC chunks |

Same seed + absolute column sampling ⇒ stable terrain across window sizes.

---

## Environment (Railway API)

| Variable | Required | Default / notes |
|----------|----------|-----------------|
| `PORT` | yes | `8080` |
| `DATABASE_URL` | yes | Railway Postgres |
| `NODE_ENV` | yes | `production` |
| `GRUDGE_API_BASE` | no | `https://grudge-api-production-0d46.up.railway.app` |
| `OBJECT_STORAGE_PUBLIC_URL` | no | `https://assets.grudge-studio.com` |
| `ASSET_CDN_BASE_URL` | no | optional GLB CDN |
| `PUBLIC_API_URL` | no | advertised in `/api/ssot` |
| `PUBLIC_SPA_URL` | no | advertised in `/api/ssot` |
| `LOG_LEVEL` | no | `info` |

Identity verification uses `GRUDGE_API_BASE` then falls back to `id.grudge-studio.com` (`artifacts/api-server/src/lib/grudge.ts`).

---

## SPA rewrites (Vercel)

`vercel.json` splits fleet vs Realms:

| Prefix | Destination |
|--------|-------------|
| `/api/auth/*` | Grudge ID |
| `/api/characters`, `/api/account`, `/api/wallet` | Builder Railway |
| `/api/objectstore/*` | ObjectStore |
| **`/api/*` (rest)** | **Mine-Loader Railway** (Codex, lobby, worlds, assets) |

---

## Consumer checklist (VoxGrudge / Open / new voxel game)

1. Read **`GET /api/ssot`** once at boot (or hardcode the same hosts).
2. Load blocks from **`GET /api/blocks`** (or same-origin rewrite).
3. Place inventory as **`cat:<slug>`** for Codex blocks.
4. Do **not** copy `blockCatalogData.ts` into another repo without a sync job.
5. Use **seed + chunkIdx** from this contract for shared overworlds.
6. Characters always from **Builder** `/api/characters` with the same Grudge JWT.

---

## Deploy

See [FLEET_DEPLOY.md](./FLEET_DEPLOY.md). API: `Dockerfile.api` + Railway single replica. SPA: `node scripts/vercel-build.mjs` → `artifacts/voxelcraft/dist/public`.
