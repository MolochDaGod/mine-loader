# Mine-Loader — Grudge ID login (best practices)

**App:** https://mine-loader.vercel.app  
**Login hub:** https://id.grudge-studio.com/login  
**Client auth:** `artifacts/voxelcraft/src/lib/grudgeAuth.ts`

## Why popup/modal broke

Mine-Loader is a **hash-router SPA** (`#/lobby`, `#/join/...`). The old flow:

1. Opened ID in a **popup** expecting `postMessage` `{ type: "grudge-auth:success" }`
2. Built login URL with only `redirect` / `returnTo` (missing `redirect_uri` dual-write)
3. Consumed only `?grudge_token=` (ignored **`sso_token`** and hash fragments)
4. Always required session **exchange** even when a full JWT was already returned

In production the ID page does a **full redirect** with tokens. That signed in the **popup** (or nowhere), not the opener tab — so login looked broken.

## Canonical flow (fleet-aligned)

```
1. User clicks "Sign in with Grudge ID"
2. Stash intended hash route (default /lobby; join keeps /join/:code)
3. Full-page navigate → id.grudge-studio.com/login
     ?redirect_uri=&redirect=&return=&return_to=&origin=&app=mine-loader
     return URL = https://mine-loader.vercel.app/  (origin only — no hash)
4. After login, ID returns with sso_token (prefer) and/or grudge_token
     in query and/or hash
5. Login page consumeRedirectHandoff():
     - prefer sso_token as Bearer session JWT
     - else exchange grudge_token via Railway session/exchange
6. save session + fleet token keys → loginWithGrudge → /lobby or stashed route
7. Refresh: voxelrealms.account + voxelrealms.grudge keep session (stay logged in)
```

## Rules

| Do | Don't |
|----|--------|
| Full-page `/login` redirect | Popup-first / modal-only |
| Dual-write return params | Single `redirect` only |
| Prefer `sso_token` | Prefer short `grudge_token` alone |
| Origin-only `redirect_uri` + stash hash path | Put `#/join/...` in redirect_uri |
| `Authorization: Bearer` only | `x-session-token` (CORS risk) |
| Railway `grudge-api-production` for exchange/me | `api.grudge-studio.com` as primary |

## Smoke

1. Open https://mine-loader.vercel.app/ → Sign in with Grudge ID  
2. Complete login on id.grudge-studio.com  
3. Land back on mine-loader → lobby (not stuck on login)  
4. Hard refresh → still signed in  
5. Invite `#/join/<code>` → Sign in → return to join and enter world  

```bash
curl.exe -sI "https://id.grudge-studio.com/login?redirect_uri=https%3A%2F%2Fmine-loader.vercel.app%2F"
curl.exe -s -o NUL -w "%{http_code}\n" "https://mine-loader.vercel.app/"
```
