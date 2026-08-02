# Mine-Loader in the full Grudge fleet (wide view)

**Purpose:** One map of every Grudge system that touches Mine-Loader / Voxel Realms so agents and ops never wire a half-stack.

Live edge: https://mine.grudge-studio.com  
SPA: https://mine-loader.vercel.app  
World API: https://mine-loader-api-production.up.railway.app  

---

## 1. Five-layer SSOT (always)

| Layer | Authority | Host / path | Mine-Loader role |
|-------|-----------|-------------|------------------|
| **Identity** | Grudge ID | `id.grudge-studio.com` | Full-page login; Bearer JWT |
| **Player / heroes / bag** | Builder Postgres | `grudge-api-production-0d46` | `/api/characters`, `/api/account`, `/api/inventory`, `/api/wallet` |
| **Definitions** | ObjectStore / info | `objectstore.grudge-studio.com/api/v1` | Recipes, materials (optional craft UI) |
| **Binaries** | R2 CDN | `assets.grudge-studio.com` | grudge6, icons, VFX, audio |
| **Asset index** | D1 `grudge-assets-db` | `api.grudge-studio.com/assets` | Registry UUID / r2Key search |
| **Voxel worlds / blocks** | **Mine-Loader Postgres** | this Railway API | Codex, lobby, WS, world edits |

**Rule:** Realms never invent a second account or character database.  
**Rule:** Open / VoxGrudge / GRUDOX consume **blocks** from this API — do not fork the Codex.

---

## 2. Related products (must stay aligned)

