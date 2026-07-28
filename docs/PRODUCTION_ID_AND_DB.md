# Mine-Loader production — Grudge ID + databases

**SPA:** https://mine-loader.vercel.app  
**Edge:** https://mine.grudge-studio.com  
**API:** https://mine-loader-api-production.up.railway.app  
**Login:** https://id.grudge-studio.com  

---

## Two databases (do not merge)

| DB | Host | Owns |
|----|------|------|
| **Builder Postgres** | `grudge-api-production-0d46` Railway | Users, JWT, **characters**, account bag, wallet, inventory |
| **Mine-Loader Postgres** | `mine-loader` Railway Postgres | Blocks Codex, **players cache**, lobby worlds, block edits, per-world progress |

```
Browser (mine-loader.vercel.app)
  │  login → id.grudge-studio.com  (redirect_uri allowlisted)
  │  Bearer JWT
  ├─ /api/auth/*        → id.grudge-studio.com  (session / me)
  ├─ /api/characters*   → Builder Railway       (heroes)
  ├─ /api/account/*     → Builder Railway       (bag / profile)
  ├─ /api/inventory/*   → Builder Railway
  ├─ /api/wallet*       → Builder Railway
  └─ /api/*             → Mine-Loader Railway   (worlds, blocks, me, WS)
                            └─ upsert players(id = Grudge user id)
```

**Never** store fleet characters only in Mine-Loader Postgres.  
**Never** use D1 for player state.

---

## Grudge ID production requirements

| Item | Status / action |
|------|-----------------|
| Return host `mine-loader.vercel.app` | Allowlisted (`.vercel.app` + exact host) |
| Return host `mine.grudge-studio.com` | Allowlisted (`.grudge-studio.com` + exact) |
| Login `app=mine-loader` label | Auth page APP_LABELS + HOST_LABELS |
| CORS Builder API | Regex `*.vercel.app` + exact mine-loader origins |
| Client token keys | `grudge_auth_token`, `sso_token`, `grudge.token`, … |
| Same-origin rewrites | Root `vercel.json` |

Canonical client: `artifacts/voxelcraft/src/lib/grudgeAuth.ts`.

### Login URL (production)

```
https://id.grudge-studio.com/login
  ?redirect_uri=https%3A%2F%2Fmine-loader.vercel.app%2F
  &redirect=https%3A%2F%2Fmine-loader.vercel.app%2F
  &return=https%3A%2F%2Fmine-loader.vercel.app%2F
  &app=mine-loader
  &origin=https%3A%2F%2Fmine-loader.vercel.app
```

Prefer **sso_token** handoff; store under fleet token keys; call `GET /api/auth/me` then Realms `GET /api/me`.

---

## Mine-Loader Postgres schema (production)

Run against Railway service **mine-loader-api** (injects `DATABASE_URL`):

```bash
cd F:\GitHub\Mine-Loader
railway link   # if needed — project mine-loader, env production
# Prefer public proxy when running from laptop (internal host is not reachable):
# DATABASE_URL=$DATABASE_PUBLIC_URL node scripts/migrate-railway.mjs
railway run node scripts/migrate-railway.mjs
```

Creates / upgrades:

| Table | Role |
|-------|------|
| `players` | Grudge user cache + `active_character_id` + `last_seen_at` |
| `blocks` | Codex (250+ seeded on API boot) |
| `shared_worlds` | Share-code snapshots |
| `persistent_worlds` | Live lobby worlds (`main` public seed) |
| `world_block_edits` | Terrain diffs |
| `player_world_progress` | Per-player inventory/pos **in Realms world** |
| `world_members` | Private world ACL |

### Railway env (production checklist)

| Var | Value |
|-----|--------|
| `DATABASE_URL` | Postgres plugin |
| `PORT` | `8080` |
| `NODE_ENV` | `production` |
| `GRUDGE_ID_URL` | `https://id.grudge-studio.com` |
| `GRUDGE_API_BASE` | `https://id.grudge-studio.com` (or Builder for /me fallback) |
| `GRUDGE_BUILDER_API` | `https://grudge-api-production-0d46.up.railway.app` |
| `OBJECT_STORAGE_PUBLIC_URL` | `https://assets.grudge-studio.com` |
| `PUBLIC_SPA_URL` | `https://mine-loader.vercel.app` |
| `PUBLIC_EDGE_URL` | `https://mine.grudge-studio.com` |
| `PUBLIC_API_URL` | `https://mine-loader-api-production.up.railway.app` |

**Replicas: 1** only (in-memory world authority).

### Builder Postgres

No Mine-Loader-specific tables. Characters use existing `/api/characters` with eras (`warlords` / `voxel` / `nexus`). Ensure CORS + SSO allowlist redeployed after `authReturn.ts` / `cors.ts` changes.

---

## Smoke matrix

```bash
curl -s https://mine-loader-api-production.up.railway.app/api/healthz
curl -s "https://mine-loader-api-production.up.railway.app/api/blocks?limit=1"
curl -s https://mine-loader-api-production.up.railway.app/api/ssot | head -c 400

# Unauth → 401
curl -sI https://mine-loader.vercel.app/api/auth/me
curl -sI https://mine-loader.vercel.app/api/characters

# CORS
curl -sI -X OPTIONS https://grudge-api-production-0d46.up.railway.app/api/auth/me \
  -H "Origin: https://mine-loader.vercel.app" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization"
```

Browser:

1. Open https://mine-loader.vercel.app/#/login  
2. Sign in with Grudge ID → return with token  
3. Lobby shows account; characters from Builder  
4. Join world → `players` row upserted; WS authorized  

---

## Related

- [AUTH_GRUDGE.md](./AUTH_GRUDGE.md)  
- [FLEET_DEPLOY.md](./FLEET_DEPLOY.md)  
- [NEXUS_VOXEL_SSOT.md](./NEXUS_VOXEL_SSOT.md)  
- skill `grudge-game-onboarding` · `grudge-production-wiring`  
