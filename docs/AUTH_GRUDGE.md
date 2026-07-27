# Mine-Loader — Grudge Studio identity & data integration

**App:** https://mine-loader.vercel.app · edge `mine.grudge-studio.com` · Replit `mine-loader.replit.app`  
**Login + auth API hub:** https://id.grudge-studio.com  
(`id-gateway` → Railway for `/api/auth/*` including `session/exchange`, `grudge-bridge`, `me`)  
**Never** call apex `https://grudge-studio.com/api/auth/*` for identity.  
**Client:** `artifacts/voxelcraft/src/lib/grudgeAuth.ts` · `fleetCharacters.ts`

### Host matrix (service recognition)

| Host | Same-origin rewrites | Characters | Auth `/api/auth/me` | Notes |
|------|----------------------|------------|---------------------|--------|
| `mine.grudge-studio.com` / `mine-loader.vercel.app` | Yes (vercel.json) | Builder via rewrite | ID via rewrite | **Production preferred** |
| `mine-loader.replit.app` | No (Express only) | Absolute Builder **or** `fleetProxy` | Absolute ID **or** `fleetProxy` | Needs CORS + SSO allowlist for `*.replit.app` |
| Railway `mine-loader-api-production` | N/A (API) | — | — | Worlds / blocks / me; JWT verify via Builder |

**Inconsistent Grudge ID recognition** on Replit was caused by:
1. `*.replit.app` missing from Railway CORS + SSO return allowlist → browser blocked / login would not return tokens  
2. Client preferred same-origin `/api/auth/*` + `/api/characters` (404 on Replit) without absolute fallback order  
3. Stale Replit API without fleet proxy routes

This document is the **fleet-aligned** contract. It does **not** invent a parallel identity
or character database. It integrates Realms with the same systems as Open / Warlords.

---

## 1. Canonical systems (do not abandon)

| Concern | Authority | Mine-Loader role |
|---------|-----------|------------------|
| **Login / JWT** | Grudge ID + Railway auth | Full-page `/login`; Bearer only |
| **Account / heroes / wallet** | **Builder Postgres** (`grudge-api-production`) | `GET/PATCH /api/characters`, wallet rewrites |
| **Definition catalogs** | ObjectStore **D1** + R2 JSON | `/api/objectstore/*` rewrite (optional) |
| **Binary assets** | R2 `assets.grudge-studio.com` | Icons/models CDN when configured |
| **Realms worlds / lobby / world WS** | **Mine-Loader Railway Postgres** (1 replica) | Own SSOT for world authority |
| **Realms player row** | Mine-Loader `players` table | Cache of Grudge user id after JWT verify — **not** a second account SSOT |

### What is local-only (device cache)

| Key | Purpose |
|-----|---------|
| `voxelrealms.account` | UI session mirror (token + characterId) |
| `voxelrealms.save.*` | Solo/offline inventory & scene cache |
| `voxelrealms.grudge` | Session blob for stay-logged-in |

These **never** replace Builder characters or Realms world rows.

### Play avatar (grudge6 + multi-era 4-slot)

| Field | Source |
|-------|--------|
| Active hero UUID | `grudge.open.selectedCharacterId` + per-era `grudge.selectedCharacterByEra` |
| Roster | Union of `era=warlords` + `voxel` + `nexus` (see **CHARACTER_ERAS.md**) |
| Mesh | `playerAvatarResolve` → `models/grudge6/{race}.glb` CDN, or TVS voxel key, or `box_hero` |
| Engine | `VoxelEngine.setFleetPlayer(ch)` on Play / character change |
| 401 | Soft-fail → roster cache + guest Explorer; re-login for live Builder |

Independent games (Flare, etc.) **do not** use this roster — own character API + optional SSO only.

See **CHARACTER_ERAS.md** · **DANGER_ROOM_PLAY.md**.

### Namespaced save blobs (no clobber)