| Product | URL | Relationship |
|---------|-----|----------------|
| **Open launcher** | [open.grudge-studio.com](https://open.grudge-studio.com) | Library entry `mine-loader-realms`; same-origin `/api/blocks` proxy; SSO handoff into Realms |
| **Open Vercel** | [gameopen.vercel.app](https://gameopen.vercel.app) | Same app; `mineLoaderConfig.ts` launch helpers |
| **VoxGrudge** | [voxgrudge.vercel.app](https://voxgrudge.vercel.app) | Consumes blocks/definitions/assets from Mine-Loader SSOT |
| **GRUDOX / Carrier** | [grudox.grudge-studio.com](https://grudox.grudge-studio.com) | Arcade/PvP rooms; identity still ID + Builder |
| **Character Foundry** | [character.grudge-studio.com](https://character.grudge-studio.com) | Create heroes → Builder; Realms only **selects** |
| **Warlords / client** | [grudgewarlords.com](https://grudgewarlords.com) · [client.grudge-studio.com](https://client.grudge-studio.com) | Shared JWT + heroes (`era=warlords`); islands/Colyseus own world SSOT · bridge [WARLORDS_VOXEL_BRIDGE.md](./WARLORDS_VOXEL_BRIDGE.md) |
| **Mine-Loader play** | [mineloader.grudge-studio.com](https://mineloader.grudge-studio.com) | Voxel Realms; reads Warlords roster union · 1 m cubes · explorer 1.8 m |
| **Asset pipeline** | [grudge-pipeline.vercel.app](https://grudge-pipeline.vercel.app) | Production GLB/VFX/projectile bake + fleet-needs |
| **CDN** | [assets.grudge-studio.com](https://assets.grudge-studio.com) | All shipped meshes/audio |
| **Crafting** | [grudge-crafting.puter.site](https://grudge-crafting.puter.site) | Account bag on Builder — same login |
| **AI hub** | [ai.grudge-studio.com](https://ai.grudge-studio.com) | Optional agents; not world authority |
| **Forge / studio** | forge · studio · dash | Editors; publish playtest may deep-link Realms |

---

## 3. Identity + data flow (wide)

```
                    ┌─────────────────────────────┐
                    │   id.grudge-studio.com      │
                    │   (login · JWT · /auth/me)  │
                    └─────────────┬───────────────┘
                                  │ Bearer
          ┌───────────────────────┼───────────────────────┐
          ▼                       ▼                       ▼
 ┌─────────────────┐    ┌─────────────────┐    ┌──────────────────┐
 │ Builder Railway │    │ Mine-Loader API │    │ Open / Vox /     │
 │ characters bag  │    │ worlds blocks   │    │ GRUDOX clients   │
 │ wallet inventory│    │ players cache   │    │ same JWT keys    │
 └─────────────────┘    └────────┬────────┘    └──────────────────┘
                                 │
                                 ▼
                        Mine-Loader Postgres
                        (1 replica world auth)
```

### Token keys (all apps)

`grudge_auth_token` · `grudge_session_token` · `grudge.token` · `sso_token` · `grudge.open.token`

### Character selection keys

`grudge.open.selectedCharacterId` · era maps · Realms `active_character_id` (cache only)

---

## 4. Deploy topology (ops)

| Layer | Platform | Project / service |
|-------|----------|-------------------|
| SPA | Vercel | `mine-loader` → mine-loader.vercel.app |
| Edge DNS | Cloudflare Worker | `mine.grudge-studio.com` → Vercel |
| World API | Railway | `mine-loader` / `mine-loader-api` (replicas **1**) |
| Realms DB | Railway Postgres | worlds/blocks/players only |
| Builder API | Railway | `grudge-api-production-0d46` |
| Builder DB | Railway Postgres | users/characters/account |
| Open SPA | Vercel | `gameopen` |
| Pipeline | Vercel | `grudge-pipeline` |
| Assets | R2 + CDN worker | `grudge-assets` |

### Redeploy checklist (production)

```bash
# 1) Realms API (after schema / auth middleware)
cd F:\GitHub\Mine-Loader
railway up -s mine-loader-api

# 2) SPA rewrites (inventory → Builder, auth → ID)
npx vercel deploy --prod --yes

# 3) Builder (SSO allowlist + CORS + auth labels)
cd F:\GitHub\GrudgeBuilder
railway up -s grudge-api

# 4) Optional edge worker
cd F:\GitHub\Mine-Loader\infra\cloudflare\mine
npx wrangler deploy

# 5) Optional Open library (if launch URL / poster changed)
cd F:\GitHub\gameopen   # or Documents\gameopen
npm run deploy:prod
```

### Schema migrate (Realms DB only)

```bash
# From laptop — use public proxy, not postgres.railway.internal
DATABASE_URL=$DATABASE_PUBLIC_URL node scripts/migrate-railway.mjs
```

---

## 5. Vercel rewrite contract (Mine-Loader SPA)

| Source | Destination |
|--------|-------------|
| `/auth/callback` | SPA |
| `/api/auth/*` | id.grudge-studio.com |
| `/login` | id.grudge-studio.com/login |
| `/api/characters*` | Builder Railway |
| `/api/account/*` | Builder Railway |
| `/api/inventory*` | Builder Railway *(route may 404 — use `/api/account/resources` for bag)* |
| `/api/account/resources` | Builder Railway (account bag SSOT) |
| `/api/wallet*` | Builder Railway |
| `/api/objectstore/*` | objectstore |
| `/api/*` | Mine-Loader Railway (worlds, blocks, me, WS) |

Open’s `vercel.json` must keep **blocks/worlds/healthz → Mine-Loader API** so library + Codex stay SSOT.

---

## 6. Fleet code registration (Builder)

| File | Mine-Loader entries |
|------|---------------------|
| `shared/fleet/manifest.ts` | `mineLoader`, `mineLoaderSpa`, `mineLoaderApi`, `mineCodex` |
| `shared/fleet/gameDeployments.ts` | card `mine-loader` |
| `shared/fleet/gameDataContract.ts` | `gameId: "mine-loader"` dual DB notes |
| `shared/fleet/authReturn.ts` | exact hosts |
| `server/cors.ts` | exact origins |
| auth-page `APP_LABELS` / `HOST_LABELS` | Mine-Loader |

Open: `gameLibrary.ts` entry `mine-loader-realms` · `mineLoaderConfig.ts`.

Pipeline: `web/api/fleet-needs.json` tracks harvest + combat + (future) voxel.

---

## 7. Smoke matrix (wide)

```bash
# Realms
curl -s https://mine-loader-api-production.up.railway.app/api/healthz
curl -s "https://mine-loader-api-production.up.railway.app/api/blocks?limit=1" | head -c 200
curl -s https://mine-loader-api-production.up.railway.app/api/ssot | head -c 300

# SPA + rewrites
curl -sI https://mine-loader.vercel.app/ | head -5
curl -sI https://mine-loader.vercel.app/api/auth/me     # 401 via id-gateway
curl -sI https://mine-loader.vercel.app/api/characters  # 401 Builder
curl -sI https://mine-loader.vercel.app/api/account/resources  # 401/200 Builder bag
# Note: /api/inventory is rewritten but Builder may not expose that path — prefer resources

# Edge
curl -sI https://mine.grudge-studio.com/ | head -5

# Open still reaches Codex
curl -sI https://open.grudge-studio.com/api/blocks | head -5
curl -sI https://gameopen.vercel.app/api/blocks | head -5

# Builder health
curl -s https://grudge-api-production-0d46.up.railway.app/api/health

# ID
curl -sI "https://id.grudge-studio.com/login?app=mine-loader&redirect_uri=https%3A%2F%2Fmine-loader.vercel.app%2F" | head -5

# CDN
curl -sI https://assets.grudge-studio.com/js/grudge-fleet.js | head -3
```

Browser path:

1. Open library → **Mine-Loader / Realms**  
2. SSO → return to Realms lobby with heroes from Builder  
3. Join public world `main` → players upsert + WS  
4. VoxGrudge / Open defs still list same block Catalog  

---

## 8. Desired future (keep on radar)

| Item | Systems |
|------|---------|
| Custom DNS `mineloader.grudge-studio.com` if NXDOMAIN | CF + Open copy |
| Shared combat projectiles/VFX CDN keys | pipeline + Warlords + Realms skills |
| Voxel era characters in Foundry (`era=voxel`) | Foundry + Builder eras |
| Open library poster refresh | gameopen assets |
| Autonomous rooms L5–L7 for Realms private worlds | live-servers skill |
| Pipeline fleet-needs track `voxel` | grudge-pipeline |

---

## 9. Related docs

| Doc | Scope |
|-----|--------|
| [PRODUCTION_ID_AND_DB.md](./PRODUCTION_ID_AND_DB.md) | ID + dual DB |
| [AUTH_GRUDGE.md](./AUTH_GRUDGE.md) | Client auth contract |
| [FLEET_DEPLOY.md](./FLEET_DEPLOY.md) | Vercel/Railway/CF deploy |
| [NEXUS_VOXEL_SSOT.md](./NEXUS_VOXEL_SSOT.md) | Codex / consumers |
| [FLEET_CONNECTIONS.md](./FLEET_CONNECTIONS.md) | Cross-repo links |
| pipeline `PRODUCTION_CLOUD_STORAGE.md` | R2 production assets |
| skill `grudge-live-servers` | Open L1 + rooms |
| skill `grudge-game-onboarding` | Satellite checklist |
| skill `grudge-production-wiring` | Industry auth/data |
