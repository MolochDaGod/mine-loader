# Mine-Loader / Voxel Realms

**Grudge Studio** Minecraft-style THREE.js voxel RPG: procedural biomes & caves, 250-block Codex, grid crafting, combat, World Editor, P2P co-op + persistent multiplayer lobby, AI villagers, and Grudge ID sign-in.

> **Production path:** Vercel (static SPA) + Railway (API + world WS + Postgres) + Cloudflare edge.  
> **Not** Replit Publish. See [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md).

---

## Live & fleet links

| | URL |
|--|-----|
| **Canonical edge** | [mine.grudge-studio.com](https://mine.grudge-studio.com) *(Cloudflare Worker → Vercel)* |
| **Vercel SPA** | [mine-loader.vercel.app](https://mine-loader.vercel.app) |
| **Railway API** | [mine-loader-api-production.up.railway.app](https://mine-loader-api-production.up.railway.app/api/healthz) |
| **Codex (blocks)** | [mine.grudge-studio.com/#/defs](https://mine.grudge-studio.com/#/defs) · [lobby](https://mine.grudge-studio.com/#/lobby) · [play](https://mine.grudge-studio.com/#/play) |
| **This repo** | [github.com/MolochDaGod/mine-loader](https://github.com/MolochDaGod/mine-loader) |

### Grudge fleet (related)

| Product | Play / site | Source |
|---------|-------------|--------|
| **VoxGrudge** open-world voxel | [voxgrudge.vercel.app](https://voxgrudge.vercel.app) | [MolochDaGod/voxgrudge](https://github.com/MolochDaGod/voxgrudge) — **consumes this Codex** |
| **Game Open** combat studio | [gameopen.vercel.app](https://gameopen.vercel.app) · [open.grudge-studio.com](https://open.grudge-studio.com) | [MolochDaGod/gameopen](https://github.com/MolochDaGod/gameopen) |
| **GRUDGES** survival MMO | [grudges.grudge-studio.com](https://grudges.grudge-studio.com) | [MolochDaGod/survival](https://github.com/MolochDaGod/survival) — sibling Nexus title (own API; not the block DB) |
| **Games portal** | [grudge-studio.com/games](https://grudge-studio.com/games) | [MolochDaGod/grudge-games](https://github.com/MolochDaGod/grudge-games) |
| **Fleet SSOT (code)** | Warlords `shared/fleet/manifest.ts` | [docs/FLEET_CONNECTIONS.md](docs/FLEET_CONNECTIONS.md) · Desktop `SOURCE_OF_TRUTH.md` |

| **Voxel Realms platform** (agents / provider / pack deploy) | API + tools | [MolochDaGod/voxel-realms](https://github.com/MolochDaGod/voxel-realms) |
| **Grudge Studio** portal | [grudge-studio.com](https://grudge-studio.com) | — |
| **Grudge ID** (SSO) | [id.grudge-studio.com/login](https://id.grudge-studio.com/login) · [docs/AUTH_GRUDGE.md](docs/AUTH_GRUDGE.md) | Identity + Builder characters; Realms worlds stay Mine-Loader Postgres |
| **Assets CDN (R2)** | [assets.grudge-studio.com](https://assets.grudge-studio.com) | — |
| **AI Hub** | [ai.grudge-studio.com](https://ai.grudge-studio.com) | — |

**This repo owns the voxel Codex.** Discovery: `GET /api/ssot` · blocks: `GET /api/blocks` · contract: [docs/NEXUS_VOXEL_SSOT.md](docs/NEXUS_VOXEL_SSOT.md).

**Nexus-era voxel SSOT:** [docs/NEXUS_VOXEL_SSOT.md](docs/NEXUS_VOXEL_SSOT.md) · live `GET /api/ssot`  
Block catalog contract used across titles: [gameopen `VOXEL_CANONICAL.md`](https://github.com/MolochDaGod/gameopen/blob/main/docs/VOXEL_CANONICAL.md).

### Stack pins

| | |
|--|--|
| Node | **24** |
| pnpm | **10.26.1** |
| Three.js | **0.185.x** (workspace catalog) |
| Postgres | Railway (Mine-Loader) for blocks/worlds; Builder for characters |
| Identity | Grudge ID + `GRUDGE_API_BASE` JWT verify |

---

## Architecture (fleet)

```
Browser
  └─ https://mine.grudge-studio.com          Cloudflare Worker
        └─ https://mine-loader.vercel.app    Static SPA (artifacts/voxelcraft)
              ├─ /assets/*                   Bundled models, icons, TVS packs
              └─ /api/*  ──rewrite──►        Railway API + world WebSocket
                                                └─ Railway Postgres (1 replica)
```

**Critical:** run **exactly one** API replica — world authority is in memory and flushes to Postgres.

| Layer | Host | Role |
|-------|------|------|
| Static SPA | Vercel | Vite build of `@workspace/voxelcraft` |
| API + world | Railway | `@workspace/api-server` + Postgres |
| Edge domain | Cloudflare Worker | `infra/cloudflare/mine` |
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
pnpm -r --if-present run test
pnpm run build:web          # Vercel-style SPA build
```

### Docker (full stack)

See **[SELF_HOSTING.md](SELF_HOSTING.md)** — Postgres + app + Caddy in one compose file.

---

## Deploy

1. **Railway** — `Dockerfile.api` (API-only, no SPA bake), Postgres plugin, **1 replica**, health `/api/healthz`.  
   Schema: `DATABASE_URL=… node scripts/migrate-railway.mjs` or `pnpm --filter @workspace/db run push`.  
2. **Vercel** — root `vercel.json` builds SPA; rewrite `/api/*` → `mine-loader-api-production.up.railway.app`.  
3. **Cloudflare** — `pnpm run deploy:edge` (or `cd infra/cloudflare/mine && npx wrangler deploy`).

Full steps: **[docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md)**.

Smoke:

```bash
curl -I https://mine.grudge-studio.com/
curl https://mine-loader-api-production.up.railway.app/api/healthz
curl "https://mine-loader-api-production.up.railway.app/api/blocks?limit=1"
curl https://mine-loader.vercel.app/api/healthz   # SPA rewrite → Railway
```

Open collection proxies the same Railway API at `open.grudge-studio.com/api/{blocks,worlds,healthz}`.

---

## Seed worlds & chunk sizes

| `chunkIdx` | Side length (blocks) |
|-----------:|---------------------:|
| 0…7 | 16, 32, 64, 96, 128, **256**, **512**, **1024** |

`chunkIdx` **must be 0..7** (engine `CHUNK_SIZES`). Catalog SSOT for Open:  
`gameopen` → `content/worlds/seed-deployments.json` (query params `seed`, `chunkIdx`, `deploymentId`, `mode=seed-overworld`, `api=` Railway).

Default playable seeds use **idx 5 (256²)**; large exploration uses **idx 6–7**. Invalid idx ≥ 8 is clamped by Open `clampChunkIdx`.

---

## Play controls (doors, leave, weapons)

### Interact vs leave (no shared key)

| Action | Default key | Scope |
|--------|-------------|--------|
| **Interact** | **E** | Open/close dungeon doors, chests, forge, cannon, board boat |
| **Leave dungeon** | **L** | Exit dungeon near the **entrance** only (`leaveDungeon` bind) |

Defined in `artifacts/voxelcraft/src/lib/keybindings.ts` (`GAME_ACTIONS` + `DEFAULT_BINDINGS`). Engine: `voxelEngine.firePress` → `interact` / `tryLeaveDungeon`.

### Animated dungeon doors

- Kit cell **`D`** places `door_frame` + `door` leaf (`lib/asset-catalog` + `dungeonBuilder`).
- Leaf **yaw** aligns to corridor walls (±90°) so doors sit on the wall, not mid-air.
- **E** toggles open; leaf swings ±90° on hinge — **no idle animation** when settled.
- Prompt: “Press E to open/close the door”; at entrance “Press **L** to leave the dungeon”.

### Weapons held by units / orientation

- MagicaVoxel `rpg_weapons` OBJ arsenal: uprighted at load (`modelLibrary`) so grip plants at min.y.
- Hand attach: `characterEquipment.resolveHandGrip` + expanded bone candidates (Mixamo / Bip001 / fuzzy `Hand_R`).
- Enemies always get style weapons (`attachStyleWeapon`); boneless rigs get a chest-level fallback.
- Per-weapon FP/TP grip overrides for `mc_*` packs and MagicaVoxel blades.

### Scale SSOT

- Humanoid / ORC target height: **2.0 m** where this client normalizes held / character props (see fleet scale notes in RTS-Grudge / warlord-genesis).

## Dungeon liquids (Minecraft-style)

| Feature | Behavior |
|---------|----------|
| Water / lava pools | **4 blocks deep** (`LIQUID_POOL_DEPTH`) |
| Wells | Same depth |
| Break adjacent block | Fluid **falls** and **spreads** (water 4 hops, lava 3) |
| Module | `artifacts/voxelcraft/src/lib/fluidFlow.ts` + `dungeonBuilder.ts` |

---

## Harvest system (definitions, colliders, anims)

Production harvest pipeline for trees, ore, herbs, scrap, fauna, fishing — **UUID identity**, **collider layers**, **profession-gated rewards**, **tool hit cone**, **TwoBone IK**, **instanced debris**, **respawn / regrow / wash-up**.

| Piece | Location |
|-------|----------|
| **Catalog defs** | `artifacts/voxelcraft/src/lib/harvest/defs.ts` (`hrvd_*`) |
| **World runtime** | `artifacts/voxelcraft/src/lib/harvest/world.ts` |
| **Professions** | `artifacts/voxelcraft/src/lib/harvest/professions.ts` → `GameSave.professions` |
| **Tool hit / IK / debris** | `toolHit.ts`, `twoBoneIk.ts`, `debrisPool.ts`, `animation.ts` |
| **Engine deploy** | `voxelEngine.ts` — `ensureHarvestField`, `tryHarvestNodeSwing`, `spawnHarvestDebris`, `updateHarvestIk` |
| **Play HUD** | `components/play/PlayModeHud.tsx` (harvest/build vs combat bars) |
| **Contract** | [docs/HARVEST_SYSTEM.md](docs/HARVEST_SYSTEM.md) · UI chrome [docs/HUD_MMO_UI.md](docs/HUD_MMO_UI.md) · content SSOT [docs/CONTENT_SSOT.md](docs/CONTENT_SSOT.md) |

**IDs:** `hrvl_` location (stable map pin) · `hrvi_` instance · `hrvd_` definition · `hrva_` animal · `hrvs_` scrap.

**Animation usage (every def):**

| Field | Used for |
|-------|----------|
| `anim.playerSwing` | Player one-shot via `CharacterAnimator` on harvest hit |
| `anim.hit` / `destroy` / `idle` | Node react / break / regrow intents |
| `anim.chunkCount` + `breakFx` | Debris InstancedMesh burst + palette |
| Hit `IkHandHint` | TwoBone right-arm IK after mixer update |

**Verify (local):**

```bash
cd artifacts/voxelcraft
pnpm exec vitest run src/lib/harvest --pool=forks
# includes full def deployment check: every catalog entry → swing/destroy intents + colliders
```

Scene authoring: `scene.harvestables[]` (`editorTypes.HarvestableObject`). Voxel blocks map through `BLOCK_TO_HARVEST` (e.g. `log` → oak, `stone` → rock_chunk). Beach defs: `palm_tree` (PalmTree), `rock_chunk` (Rock_4).

### Pirate Test Island (home + modular archipelago)

Lobby map **Pirate Test Island** (256): dual islands — cleaned pirate home shell + tropical practice island, ocean channel for **raft sail/steer/sit**, dock **home_raft** + **dock_boat**, **upgraded_raft** (QuickCraft sails/chest/cannon), harvest + combat starter kit, buildings for grudge6/RTS tests.

**Full fleet bake** (home + 9 sectors + lobby + events + instances):

```bash
cd artifacts/voxelcraft
pnpm process-world-fleet   # or: pnpm process-all-islands
```

Details: [docs/PIRATE_TEST_ISLAND.md](docs/PIRATE_TEST_ISLAND.md) · [docs/WORLD_FLEET.md](docs/WORLD_FLEET.md).

---

## Content SSOT (items / blocks inventoriable)

Unified **create → assign → render → script** for tools, weapons, armor, blocks, consumables: `artifacts/voxelcraft/src/lib/content/` · Codex **Create / Grant** · held resolve via `resolveHeldFromContent`. Details: [docs/CONTENT_SSOT.md](docs/CONTENT_SSOT.md).

---

## Auth & assets

- **Grudge ID:** `GRUDGE_API_BASE` / `VITE_GRUDGE_ID_URL` → [id.grudge-studio.com](https://id.grudge-studio.com). Guest path works offline for local play.
- **AI (optional):** Anthropic client is lazy (`anthropicConfigured`) so Railway boots without Replit AI env.
- **Block icons:** bundled under `/assets/block-icons` or R2 via `OBJECT_STORAGE_PUBLIC_URL`.
- **Asset license:** [LICENSE-ASSETS.md](LICENSE-ASSETS.md) · [grudge-studio.com/legal/asset-license](https://grudge-studio.com/legal/asset-license).

---

## Docs index

| Doc | Audience |
|-----|----------|
| [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md) | Production deploy (Vercel / Railway / CF) |
| [docs/PIRATE_TEST_ISLAND.md](docs/PIRATE_TEST_ISLAND.md) | Beach test island (buildings + harvest + grudge chars) |
| [docs/UMMORPG_VEHICLES_INTERACT.md](docs/UMMORPG_VEHICLES_INTERACT.md) | Seats, decks, RMB harvest menu, timed jobs, RTS orders |
| [docs/HARVEST_SYSTEM.md](docs/HARVEST_SYSTEM.md) | Harvest UUIDs, colliders, professions, IK, debris, respawn |
| [docs/HUD_MMO_UI.md](docs/HUD_MMO_UI.md) | Craftpix HUD / MMO UI 4 / part_3–5 play chrome |
| [docs/CONTENT_SSOT.md](docs/CONTENT_SSOT.md) | Inventoriable content create/assign/render/script |
| [docs/NEXUS_VOXEL_SSOT.md](docs/NEXUS_VOXEL_SSOT.md) | Nexus-era voxel REST / fleet contract |
| [docs/PIPELINE_VERIFY.md](docs/PIPELINE_VERIFY.md) | Scale / chunk / pipeline verification |
| [docs/WORLD_PRODUCTION.md](docs/WORLD_PRODUCTION.md) | Persistent worlds |
| [SELF_HOSTING.md](SELF_HOSTING.md) | VPS Docker / bare metal |
| [replit.md](replit.md) | Engine invariants, systems map, agent notes |
| [docs/team-vs-boss-design.md](docs/team-vs-boss-design.md) | Combat design |
| [LICENSE-ASSETS.md](LICENSE-ASSETS.md) | Asset attribution |
| Open seed contract | [gameopen SEED_WORLD_DEPLOY](https://github.com/MolochDaGod/gameopen/blob/main/docs/SEED_WORLD_DEPLOY.md) |

---

## Review notes (origin `main`)

| Area | Status |
|------|--------|
| Default branch | `main` → deploy source of truth |
| Fleet config | `vercel.json`, `railway.toml` → `Dockerfile.api`, `infra/cloudflare/mine` |
| API | Railway `mine-loader-api-production` — **1 replica** |
| Replit | Legacy invariants only; **not** production publish |
| Sister apps | [gameopen](https://github.com/MolochDaGod/gameopen) · [voxgrudge](https://github.com/MolochDaGod/voxgrudge) · [voxel-realms](https://github.com/MolochDaGod/voxel-realms) |

---

*Grudge Studio · Mine-Loader · Voxel Realms*
