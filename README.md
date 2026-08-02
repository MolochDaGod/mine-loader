# Mine-Loader / Voxel Realms

**Grudge Studio** Minecraft-style THREE.js voxel RPG: procedural biomes & caves, 250-block Codex, grid crafting, combat, World Editor, P2P co-op + persistent multiplayer lobby, AI villagers, and Grudge ID sign-in.

> **Production path:** Vercel (static SPA) + Railway (API + world WS + Postgres) + Cloudflare edge.  
> **Not** Replit Publish. See [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md).

---

## Live & fleet links

| | URL |
|--|-----|
| **Play host (canonical)** | [mineloader.grudge-studio.com](https://mineloader.grudge-studio.com) *(CF Worker → Vercel — multiplayer, maps, harvest, DRC)* |
| **Alias edge** | [mine.grudge-studio.com](https://mine.grudge-studio.com) |
| **Vercel SPA** | [mine-loader.vercel.app](https://mine-loader.vercel.app) |
| **Railway API** | [mine-loader-api-production.up.railway.app](https://mine-loader-api-production.up.railway.app/api/healthz) |
| **Codex (blocks)** | [#/defs](https://mineloader.grudge-studio.com/#/defs) · [lobby](https://mineloader.grudge-studio.com/#/lobby) · [play](https://mineloader.grudge-studio.com/#/play) |
| **Open launcher** | [open.grudge-studio.com](https://open.grudge-studio.com) · Realms handoff |
| **This repo** | [github.com/MolochDaGod/mine-loader](https://github.com/MolochDaGod/mine-loader) |

### Play modes (Open / fleet handoff)

| Mode | Query | Gameplay |
|------|-------|----------|
| **Harvest** | `mode=harvest` | Minecraft-like gather / place / craft |
| **DRC combat** | `mode=drc` | Combat with **account explorer avatar** (`baseId=explorer`) |
| **Free** | `mode=free` | Default play on map / world |
| **Lobby** | `#/lobby` | Multiplayer rooms & self-hosted maps |

Helpers: `playHandoff.ts` · Open `mineLoaderPlayUrl` / `mineLoaderHarvestUrl` / `mineLoaderDrcUrl`.  
Map deploy contract: [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md) · gameopen `docs/MINELOADER_MAP_DEPLOY.md`.

### World scale (cubes + explorer) — SSOT

**Every map uses the same cube size.** Do not invent per-map block scales.

| Constant | Value | Code |
|----------|-------|------|
| Cube edge | **1 m = 1 world unit** | `worldScale.ts` `VOXEL_SIZE_M` |
| Explorer / box_hero | **1.8 m** | `HUMANOID_TARGET_HEIGHT_M` · asset-catalog `targetHeight` |
| Player capsule | **1.8 m** tall · eye 1.55 m | `PLAYER_CAPSULE` |
| Dungeon cell | **6 cubes** corridor width | `DUNGEON_CELL` (not a cube rescale) |

NPC / prop models normalize via `modelLibrary` to catalog `targetHeight`. Bosses multiply scale on top of the 1.8 m human base.

### Warlords era bridge (grudgewarlords.com)

Same **Grudge ID** + **Builder heroes** (`era=warlords`) power both:

| Surface | Host | Body |
|---------|------|------|
| Warlords MMO | grudgewarlords.com · client.grudge-studio.com | grudge6 kits · SI 1.8 m |
| Voxel Realms | **mineloader.grudge-studio.com** | explorer / box_hero · 1 m cubes |

- Roster union in lobby: warlords → voxel → nexus (`fleetCharacters` + `characterEras`)
- Deep links: `fleetEraBridge.ts` (`launchWarlordsUrl` · `launchVoxelRealmsUrl`)
- Full contract: [docs/WARLORDS_VOXEL_BRIDGE.md](docs/WARLORDS_VOXEL_BRIDGE.md) · [docs/CHARACTER_ERAS.md](docs/CHARACTER_ERAS.md)

### Grudge fleet (related)

| Product | Play / site | Source |
|---------|-------------|--------|
| **VoxGrudge** open-world voxel | [voxgrudge.vercel.app](https://voxgrudge.vercel.app) | [MolochDaGod/voxgrudge](https://github.com/MolochDaGod/voxgrudge) |
| **Game Open** combat studio | [gameopen.vercel.app](https://gameopen.vercel.app) · [open.grudge-studio.com](https://open.grudge-studio.com) | [MolochDaGod/gameopen](https://github.com/MolochDaGod/gameopen) |
| **Voxel Realms platform** (agents / provider / pack deploy) | API + tools | [MolochDaGod/voxel-realms](https://github.com/MolochDaGod/voxel-realms) |
| **Grudge Studio** portal | [grudge-studio.com](https://grudge-studio.com) | — |
| **Grudge ID** (SSO) | [id.grudge-studio.com/login](https://id.grudge-studio.com/login) · [docs/AUTH_GRUDGE.md](docs/AUTH_GRUDGE.md) | Identity + Builder characters; Realms worlds stay Mine-Loader Postgres |
| **Assets CDN (R2)** | [assets.grudge-studio.com](https://assets.grudge-studio.com) | — |
| **AI Hub** | [ai.grudge-studio.com](https://ai.grudge-studio.com) | — |

Block catalog contract used across titles: [gameopen `VOXEL_CANONICAL.md`](https://github.com/MolochDaGod/gameopen/blob/main/docs/VOXEL_CANONICAL.md).

---

## Architecture (fleet)

```
Browser
  └─ https://mineloader.grudge-studio.com   CF Worker (gameopen mineloader-edge-proxy)
  └─ https://mine.grudge-studio.com         CF Worker (this repo infra/cloudflare/mine)
        └─ https://mine-loader.vercel.app    Static SPA (artifacts/voxelcraft)
              ├─ /assets/*                   Bundled models, icons, TVS packs
              ├─ /api/characters*            → grudge-api (explorer avatars)
              ├─ /api/auth/*                 → id.grudge-studio.com
              └─ /api/*  ──rewrite──►        Railway API + world WebSocket
                                                └─ Railway Postgres (1 replica)
```

**Critical:** run **exactly one** API replica — world authority is in memory and flushes to Postgres.

| Layer | Host | Role |
|-------|------|------|
| Static SPA | Vercel | Vite build of `@workspace/voxelcraft` |
| API + world | Railway | `@workspace/api-server` + Postgres |
| Play edge | Cloudflare | `mineloader.grudge-studio.com` + alias `mine.` |
| Characters | Railway grudge-api | Explorer avatars (not Realms bag SSOT) |
| Icons / optional CDN | R2 | `OBJECT_STORAGE_PUBLIC_URL` → `assets.grudge-studio.com` |

---

## Repo layout

| Path | Package / role |
|------|----------------|
| `artifacts/voxelcraft` | Game client (React + THREE + Vite) |
| `artifacts/api-server` | REST + persistent world WebSocket |
| `artifacts/mockup-sandbox` | UI mockups |
| `lib/*` | Shared libs (db, api-spec, asset-catalog, …) |
| `docs/FLEET_DEPLOY.md` | Vercel + Railway + Cloudflare deploy |
| `SELF_HOSTING.md` | Single-VPS Docker Compose |
| `replit.md` | Deep system map (engine invariants, agent memory) |
| `infra/cloudflare/mine` | Edge Worker for `mine.grudge-studio.com` |

---

## Branch policy

| Branch | Role |
|--------|------|
| **`main`** | **Only** production branch on `origin`. Default deploy source for Vercel + Railway. |

There are no long-lived feature branches on origin. Open short-lived PRs into `main`; keep history linear (`pull --rebase` then push).

```bash
git clone https://github.com/MolochDaGod/mine-loader.git
cd mine-loader
git fetch origin
git checkout main
git pull --rebase origin main
```

---

## Quick start (local, no Replit)

**Requires:** Node 24+, pnpm 10 (`corepack enable && corepack prepare pnpm@10.26.1 --activate`), Postgres 16.

```bash
pnpm install --frozen-lockfile
cp .env.example .env   # set DATABASE_URL

# Schema
pnpm --filter @workspace/db run push

# Terminal A — API
set PORT=8080
set DATABASE_URL=postgres://voxel:change-me@localhost:5432/voxel
set GRUDGE_API_BASE=https://id.grudge-studio.com
pnpm --filter @workspace/api-server run dev

# Terminal B — client
set PORT=5173
set BASE_PATH=/
pnpm --filter @workspace/voxelcraft run dev
```

Open `http://localhost:5173`. Hash routes: `/#/lobby`, `/#/play`, `/#/defs`.

### Checks

```bash
pnpm run typecheck          # canonical verify
node scripts/smoke-mineloader-prod.mjs   # live mineloader host + API + codex
pnpm -r --if-present run test
pnpm run build:web          # Vercel-style SPA build
```

### Docker (full stack)

See **[SELF_HOSTING.md](SELF_HOSTING.md)** — Postgres + app + Caddy in one compose file.

---

## Deploy

1. **Railway** — API Dockerfile target `api` or `Dockerfile.api`, Postgres plugin, **1 replica**, health `/api/healthz`.  
2. **Vercel** — root `vercel.json` builds SPA; rewrite `/api/*` → Railway host.  
3. **Cloudflare** — `pnpm run deploy:edge` (or `cd infra/cloudflare/mine && npx wrangler deploy`).

Full steps: **[docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md)**.

Smoke:

```bash
curl -I https://mine-loader.vercel.app/
curl https://mine-loader.vercel.app/api/healthz
curl "https://mine-loader.vercel.app/api/blocks?limit=1"
```

---

## Auth & assets

- **Grudge ID:** `GRUDGE_API_BASE` / `VITE_GRUDGE_ID_URL` → [id.grudge-studio.com](https://id.grudge-studio.com). Guest path works offline for local play.
- **Block icons:** bundled under `/assets/block-icons` or R2 via `OBJECT_STORAGE_PUBLIC_URL`.
- **Asset license:** [LICENSE-ASSETS.md](LICENSE-ASSETS.md) · [grudge-studio.com/legal/asset-license](https://grudge-studio.com/legal/asset-license).

---

## Docs index

| Doc | Audience |
|-----|----------|
| [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md) | Production deploy (Vercel / Railway / CF) |
| [SELF_HOSTING.md](SELF_HOSTING.md) | VPS Docker / bare metal |
| [replit.md](replit.md) | Engine invariants, systems map, agent notes |
| [docs/team-vs-boss-design.md](docs/team-vs-boss-design.md) | Combat design |
| [LICENSE-ASSETS.md](LICENSE-ASSETS.md) | Asset attribution |

---

## Review notes (origin `main` @ fleet deploy)

Synced with **`origin/main`** only (no open PRs or extra branches as of this README).

| Area | Status |
|------|--------|
| Default branch | `main` → deploy source of truth |
| Fleet config | `vercel.json`, `railway.toml`, `infra/cloudflare/mine` present |
| Replit | Legacy workflows / `replit.md` kept for invariants; **not** production publish |
| Related platform | [voxel-realms](https://github.com/MolochDaGod/voxel-realms) for agentic provider/deployer (separate repo) |
| Sister open-world | [voxgrudge](https://github.com/MolochDaGod/voxgrudge) for TerraForge TPS survival |

---

*Grudge Studio · Mine-Loader · Voxel Realms*