| Namespace | Owner app |
|-----------|-----------|
| `saveData.open` | gameopen (Danger Room loadout) |
| `saveData.realms` | mine-loader (optional Realms bag) |
| Warlords profession / progress keys | GrudgeBuilder clients |

---

## 2. Topology

```
Browser  https://mine-loader.vercel.app
  │
  ├─ full-page login ──► id.grudge-studio.com/login
  │     dual-write: redirect_uri, redirect, return, return_to, origin, app=mine-loader
  │     return: origin only (hash SPA); stash #/lobby or #/join/:code
  │
  ├─ Vercel rewrites (order matters)
  │     /api/auth/*      → id.grudge-studio.com
  │     /api/characters* → grudge-api-production (Builder Postgres)
  │     /api/account/*   → Builder
  │     /api/wallet*     → Builder
  │     /api/objectstore → objectstore.grudge-studio.com
  │     /api/*           → mine-loader Railway (worlds, me, blocks, lobby)
  │
  └─ Railway Realms API
        verify JWT via Builder/ID /api/auth/me
        upsert players(id=grudge user id)
        worlds authority → Realms Postgres
```

---

## 3. Auth flow (best practices)

1. Prefer **full-page** redirect (not popup-first) — reliable for hash routers.  
2. Prefer **`sso_token`** over short `grudge_token`; exchange launch tokens when needed.  
3. Capture tokens from **query + hash**; strip after capture.  
4. Write fleet keys: `grudge_auth_token`, `sso_token`, `grudge.open.token`, …  
5. Capture **`characterId`** handoff from Open deep links.  
6. **Bearer only** — no custom identity headers (CORS).  
7. Same-origin `/api/auth/*` first, then absolute Railway/ID.

---

## 4. Characters between apps

```
Open Account / Character Studio
  → Builder Postgres characters
  → selectedCharacterId (localStorage shared key names)
  → Realms Lobby picker (fleetCharacters)
  → world join still authenticated by Grudge account (players table)
```

- Creating heroes: **Character Studio** / Open Account (not a third creator in Realms).  
- Realms without heroes: still play with Grudge ID; solo browser save is cache.  
- Equipment cross-app: Open `saveData.open`; optional Realms `saveData.realms`.

---

## 5. Anti-patterns (reject)

| Bad | Good |
|-----|------|
| Second character DB in Realms Postgres | Builder `/api/characters` |
| D1 as player character store | D1 = catalogs only |
| `api.grudge-studio.com` auth | `id.grudge-studio.com` + Railway |
| Only `?grudge_token=` | Prefer `sso_token` |
| Popup-only login | Full-page `/login` |
| Put account inventory on character PATCH | `/api/account` / wallet routes |
| Drop Realms world Postgres | Keep 1-replica world authority |

---

## 6. Smoke

```bash
# SPA
curl.exe -s -o NUL -w "%{http_code}\n" https://mine-loader.vercel.app/

# After deploy: fleet rewrites
curl.exe -s -o NUL -w "%{http_code}\n" https://mine-loader.vercel.app/api/auth/me
# expect 401 without token (not 404)

curl.exe -s -o NUL -w "%{http_code}\n" https://mine-loader.vercel.app/api/characters
# expect 401 (Builder), not Realms 404

curl.exe -s https://mine-loader-api-production.up.railway.app/api/healthz

# Replit (after API redeploy + fleetProxy)
curl.exe -s -o NUL -w "%{http_code}\n" https://mine-loader.replit.app/api/auth/me
# expect 401 (proxied), not 404
curl.exe -s -o NUL -w "%{http_code}\n" https://mine-loader.replit.app/api/characters
# expect 401 (proxied to Builder)
```

Manual: Sign in on each host → lobby shows fleet character dropdown → worlds load → refresh stays logged in.  
Cross-check: same Grudge account UUID on Open, Vercel Mine-Loader, and Replit.
