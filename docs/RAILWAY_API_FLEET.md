# Mine-Loader API on Railway — fleet identity wiring

**Service:** `mine-loader-api`  
**Public URL:** https://mine-loader-api-production.up.railway.app  
**Project:** `mine-loader` (Railway)

> Dashboard service IDs can change; prefer name `mine-loader-api` + public domain.

## Split of databases (intentional)

| Data | Store | Host |
|------|--------|------|
| **Login / JWT** | Grudge ID | `id.grudge-studio.com` → Railway `grudge-api` |
| **Characters / bag / wallet** | Builder Postgres | `grudge-api-production-0d46.up.railway.app` |
| **Worlds / blocks / lobby / players cache** | Mine-Loader Postgres | This service `DATABASE_URL` |

`players.id` = Grudge user id (upsert on every authenticated Realms call).  
**Do not** put character inventory or profession XP in Mine-Loader Postgres.

## Required env (production)

```
PORT=8080
NODE_ENV=production
DATABASE_URL=…                 # Railway Postgres plugin (worlds)
GRUDGE_ID_URL=https://id.grudge-studio.com
GRUDGE_API_BASE=https://id.grudge-studio.com
GRUDGE_BUILDER_API=https://grudge-api-production-0d46.up.railway.app
GRUDGE_GAME_DATA=https://grudge-api-production-0d46.up.railway.app
PUBLIC_API_URL=https://mine-loader-api-production.up.railway.app
PUBLIC_SPA_URL=https://mine-loader.vercel.app
PUBLIC_EDGE_URL=https://mine.grudge-studio.com
# Optional — same secrets as grudge-api for local JWT verify (faster, no hop)
SESSION_SECRET=…               # match grudge-api
JWT_SECRET=…                   # match grudge-api
```

## Token path (browser)

```
1. Login  →  id.grudge-studio.com/login?redirect_uri=<spa>
2. Return →  sso_token (session JWT) on SPA
3. SPA stores fleet keys: grudge_auth_token, sso_token, …
4. Realms API calls:
     Authorization: Bearer <sso_token>
     → GET /api/me              (requireAuth → verify via id /api/auth/me)
     → GET /api/lobby/worlds    (same)
5. Characters (shared DB):
     GET /api/characters        (fleetProxy → Builder)  OR  absolute Builder URL
```

## API routes

| Path | Auth | Backend |
|------|------|---------|
| `/api/healthz` | no | local |
| `/api/ssot` | no | local (advertises fleet map) |
| `/api/me` | Bearer | local players upsert after id verify |
| `/api/lobby/*` | Bearer | local Realms DB |
| `/api/blocks`, `/api/definitions` | no/public | local Codex |
| `/api/auth/*` | proxy | **id.grudge-studio.com** |
| `/api/characters*`, `/api/account/*`, `/api/wallet*` | proxy | **Builder Railway** |
| `/api/account/recipes` | Bearer | **Builder** — account learned book |
| `/api/play/craft-check` | Bearer | local + Builder book + world ban |
| `/api/lobby/worlds/:id/rules` | Bearer | world `scene.rules.bannedRecipeIds` |

## Deploy

```bash
cd mine-loader
railway link --project mine-loader --environment production --service mine-loader-api
railway up --service mine-loader-api --detach
# or GitHub auto-deploy from main with Dockerfile.api
```

## Smoke

```bash
curl -s https://mine-loader-api-production.up.railway.app/api/healthz
curl -s https://mine-loader-api-production.up.railway.app/api/ssot | head
curl -s -o NUL -w "%{http_code}\n" https://mine-loader-api-production.up.railway.app/api/me
# 401 without token

curl -s -o NUL -w "%{http_code}\n" \
  -H "Authorization: Bearer $SSO_TOKEN" \
  https://mine-loader-api-production.up.railway.app/api/me
# 200 with valid id session JWT
```
