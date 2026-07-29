# Mine-Loader fleet deploy (no Replit)

**GitHub SSOT:** https://github.com/MolochDaGod/mine-loader  
**World production / Open promote:** [WORLD_PRODUCTION.md](./WORLD_PRODUCTION.md)  
**Cache + complete scaled worlds:** [WORLD_CACHE_AND_DEPLOY.md](./WORLD_CACHE_AND_DEPLOY.md)  
**Open contract:** gameopen `docs/MINE_LOADER_SSOT.md`

Canonical self-host still works via Docker Compose — see [SELF_HOSTING.md](../SELF_HOSTING.md).  
This doc is the **Grudge Studio fleet** path:

| Layer | Host | Role |
|-------|------|------|
| **Static SPA** | **Vercel** | `artifacts/voxelcraft` → `mine-loader.vercel.app` |
| **API + world WS** | **Railway** | `@workspace/api-server` + **Postgres** (1 replica) |
| **Edge domain** | **Cloudflare Worker** | `mine.grudge-studio.com` → Vercel |
| **Optional assets** | **R2** | `OBJECT_STORAGE_PUBLIC_URL` for block icons |

**Do not use Replit Publish** for production.  
**Git source of truth:** [github.com/MolochDaGod/mine-loader](https://github.com/MolochDaGod/mine-loader) · branch **`main` only**.  
Overview + fleet links: root [README.md](../README.md).

---

## Architecture

```
Browser
  └─ https://mine.grudge-studio.com          (Cloudflare Worker)
        └─ https://mine-loader.vercel.app    (static game)
              ├─ /assets/*              static files
              ├─ /api/auth/*            → id.grudge-studio.com
              ├─ /api/characters*       → Builder Railway (Postgres heroes)
              ├─ /api/account|wallet*   → Builder Railway
              ├─ /api/objectstore/*     → ObjectStore (D1 catalogs)
              └─ /api/*                 → Mine-Loader Railway (worlds + WS)
                                           └─ Realms Postgres (1 replica)
```

Same **satellite rewrite** pattern as `open.grudge-studio.com` → gameopen.  
**Do not** fold Builder characters into Realms Postgres — see [AUTH_GRUDGE.md](./AUTH_GRUDGE.md).

**Critical:** run **exactly one** API replica — the world is authoritative **in memory** and flushes to Postgres.

---

## 0. Package a local release zip (optional)

```bash
# from repo root
node scripts/package-local-release.mjs
# → dist-release/mine-loader-YYYYMMDD.zip
```

Extract on any machine and continue from step 1.

---

## 1. GitHub (source of truth off Replit)

```bash
git clone https://github.com/MolochDaGod/mine-loader.git
cd mine-loader
git checkout main
git pull --rebase origin main
# deploy only from origin/main — no long-lived side branches on production
```

---

## 2. Railway — API + Postgres

1. [railway.app](https://railway.app) → **New project** → **Deploy from GitHub** → `MolochDaGod/mine-loader`
2. **Add Postgres** plugin (injects `DATABASE_URL`)
3. Service settings:
   - **Dockerfile path:** `Dockerfile.api`  
     (or monorepo `Dockerfile` with target **`api`**)
   - **Start command:** `node --enable-source-maps dist/index.mjs` (default in image)
4. Variables:

| Name | Value |
|------|--------|
| `PORT` | `8080` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | *(from Postgres)* |
| `LOG_LEVEL` | `info` |
| `GRUDGE_API_BASE` | `https://grudge-api-production-0d46.up.railway.app` (JWT verify `/api/auth/me`; falls back to id) |
| `OBJECT_STORAGE_PUBLIC_URL` | `https://assets.grudge-studio.com` (Codex block icons) |
| `PUBLIC_API_URL` | optional — advertised on `GET /api/ssot` |
| `ASSET_CDN_BASE_URL` | optional 3D CDN root |

5. **Replicas: 1** only  
6. Generate public domain, e.g. `mine-loader-api-production.up.railway.app`  
7. Smoke:

```bash
curl https://<railway-host>/api/healthz
curl "https://<railway-host>/api/blocks?limit=1"
```

### Schema migrate (first boot)

If blocks are empty, run once against the Railway DB:

```bash
# Local with Railway CLI linked:
railway run pnpm --filter @workspace/db run push-force
```

Or temporary one-off service: same image, command  
`pnpm --filter @workspace/db run push-force` with `DATABASE_URL` set.

The API also **self-seeds** the block catalog on boot when tables exist.

---

## 3. Vercel — static client

1. Import `MolochDaGod/mine-loader` in Vercel  
2. **Root directory:** monorepo root (`.`)  
3. Uses root **`vercel.json`**:
   - Build: `node scripts/vercel-build.mjs`
   - Output: `artifacts/voxelcraft/dist/public`
   - Install: `pnpm install --frozen-lockfile`
4. **Update rewrite** in `vercel.json` to your Railway host:

```json
{
  "source": "/api/:path*",
  "destination": "https://YOUR-RAILWAY-HOST/api/:path*"
}
```

5. Deploy:

```bash
# CLI (from repo root, after railway host is known)
npx vercel link
npx vercel --prod
```

6. Smoke:

```bash
curl -I https://mine-loader.vercel.app/
curl https://mine-loader.vercel.app/api/healthz
curl "https://mine-loader.vercel.app/api/blocks?limit=1"
```

Hash routes: `/#/defs`, `/#/play`, `/#/lobby` — also path redirects in `main.tsx`.

---

## 4. Cloudflare — `mine.grudge-studio.com`

```bash
cd infra/cloudflare/mine
npx wrangler login   # once
npx wrangler deploy
```

Optional origin override:

```bash
npx wrangler secret put MINE_ORIGIN_HOST
# enter: mine-loader.vercel.app
```

DNS: Worker `custom_domain` on `mine.grudge-studio.com` (zone must be on the same CF account).

Smoke:

```bash
curl -I https://mine.grudge-studio.com/
curl https://mine.grudge-studio.com/api/healthz
curl "https://mine.grudge-studio.com/api/blocks?limit=1"
```

---

## 5. Point fleet consumers off Replit

### gameopen (`open.grudge-studio.com`)

In `gameopen/vercel.json`, change:

```json
"destination": "https://mine-loader.replit.app/api/blocks"
```

to:

```json
"destination": "https://mine.grudge-studio.com/api/blocks"
```

(or same-origin if Open proxies blocks itself).

### Docs / env

- Codex UI: `https://mine.grudge-studio.com/#/defs`
- Catalog API: `https://mine.grudge-studio.com/api/blocks`

---

## 6. Local dev (no Replit)

```bash
# Terminal A — Postgres (docker) + migrate
docker compose up -d db
# wait healthy, then:
set DATABASE_URL=postgres://voxel:change-me@localhost:5432/voxel
pnpm --filter @workspace/db run push

# Terminal B — API
set PORT=8080
set DATABASE_URL=postgres://voxel:change-me@localhost:5432/voxel
pnpm --filter @workspace/api-server run dev

# Terminal C — client
set PORT=5173
set BASE_PATH=/
pnpm --filter @workspace/voxelcraft run dev
```

Point browser at `http://localhost:5173`. Proxy `/api` via Vite if needed, or hit API on `:8080`.

---

## 7. Environment matrix

| Variable | Vercel | Railway API | Notes |
|----------|--------|-------------|--------|
| `BASE_PATH` | `/` (build) | — | Required by Vite |
| `PORT` | build only | `8080` | Railway sets public port |
| `DATABASE_URL` | — | **required** | Postgres |
| `VITE_GRUDGE_ID_URL` | optional | — | default id.grudge-studio.com |
| `OBJECT_STORAGE_PUBLIC_URL` | — | preferred `https://assets.grudge-studio.com` | Codex icons |
| `PUBLIC_API_URL` | — | optional | `/api/ssot` advertisement |
| `ASSET_CDN_BASE_URL` | — | optional | 3D model CDN |

---

## 8. Troubleshooting

| Symptom | Check |
|---------|--------|
| SPA loads, `/api/*` 502 | Railway host in `vercel.json`; API healthz; CORS not needed (same origin via rewrite) |
| WS multiplayer fails | Vercel rewrite must pass WebSocket; prefer Worker → Vercel → Railway chain; confirm `/api/world` on Railway |
| Empty Codex blocks | Run DB migrate + API seed; `GET /api/blocks` |
| World resets | More than 1 API replica, or ephemeral disk without Postgres |
| Build fails on Replit plugins | Production build skips cartographer when `REPL_ID` unset; `runtime-error-modal` stays as dep |

---

## 9. Related

| Resource | Link |
|----------|------|
| README (fleet links) | [README.md](../README.md) |
| Self-host Docker | [SELF_HOSTING.md](../SELF_HOSTING.md) |
| Block id contract | [gameopen VOXEL_CANONICAL.md](https://github.com/MolochDaGod/gameopen/blob/main/docs/VOXEL_CANONICAL.md) |
| VoxGrudge open world | [voxgrudge.vercel.app](https://voxgrudge.vercel.app) · [repo](https://github.com/MolochDaGod/voxgrudge) |
| Game Open | [open.grudge-studio.com](https://open.grudge-studio.com) · [repo](https://github.com/MolochDaGod/gameopen) |
| Voxel Realms agents platform | [MolochDaGod/voxel-realms](https://github.com/MolochDaGod/voxel-realms) |
| Grudge ID | [id.grudge-studio.com](https://id.grudge-studio.com) |
| Assets CDN | [assets.grudge-studio.com](https://assets.grudge-studio.com) |
| Studio portal | [grudge-studio.com](https://grudge-studio.com) |

